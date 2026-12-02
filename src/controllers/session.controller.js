
const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId, swimmerIdsOf } = require("../utils/academyAccess");
const { localToUtc } = require("../utils/time");

const include = {
  group: { select: { id: true, name: true } },
  pool: { select: { id: true, name: true } },
  lanes: true,
};

// المدرب يشوف جروباته بس
const groupFilter = (user) =>
  user.role === "coach" ? { group: { coachId: user.userId } } : {};

const findSession = async (id, academyId, user) => {
  const s = await prisma.session.findFirst({
    where: { id, academyId, ...groupFilter(user) },
    include,
  });

  if (!s) throw new AppError(404, "NOT_FOUND", "الجلسة غير موجودة");
  return s;
};

const dateRange = (from, to) => ({
  ...(from || to
    ? {
        startsAt: {
          ...(from && { gte: localToUtc(from, "00:00") }),
          ...(to && { lte: localToUtc(to, "23:59") }),
        },
      }
    : {}),
});

// GET /sessions
const list = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { page, limit, from, to, group_id, status } = req.validated.query;

  let accessFilter = groupFilter(req.user);

  // Parent و Swimmer يشوفوا الجلسات المرتبطة بيهم فقط
  if (req.user.role === "parent" || req.user.role === "swimmer") {
const ids = await swimmerIdsOf(req.user, academyId);
    accessFilter = {
      group: {
        swimmerGroups: {
          some: {
            swimmerId: { in: ids },
            leftAt: null,
          },
        },
      },
    };
  }

  const where = {
    academyId,
    ...accessFilter,
    ...(group_id && { groupId: group_id }),
    ...(status && { status }),
    ...dateRange(from, to),
  };

  const [items, total] = await Promise.all([
    prisma.session.findMany({
      where,
      include,
      orderBy: { startsAt: "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.session.count({ where }),
  ]);

  success(res, { items, page, limit, total }, "تم جلب الجلسات");
};

// GET /sessions/:id
const getOne = async (req, res) => {
  const id = req.validated.params.id;
  const academyId = await resolveAcademyId(req);

  if (req.user.role === "parent" || req.user.role === "swimmer") {
    const ids = await swimmerIdsOf(req.user, academyId);

    const s = await prisma.session.findFirst({
      where: {
        id,
        academyId,
        group: {
          swimmerGroups: {
            some: {
              swimmerId: { in: ids },
              leftAt: null,
            },
          },
        },
      },
      include: {
        group: { select: { id: true, name: true } },
        pool: { select: { id: true, name: true } },
      },
    });

    if (!s) throw new AppError(404, "NOT_FOUND", "الجلسة غير موجودة");

    return success(res, s, "تم جلب الجلسة");
  }

  const s = await findSession(id, academyId, req.user);
  success(res, s, "تم جلب الجلسة");
};

// POST /sessions
const create = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const b = req.body;

  const group = await prisma.group.findFirst({
    where: { id: b.group_id, academyId },
  });

  if (!group) throw new AppError(404, "NOT_FOUND", "الجروب غير موجود");

  const pool = await prisma.pool.findFirst({
    where: { id: b.pool_id, academyId },
  });

  if (!pool) throw new AppError(404, "NOT_FOUND", "حمام السباحة غير موجود");

  const s = await prisma.session.create({
    data: {
      academyId,
      groupId: b.group_id,
      poolId: b.pool_id,
      startsAt: new Date(b.starts_at),
      endsAt: new Date(b.ends_at),
      notes: b.notes,
    },
  });

  success(res, s, "تم إنشاء الجلسة", 201);
};

// PATCH /sessions/:id
const update = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const current = await findSession(req.validated.params.id, academyId, req.user);
  const b = req.body;

  const startsAt = b.starts_at ? new Date(b.starts_at) : current.startsAt;
  const endsAt = b.ends_at ? new Date(b.ends_at) : current.endsAt;

  if (endsAt <= startsAt) {
    throw new AppError(422, "VALIDATION_ERROR", "ends_at لازم يكون بعد starts_at");
  }

  const changesTimeOrPool = b.starts_at || b.ends_at || b.pool_id;

  if (changesTimeOrPool && current.lanes.length > 0) {
    throw new AppError(409, "CONFLICT", "الجلسة عليها حارات محجوزة، الغي الحجز الأول");
  }

  if (b.pool_id) {
    const pool = await prisma.pool.findFirst({
      where: { id: b.pool_id, academyId },
    });

    if (!pool) throw new AppError(404, "NOT_FOUND", "حمام السباحة غير موجود");
  }

  const s = await prisma.session.update({
    where: { id: current.id },
    data: {
      startsAt,
      endsAt,
      ...(b.pool_id && { poolId: b.pool_id }),
      ...(b.notes !== undefined && { notes: b.notes }),
    },
  });

  success(res, s, "تم تعديل الجلسة");
};

// الإلغاء بيحافظ على السجل
const updateStatus = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const current = await findSession(req.validated.params.id, academyId, req.user);

  const s = await prisma.session.update({
    where: { id: current.id },
    data: { status: req.body.status },
  });

  success(res, s, "تم تغيير حالة الجلسة");
};

// POST /sessions/:id/lanes
const assignLanes = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const session = await findSession(req.validated.params.id, academyId, req.user);
  const laneIds = [...new Set(req.body.lane_ids)];

  const lanes = await prisma.poolLane.findMany({
    where: {
      id: { in: laneIds },
      poolId: session.poolId,
      status: "active",
      pool: { academyId },
    },
  });

  if (lanes.length !== laneIds.length) {
    throw new AppError(422, "VALIDATION_ERROR", "حارة غير صالحة أو مش تابعة لحمام الجلسة");
  }

  const conflict = await prisma.sessionLane.findFirst({
    where: {
      laneId: { in: laneIds },
      sessionId: { not: session.id },
      session: {
        status: { not: "cancelled" },
        startsAt: { lt: session.endsAt },
        endsAt: { gt: session.startsAt },
      },
    },
  });

  if (conflict) {
    throw new AppError(409, "CONFLICT", "في حارة محجوزة لجلسة تانية في نفس الوقت");
  }

  await prisma.sessionLane.createMany({
    data: laneIds.map((laneId) => ({ sessionId: session.id, laneId })),
    skipDuplicates: true,
  });

  const result = await prisma.sessionLane.findMany({
    where: { sessionId: session.id },
  });

  success(res, result, "تم حجز الحارات", 201);
};

// GET /me/schedule
const mySchedule = async (req, res) => {
  const { userId, role } = req.user;
  const academyId = await resolveAcademyId(req);
  const { page, limit, from, to, status } = req.validated.query;

  let groupWhere;

  if (role === "coach") {
    groupWhere = { coachId: userId };
  } else {
   const ids = await swimmerIdsOf(req.user, academyId);

    groupWhere = {
      swimmerGroups: {
        some: {
          swimmerId: { in: ids },
          leftAt: null,
        },
      },
    };
  }

  const where = {
    academyId,
    group: groupWhere,
    ...(status && { status }),
    ...dateRange(from, to),
  };

  const [items, total] = await Promise.all([
    prisma.session.findMany({
      where,
      include: {
        group: { select: { id: true, name: true } },
        pool: { select: { id: true, name: true } },
      },
      orderBy: { startsAt: "asc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.session.count({ where }),]);
  success(res, { items, page, limit, total }, "تم جلب الجدول");};
module.exports = { list,getOne,create,update,updateStatus,assignLanes,mySchedule,};
