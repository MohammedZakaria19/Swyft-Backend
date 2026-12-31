const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { DEFAULT_TZ } = require("../utils/time");

// المدرب يشوف جلسات جروباته بس، والأدمن والمالك (بعد التحقق من الأكاديمية) يشوفوا الكل
const findSession = async (id, academyId, user) => {
  const session = await prisma.session.findFirst({
    where: {
      id,
      academyId,
      ...(user.role === "coach" && { group: { coachId: user.userId } }),
    },
    include: { group: { select: { id: true, name: true } } },
  });

  if (!session) throw new AppError(404, "NOT_FOUND", "الجلسة غير موجودة");
  return session;
};

const assertRecordable = (session) => {
  if (session.status === "cancelled") {
    throw new AppError(409, "CONFLICT", "الجلسة ملغاة، لا يمكن تسجيل الحضور");
  }
};

// تاريخ الجلسة بتوقيت القاهرة (YYYY-MM-DD) كـ Date عند منتصف الليل UTC
// علشان نقارنه بـ joined_at / left_at (تواريخ بدون وقت)
const sessionDay = (startsAt) => {
  const ymd = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(startsAt);

  return new Date(`${ymd}T00:00:00.000Z`);
};

// السباحين المؤهلين: joined_at <= يوم الجلسة وَ (left_at فاضي أو >= يوم الجلسة)
// left_at و joined_at الاتنين شاملين (inclusive)
const eligibleSwimmers = async (session) => {
  const day = sessionDay(session.startsAt);

  const rows = await prisma.swimmerGroup.findMany({
    where: {
      academyId: session.academyId,
      groupId: session.groupId,
      joinedAt: { lte: day },
      OR: [{ leftAt: null }, { leftAt: { gte: day } }],
    },
    include: { swimmer: { select: { id: true, fullName: true } } },
    orderBy: { swimmer: { fullName: "asc" } },
  });

  const unique = new Map();
  for (const row of rows) unique.set(row.swimmerId, row.swimmer);
  return [...unique.values()];
};

const sessionInfo = (s) => ({
  id: s.id,
  group: s.group,
  startsAt: s.startsAt,
  endsAt: s.endsAt,
  status: s.status,
});

// GET /sessions/:id/attendance
const list = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const session = await findSession(req.validated.params.id, academyId, req.user);

  const [swimmers, records] = await Promise.all([
    eligibleSwimmers(session),
    prisma.attendance.findMany({ where: { sessionId: session.id } }),
  ]);

  const bySwimmer = new Map(records.map((r) => [r.swimmerId, r]));
  const summary = { present: 0, absent: 0, late: 0, excused: 0, unrecorded: 0 };

  const items = swimmers.map((swimmer) => {
    const record = bySwimmer.get(swimmer.id);
    summary[record && record.status !== "pending" ? record.status : "unrecorded"] += 1;

    return {
      swimmer,
      status: record ? record.status : null,
      note: record ? record.note : null,
      recordedBy: record ? record.recordedBy : null,
      updatedAt: record ? record.updatedAt : null,
    };
  });

  success(res, { session: sessionInfo(session), summary, items }, "تم جلب الحضور");
};

// PUT /sessions/:id/attendance  (تسجيل أو تعديل مجموعة سباحين مرة واحدة)
const save = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const session = await findSession(req.validated.params.id, academyId, req.user);
  assertRecordable(session);

  const { records } = req.body;
  const allowed = new Set((await eligibleSwimmers(session)).map((s) => s.id));
  const invalid = records.filter((r) => !allowed.has(r.swimmer_id));

  if (invalid.length > 0) {
    throw new AppError(
      422,
      "VALIDATION_ERROR",
      "في سباحين مش مسجلين في جروب الجلسة في يوم الجلسة",
      invalid.map((r) => ({
        field: "records.swimmer_id",
        message: `السباح ${r.swimmer_id} غير مؤهل لهذه الجلسة`,
      }))
    );
  }

  const saved = await prisma.$transaction(
    records.map((r) =>
      prisma.attendance.upsert({
        where: {
          sessionId_swimmerId: { sessionId: session.id, swimmerId: r.swimmer_id },
        },
        create: {
          academyId,
          sessionId: session.id,
          swimmerId: r.swimmer_id,
          status: r.status,
          note: r.note ?? null,
          recordedBy: req.user.userId,
        },
        update: {
          status: r.status,
          ...(r.note !== undefined && { note: r.note }),
          recordedBy: req.user.userId,
        },
      })
    )
  );

  success(res, { sessionId: session.id, saved: saved.length, items: saved }, "تم حفظ الحضور");
};

// PATCH /sessions/:id/attendance/:swimmerId  (تعديل سباح واحد اتسجل قبل كده)
const updateOne = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { id, swimmerId } = req.validated.params;
  const session = await findSession(id, academyId, req.user);
  assertRecordable(session);

  const where = { sessionId_swimmerId: { sessionId: session.id, swimmerId } };
  const existing = await prisma.attendance.findUnique({ where });

  if (!existing) {
    throw new AppError(
      404,
      "NOT_FOUND",
      "لم يتم تسجيل حضور لهذا السباح في الجلسة، استخدم PUT أولًا"
    );
  }

  const { status, note } = req.body;
  const updated = await prisma.attendance.update({
    where,
    data: {
      ...(status !== undefined && { status }),
      ...(note !== undefined && { note }),
      recordedBy: req.user.userId,
    },
  });

  success(res, updated, "تم تعديل الحضور");
};

// DELETE /sessions/:id/attendance/:swimmerId  (للأدمن بس)
const remove = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { id, swimmerId } = req.validated.params;
  const session = await findSession(id, academyId, req.user);

  const where = { sessionId_swimmerId: { sessionId: session.id, swimmerId } };
  const existing = await prisma.attendance.findUnique({ where });
  if (!existing) throw new AppError(404, "NOT_FOUND", "سجل الحضور غير موجود");

  await prisma.attendance.delete({ where });
  success(res, null, "تم حذف سجل الحضور");
};

module.exports = { list, save, updateOne, remove, sessionDay };