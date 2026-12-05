const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId, swimmerIdsOf } = require("../utils/academyAccess");
const { DEFAULT_TZ, localToUtc, localDateOf, addDays } = require("../utils/time");
const { WINDOW_DAYS, computeAttendanceRate } = require("../utils/attendanceRate");
const { findSwimmer, findForFamily, isFamily } = require("./swimmer.controller");

const todayLocal = () => localDateOf(new Date(), DEFAULT_TZ);
// الأب والسباح: من المسموح لهم بس. المدرب: جروباته. المالك: أكاديميته.
const authorizedSwimmer = (req, academyId, id) =>
  isFamily(req.user)
    ? findForFamily(id, req.user, academyId)
    : findSwimmer(id, academyId, req.user);
// نسبة آخر 28 يوم
const loadRate = async (academyId, swimmerId, asOf) => {
  const memberships = await prisma.swimmerGroup.findMany({
    where: { academyId, swimmerId },
    select: { groupId: true, joinedAt: true, leftAt: true },
  });
  const groupIds = [...new Set(memberships.map((m) => m.groupId))];
  const from = addDays(asOf, -(WINDOW_DAYS - 1));
  const rows = await prisma.session.findMany({
    where: {
      academyId,
      groupId: { in: groupIds },
      startsAt: {
        gte: localToUtc(from, "00:00"),
        lt: localToUtc(addDays(asOf, 1), "00:00"),
      },
    },
    select: {
      groupId: true,
      startsAt: true,
      status: true,
      attendance: { where: { swimmerId }, select: { status: true }, take: 1 },
    },
  });
  const sessions = rows.map((s) => ({ ...s, attendance: s.attendance[0] ?? null }));
  return computeAttendanceRate({ sessions, memberships, asOf, tz: DEFAULT_TZ });
};
// سجل الحضور (بصفحات)
const loadHistory = async (req, academyId, swimmerId) => {
  const { page, limit, from, to } = req.validated.query;
  const where = {
    academyId,
    swimmerId,
    ...((from || to) && {
      session: {
        startsAt: {
          ...(from && { gte: localToUtc(from, "00:00") }),
          ...(to && { lt: localToUtc(addDays(to, 1), "00:00") }),
        },
      },
    }),
  };
  const [rows, total] = await Promise.all([
    prisma.attendance.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { session: { startsAt: "desc" } },
      include: {
        session: { select: { id: true, groupId: true, startsAt: true, endsAt: true, status: true } },
      },
    }),
    prisma.attendance.count({ where }),
  ]);
  const items = rows.map((r) => ({
    id: r.id,
    status: r.status,
    sessionId: r.session.id,
    groupId: r.session.groupId,
    sessionDate: localDateOf(r.session.startsAt, DEFAULT_TZ),
    startsAt: r.session.startsAt,
    endsAt: r.session.endsAt,
    recordedAt: r.createdAt,
    // ملاحظات المدرب للمالك والمدرب بس
    ...(!isFamily(req.user) && { note: r.note }),
  }));
  return { items, page, limit, total };
};
// GET /swimmers/:id/attendance
const list = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const history = await loadHistory(req, academyId, swimmer.id);
  success(res, { swimmerId: swimmer.id, ...history }, "تم جلب سجل الحضور");
};
// GET /swimmers/:id/attendance/rate
const rate = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const asOf = req.validated.query.asOf ?? todayLocal();
  const result = await loadRate(academyId, swimmer.id, asOf);
  success(res, { swimmerId: swimmer.id, asOf, rate: result }, "تم حساب نسبة الحضور");
};
// السجل + النسبة مع بعض (شاشة الأب والسباح)
const historyWithRate = async (req, res, academyId, swimmer) => {
  const asOf = todayLocal();
  const [result, history] = await Promise.all([
    loadRate(academyId, swimmer.id, asOf),
    loadHistory(req, academyId, swimmer.id),
  ]);
  success(res, { swimmerId: swimmer.id, asOf, rate: result, ...history }, "تم جلب الحضور");
};
// GET /parent/me/children/:id/attendance
const childAttendance = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await findForFamily(req.validated.params.id, req.user, academyId);
  await historyWithRate(req, res, academyId, swimmer);
};
// GET /swimmer/me/attendance
const myAttendance = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const [id] = await swimmerIdsOf(req.user, academyId);
  if (!id) throw new AppError(404, "NOT_FOUND", "ملف السباح غير موجود");
  const swimmer = await findForFamily(id, req.user, academyId);
  await historyWithRate(req, res, academyId, swimmer);
};

module.exports = { list, rate, childAttendance, myAttendance };