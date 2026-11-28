const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");

const findGroup = async (id, academyId, user) => {
  const g = await prisma.group.findFirst({
    where: { id, academyId, ...(user.role === "coach" && { coachId: user.userId }) },
  });
  if (!g) throw new AppError(404, "NOT_FOUND", "الجروب غير موجود");
  return g;
};

const enroll = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const group = await findGroup(req.validated.params.id, academyId, req.user);
  const { swimmer_id, start_date } = req.body;
  const start = new Date(start_date);

  const swimmer = await prisma.swimmer.findFirst({ where: { id: swimmer_id, academyId } });
  if (!swimmer) throw new AppError(404, "NOT_FOUND", "السباح غير موجود");

  // منع فترتين متداخلتين لنفس السباح في نفس الجروب
  const overlap = await prisma.swimmerGroup.findFirst({
    where: {
      swimmerId: swimmer.id,
      groupId: group.id,
      OR: [{ leftAt: null }, { leftAt: { gte: start } }],
    },
  });
  if (overlap) {
    throw new AppError(409, "CONFLICT", "السباح مسجل في الجروب بفترة متداخلة");
  }

  const row = await prisma.swimmerGroup.create({
    data: { academyId, swimmerId: swimmer.id, groupId: group.id, joinedAt: start },
  });
  success(res, row, "تم تسجيل السباح في الجروب", 201);
};

const listSwimmers = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const group = await findGroup(req.validated.params.id, academyId, req.user);
  const rows = await prisma.swimmerGroup.findMany({
    where: { groupId: group.id, academyId },
    include: { swimmer: { select: { id: true, fullName: true, status: true } } },
    orderBy: { joinedAt: "desc" },
  });
  success(res, rows, "تم جلب سباحين الجروب");
};

const endEnrollment = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { id, enrollmentId } = req.validated.params;
  const group = await findGroup(id, academyId, req.user);

  const row = await prisma.swimmerGroup.findFirst({
    where: { id: enrollmentId, groupId: group.id, academyId },
  });
  if (!row) throw new AppError(404, "NOT_FOUND", "التسجيل غير موجود");

  const leftAt = new Date(req.body.left_at);
  if (leftAt < row.joinedAt) {
    throw new AppError(422, "VALIDATION_ERROR", "تاريخ الخروج قبل تاريخ الدخول");
  }
  const updated = await prisma.swimmerGroup.update({
    where: { id: row.id },
    data: { leftAt },
  });
  success(res, updated, "تم إنهاء العضوية");
};

module.exports = { enroll, listSwimmers, endEnrollment };