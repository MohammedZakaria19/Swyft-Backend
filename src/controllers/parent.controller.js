const bcrypt = require("bcrypt");
const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");

const findSwimmer = async (id, academyId) => {
  const swimmer = await prisma.swimmer.findFirst({ where: { id, academyId } });
  if (!swimmer) throw new AppError(404, "NOT_FOUND", "السباح غير موجود");
  return swimmer;
};

// POST /swimmers/:id/parents
const link = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await findSwimmer(req.validated.params.id, academyId);
  const { parent_id, relationship, is_primary } = req.body;

  const parent = await prisma.user.findFirst({
    where: { id: parent_id, role: "parent" },
  });
  if (!parent) throw new AppError(404, "NOT_FOUND", "ولي الأمر غير موجود");

  const existing = await prisma.parentSwimmer.findUnique({
    where: { parentId_swimmerId: { parentId: parent_id, swimmerId: swimmer.id } },
  });
  if (existing) {
    throw new AppError(409, "CONFLICT", "ولي الأمر مرتبط بالسباح بالفعل");
  }

  const created = await prisma.parentSwimmer.create({
    data: {
      academyId,
      parentId: parent_id,
      swimmerId: swimmer.id,
      relationship,
      isPrimary: is_primary,
    },
  });

  success(res, created, "تم ربط ولي الأمر بالسباح", 201);
};

// GET /swimmers/:id/parents
const listForSwimmer = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await findSwimmer(req.validated.params.id, academyId);

  const links = await prisma.parentSwimmer.findMany({
    where: { swimmerId: swimmer.id, academyId, isActive: true },
    include: { parent: { select: { id: true, name: true, email: true } } },
  });

  success(res, links, "تم جلب أولياء الأمور");
};

// DELETE /swimmers/:id/parents/:linkId  (deactivate)
const unlink = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { id, linkId } = req.validated.params;

  const found = await prisma.parentSwimmer.findFirst({
    where: { id: linkId, swimmerId: id, academyId },
  });
  if (!found) throw new AppError(404, "NOT_FOUND", "الربط غير موجود");

  await prisma.parentSwimmer.update({
    where: { id: linkId },
    data: { isActive: false },
  });

  success(res, null, "تم إلغاء الربط");
};

// GET /parents
const listParents = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { page, limit } = req.validated.query;

  const where = { academyId, isActive: true };
  const [links, total] = await Promise.all([
    prisma.parentSwimmer.findMany({
      where,
      distinct: ["parentId"],
      skip: (page - 1) * limit,
      take: limit,
      include: { parent: { select: { id: true, name: true, email: true } } },
    }),
    prisma.parentSwimmer.findMany({ where, distinct: ["parentId"], select: { id: true } }),
  ]);

  success(
    res,
    { items: links.map((l) => l.parent), page, limit, total: total.length },
    "تم جلب أولياء الأمور"
  );
};

// GET /parent/me/children  (بس الروابط النشطة)
const myChildren = async (req, res) => {
  const links = await prisma.parentSwimmer.findMany({
    where: { parentId: req.user.userId, isActive: true },
    include: { swimmer: true },
  });

  success(res, links.map((l) => ({ ...l.swimmer, relationship: l.relationship })), "تم جلب الأبناء");
};

// GET /swimmer/me
const swimmerMe = async (req, res) => {
  const swimmer = await prisma.swimmer.findUnique({
    where: { userId: req.user.userId },
  });
  if (!swimmer) throw new AppError(404, "NOT_FOUND", "ملف السباح غير موجود");

  success(res, swimmer, "تم جلب الملف");
};
// POST /parents  (الـ owner بينشئ حساب ولي أمر)
const createParent = async (req, res) => {
  await resolveAcademyId(req);
  const { name, email, password } = req.body;
  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { name, email, passwordHash, role: "parent" },
    select: { id: true, name: true, email: true, role: true },
  });
  success(res, user, "تم إنشاء حساب ولي الأمر", 201);
};
module.exports = { link, listForSwimmer, unlink, listParents, myChildren, swimmerMe, createParent };