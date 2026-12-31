const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");

const poolInclude = { branch: { select: { id: true, name: true, status: true } } };
const formatPool = (pool) => ({ ...pool, lengthMeters: Number(pool.lengthMeters) });

const findBranch = async (id, academyId) => {
  const branch = await prisma.branch.findFirst({ where: { id, academyId } });
  if (!branch) throw new AppError(404, "NOT_FOUND", "الفرع غير موجود");
  return branch;
};

const findPool = async (id, academyId) => {
  const pool = await prisma.pool.findFirst({ where: { id, academyId }, include: poolInclude });
  if (!pool) throw new AppError(404, "NOT_FOUND", "حمام السباحة غير موجود");
  return pool;
};

const listBranches = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { status } = req.validated.query;
  const branches = await prisma.branch.findMany({
    where: { academyId, ...(status && { status }) },
    orderBy: { name: "asc" },
  });
  success(res, branches, "تم جلب الفروع");
};

const getBranch = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  success(res, await findBranch(req.validated.params.id, academyId), "تم جلب الفرع");
};

const createBranch = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  try {
    const branch = await prisma.branch.create({ data: { academyId, ...req.body } });
    success(res, branch, "تم إنشاء الفرع", 201);
  } catch (error) {
    if (error.code === "P2002") throw new AppError(409, "CONFLICT", "اسم الفرع مستخدم في الأكاديمية");
    throw error;
  }
};

const updateBranch = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const branch = await findBranch(req.validated.params.id, academyId);
  try {
    const updated = await prisma.branch.update({ where: { id: branch.id }, data: req.body });
    success(res, updated, "تم تعديل الفرع");
  } catch (error) {
    if (error.code === "P2002") throw new AppError(409, "CONFLICT", "اسم الفرع مستخدم في الأكاديمية");
    throw error;
  }
};

const listPools = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { branch_id, status } = req.validated.query;
  if (branch_id) await findBranch(branch_id, academyId);
  const pools = await prisma.pool.findMany({
    where: { academyId, ...(branch_id && { branchId: branch_id }), ...(status && { status }) },
    include: poolInclude,
    orderBy: { name: "asc" },
  });
  success(res, pools.map(formatPool), "تم جلب المسابح");
};

const getPool = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  success(res, formatPool(await findPool(req.validated.params.id, academyId)), "تم جلب المسبح");
};

const createPool = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { branch_id, length_meters, ...fields } = req.body;
  await findBranch(branch_id, academyId);
  const pool = await prisma.pool.create({
    data: { academyId, branchId: branch_id, lengthMeters: String(length_meters), ...fields },
    include: poolInclude,
  });
  success(res, formatPool(pool), "تم إنشاء المسبح", 201);
};

const updatePool = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const pool = await findPool(req.validated.params.id, academyId);
  const { branch_id, length_meters, ...fields } = req.body;
  if (branch_id) await findBranch(branch_id, academyId);
  const updated = await prisma.pool.update({
    where: { id: pool.id },
    data: {
      ...fields,
      ...(branch_id && { branchId: branch_id }),
      ...(length_meters !== undefined && { lengthMeters: String(length_meters) }),
    },
    include: poolInclude,
  });
  success(res, formatPool(updated), "تم تعديل المسبح");
};

module.exports = { listBranches, getBranch, createBranch, updateBranch, listPools, getPool, createPool, updatePool };
