const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId, swimmerIdsOf } = require("../utils/academyAccess");
const { localToUtc, dayOfWeekOf, addDays } = require("../utils/time");

const schedulePool = { pool: { select: { branchId: true } } };
const formatSchedule = ({ pool, ...schedule }) => ({ ...schedule, branchId: pool.branchId });

const checkGroupAndPool = async (groupId, poolId, academyId, branchId) => {
  const group = await prisma.group.findFirst({ where: { id: groupId, academyId } });
  if (!group) throw new AppError(404, "NOT_FOUND", "الجروب غير موجود");
  const pool = await prisma.pool.findFirst({ where: { id: poolId, academyId } });
  if (!pool) throw new AppError(404, "NOT_FOUND", "حمام السباحة غير موجود");
  if (branchId !== undefined && pool.branchId !== branchId) {
    throw new AppError(422, "VALIDATION_ERROR", "المسبح لا يتبع الفرع المحدد");
  }
};

const findSchedule = async (id, academyId) => {
  const s = await prisma.schedule.findFirst({ where: { id, academyId }, include: schedulePool });
  if (!s) throw new AppError(404, "NOT_FOUND", "الجدول غير موجود");
  return s;
};

const list = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const items = await prisma.schedule.findMany({
    where: { academyId },
    include: schedulePool,
    orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
  });
  success(res, items.map(formatSchedule), "تم جلب الجداول");
};


const getOne = async (req, res) => {
  const id = req.validated.params.id;
  const academyId = await resolveAcademyId(req);

  if (req.user.role === "coach") {
    const s = await prisma.schedule.findFirst({
      where: { id, academyId, group: { coachId: req.user.userId } },
      include: schedulePool,
    });
    if (!s) throw new AppError(404, "NOT_FOUND", "الجدول غير موجود");
    return success(res, formatSchedule(s), "تم جلب الجدول");
  }

  if (req.user.role === "parent" || req.user.role === "swimmer") {
    const ids = await swimmerIdsOf(req.user, academyId);

    const s = await prisma.schedule.findFirst({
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
      include: schedulePool,
    });

    if (!s) throw new AppError(404, "NOT_FOUND", "الجدول غير موجود");

    return success(res, formatSchedule(s), "تم جلب الجدول");
  }

  const s = await findSchedule(id, academyId);
  success(res, formatSchedule(s), "تم جلب الجدول");
};


const create = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const b = req.body;
  await checkGroupAndPool(b.group_id, b.pool_id, academyId, b.branch_id);

  const s = await prisma.schedule.create({
    data: {
      academyId,
      groupId: b.group_id,
      poolId: b.pool_id,
      dayOfWeek: b.day_of_week,
      startTime: b.start_time,
      endTime: b.end_time,
      startDate: new Date(b.start_date),
      endDate: b.end_date ? new Date(b.end_date) : null,
    },
    include: schedulePool,
  });
  success(res, formatSchedule(s), "تم إنشاء الجدول", 201);
};

const update = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const current = await findSchedule(req.validated.params.id, academyId);
  const b = req.body;

  if (b.pool_id || b.branch_id !== undefined) {
    await checkGroupAndPool(current.groupId, b.pool_id ?? current.poolId, academyId, b.branch_id);
  }
  const start = b.start_time ?? current.startTime;
  const end = b.end_time ?? current.endTime;
  if (end <= start) {
    throw new AppError(422, "VALIDATION_ERROR", "وقت النهاية لازم يكون بعد البداية");
  }

  const s = await prisma.schedule.update({
    where: { id: current.id },
    data: {
      ...(b.pool_id && { poolId: b.pool_id }),
      ...(b.day_of_week !== undefined && { dayOfWeek: b.day_of_week }),
      ...(b.start_time && { startTime: b.start_time }),
      ...(b.end_time && { endTime: b.end_time }),
      ...(b.end_date !== undefined && { endDate: b.end_date ? new Date(b.end_date) : null }),
      ...(b.status && { status: b.status }),
    },
    include: schedulePool,
  });
  success(res, formatSchedule(s), "تم تعديل الجدول");
};

// POST /schedules/:id/sessions  → توليد الجلسات من فترة
const generate = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const s = await findSchedule(req.validated.params.id, academyId);
  if (s.status !== "active") {
    throw new AppError(422, "VALIDATION_ERROR", "الجدول غير نشط");
  }

  const schedStart = s.startDate.toISOString().slice(0, 10);
  const schedEnd = s.endDate ? s.endDate.toISOString().slice(0, 10) : null;
  let from = req.body.from > schedStart ? req.body.from : schedStart;
  let to = schedEnd && schedEnd < req.body.to ? schedEnd : req.body.to;

  if (to < from) {
    throw new AppError(422, "VALIDATION_ERROR", "الفترة خارج مدة الجدول");
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86400000;
  if (days > 366) {
    throw new AppError(422, "VALIDATION_ERROR", "الفترة أطول من سنة");
  }

  const rows = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (dayOfWeekOf(d) !== s.dayOfWeek) continue;
    rows.push({
      academyId,
      groupId: s.groupId,
      poolId: s.poolId,
      scheduleId: s.id,
      startsAt: localToUtc(d, s.startTime),
      endsAt: localToUtc(d, s.endTime),
    });
  }

  // نتجنب التكرار لو الجلسة موجودة بنفس الوقت
  const existing = await prisma.session.findMany({
    where: { scheduleId: s.id },
    select: { startsAt: true },
  });
  const taken = new Set(existing.map((e) => e.startsAt.getTime()));
  const fresh = rows.filter((r) => !taken.has(r.startsAt.getTime()));

  if (fresh.length > 0) await prisma.session.createMany({ data: fresh });

  success(res, { created: fresh.length, skipped: rows.length - fresh.length }, "تم توليد الجلسات", 201);
};

module.exports = { list, getOne, create, update, generate };