const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { findSwimmer, findForFamily, isFamily } = require("./swimmer.controller");

// الأهل: السباح من المسموح لهم بس. المدرب: سباحين جروباته. المالك: أكاديميته.
const authorizedSwimmer = (req, academyId, id) =>
  isFamily(req.user)
    ? findForFamily(id, req.user, academyId)
    : findSwimmer(id, academyId, req.user);

// GET /swimmers/:id/evaluations
const list = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const { page, limit } = req.validated.query;

  const where = { academyId, swimmerId: swimmer.id };

  const [items, total] = await Promise.all([
    prisma.evaluation.findMany({
      where,
      select: {
        id: true,
        sessionId: true,
        createdAt: true,
        versions: {
          orderBy: { version: "desc" },
          take: 1,
          select: {
            version: true,
            evaluatedOn: true,
            overallLevel: true,
            comment: true,
            createdAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.evaluation.count({ where }),
  ]);

  success(res, { swimmerId: swimmer.id, items, page, limit, total }, "تم جلب التقييمات");
};

// GET /evaluations/:id
const getOne = async (req, res) => {
  const academyId = await resolveAcademyId(req);

  const evaluation = await prisma.evaluation.findFirst({
    where: { id: req.validated.params.id, academyId },
    select: {
      id: true,
      swimmerId: true,
      sessionId: true,
      createdAt: true,
      versions: {
        orderBy: { version: "desc" },
        select: {
          version: true,
          evaluatedOn: true,
          overallLevel: true,
          comment: true,
          createdAt: true,
          recorder: { select: { id: true, name: true } },
          scores: { select: { skill: true, score: true } },
        },
      },
    },
  });

  if (!evaluation) throw new AppError(404, "NOT_FOUND", "التقييم غير موجود");

  // لو السباح مش مسموح لك، بيرمي 404 لوحده
  await authorizedSwimmer(req, academyId, evaluation.swimmerId);

  success(res, evaluation, "تم جلب التقييم");
};

module.exports = { list, getOne };