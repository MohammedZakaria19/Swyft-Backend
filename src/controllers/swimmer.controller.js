
const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId, swimmerIdsOf } = require("../utils/academyAccess");

const isFamily = (user) => user.role === "parent" || user.role === "swimmer";

// المدرب يشوف سباحين جروباته الحالية بس
const coachScope = (user) =>
  user.role === "coach"
    ? { groups: { some: { leftAt: null, group: { coachId: user.userId } } } }
    : {};

const findSwimmer = async (id, academyId, user) => {
  const swimmer = await prisma.swimmer.findFirst({
    where: { id, academyId, ...coachScope(user) },
  });

  if (!swimmer) throw new AppError(404, "NOT_FOUND", "السباح غير موجود");
  return swimmer;
};

// للأب والسباح: السباح لازم يكون من المسموح لهم
const findForFamily = async (id, user, academyId) => {
  const ids = await swimmerIdsOf(user, academyId);

  if (!ids.includes(id)) {
    throw new AppError(404, "NOT_FOUND", "السباح غير موجود");
  }

  const swimmer = await prisma.swimmer.findFirst({
    where: { id, academyId },
  });

  if (!swimmer) {
    throw new AppError(404, "NOT_FOUND", "السباح غير موجود");
  }

  return swimmer;
};

const list = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { page, limit, status } = req.validated.query;

  const where = {
    academyId,
    ...coachScope(req.user),
    ...(status && { status }),
  };

  const [items, total] = await Promise.all([
    prisma.swimmer.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { id: "desc" },
    }),
    prisma.swimmer.count({ where }),
  ]);

  success(res, { items, page, limit, total }, "تم جلب السباحين");
};

const getOne = async (req, res) => {
  const id = req.validated.params.id;
  const academyId = await resolveAcademyId(req);

  if (isFamily(req.user)) {
    return success(
      res,
      await findForFamily(id, req.user, academyId),
      "تم جلب السباح"
    );
  }

  const swimmer = await findSwimmer(id, academyId, req.user);
  success(res, swimmer, "تم جلب السباح");
};

const listGroups = async (req, res) => {
  const id = req.validated.params.id;
  const academyId = await resolveAcademyId(req);

  if (isFamily(req.user)) {
    await findForFamily(id, req.user, academyId);
  } else {
    await findSwimmer(id, academyId, req.user);
  }

  const rows = await prisma.swimmerGroup.findMany({
    where: { swimmerId: id, academyId },
    include: {
      group: {
        select: { id: true, name: true },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  success(res, rows, "تم جلب جروبات السباح");
};

const create = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { full_name, date_of_birth, medical_notes } = req.body;

  const swimmer = await prisma.swimmer.create({
    data: {
      academyId,
      fullName: full_name,
      dateOfBirth: new Date(date_of_birth),
      medicalNotes: medical_notes,
    },
  });

  success(res, swimmer, "تم إنشاء السباح", 201);
};

const update = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  await findSwimmer(req.validated.params.id, academyId, req.user);

  const { full_name, date_of_birth, medical_notes } = req.body;
  const swimmer = await prisma.swimmer.update({
    where: { id: req.validated.params.id },
    data: {
      ...(full_name && { fullName: full_name }),
      ...(date_of_birth && { dateOfBirth: new Date(date_of_birth) }),
      ...(medical_notes !== undefined && { medicalNotes: medical_notes }),
    },
  });

  success(res, swimmer, "تم تعديل السباح");
};

const updateStatus = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  await findSwimmer(req.validated.params.id, academyId, req.user);

  const swimmer = await prisma.swimmer.update({
    where: { id: req.validated.params.id },
    data: { status: req.body.status },
  });

  success(res, swimmer, "تم تغيير الحالة");
};

module.exports = { list, getOne, listGroups, create, update, updateStatus, findSwimmer, findForFamily, isFamily };
