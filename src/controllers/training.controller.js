const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { findSwimmer } = require("./swimmer.controller");
const { callAi } = require("../services/trainingAi");

async function getSwimmer(req) {
  const academyId = await resolveAcademyId(req);
  return findSwimmer(req.validated.params.id, academyId, req.user);
}
const dateOnly = (date) => date.toISOString().slice(0, 10);
const skills = new Set(["body_position", "leg_kick", "arm_stroke", "breathing", "turns_starts"]);

async function getGoals(req, res) {
  const swimmer = await getSwimmer(req);
  success(res, { training_goals: swimmer.trainingGoals }, "تم جلب الأهداف");
}
async function setGoals(req, res) {
  const swimmer = await getSwimmer(req);
  const updated = await prisma.swimmer.update({
    where: { id: swimmer.id }, data: { trainingGoals: req.body.training_goals },
  });
  success(res, { training_goals: updated.trainingGoals }, "تم حفظ الأهداف");
}
async function listHistory(req, res) {
  const swimmer = await getSwimmer(req);
  const rows = await prisma.trainingHistory.findMany({
    where: { swimmerId: swimmer.id }, orderBy: [{ performedOn: "desc" }, { id: "desc" }],
  });
  success(res, rows, "تم جلب سجل التدريب");
}
async function addHistory(req, res) {
  const swimmer = await getSwimmer(req);
  const row = await prisma.trainingHistory.create({ data: {
    swimmerId: swimmer.id, exerciseId: req.body.exercise_id,
    performedOn: new Date(req.body.performed_on), notes: req.body.notes,
    recordedBy: req.user.userId,
  } });
  success(res, row, "تم تسجيل التمرين المنفذ", 201);
}

async function generate(req, res) {
  const swimmer = await getSwimmer(req);
  if (!swimmer.trainingGoals.length) throw new AppError(422, "MISSING_GOALS", "حدد أهداف التدريب أولًا");
  const [evaluations, trials, history] = await Promise.all([
    prisma.evaluation.findMany({
      where: { swimmerId: swimmer.id, academyId: swimmer.academyId },
      include: { versions: { orderBy: { version: "desc" }, take: 1, include: { scores: true } } },
    }),
    prisma.timeTrial.findMany({
      where: { swimmerId: swimmer.id, academyId: swimmer.academyId },
      include: { versions: { orderBy: { version: "desc" }, take: 1 } },
      orderBy: [{ trialDate: "asc" }, { id: "asc" }],
    }),
    prisma.trainingHistory.findMany({ where: { swimmerId: swimmer.id }, select: { exerciseId: true } }),
  ]);
  const versions = evaluations.flatMap((e) => e.versions).sort((a, b) =>
    b.evaluatedOn - a.evaluatedOn || b.id - a.id);
  const levelVersion = versions.find((v) => v.overallLevel);
  if (!levelVersion) throw new AppError(422, "MISSING_LEVEL", "يلزم تقييم لتحديد مستوى السباح");
  const assessments = versions.filter((v) => v.style).map((v) => ({
    assessment_id: v.id, swimmer_id: swimmer.id, date: dateOnly(v.evaluatedOn),
    technical: v.scores.filter((s) => skills.has(s.skill) && Number.isInteger(Number(s.score)) && Number(s.score) >= 1 && Number(s.score) <= 5).map((s) => ({
      skill: s.skill, style: v.style.toLowerCase(), score: Number(s.score),
    })),
    performance: [],
  })).filter((a) => a.technical.length);
  // Include time trials in F2 on their recorded date, without duplicating corrections.
  for (const trial of trials.filter((t) => t.versions.length)) {
    const date = dateOnly(trial.trialDate);
    let assessment = assessments.find((a) => a.date === date);
    if (!assessment) {
      assessment = { swimmer_id: swimmer.id, date, technical: [], performance: [] };
      assessments.push(assessment);
    }
    assessment.performance.push({
      style: trial.stroke.toLowerCase(),
      distance_meters: trial.distanceM,
      completion_time_seconds: Number(trial.versions[0].timeSeconds),
    });
  }
  let report = null;
  if (assessments.length) report = await callAi("/strengths-weaknesses/analyze", { assessments });
  const payload = {
    swimmer_id: swimmer.id, skill_level: levelVersion.overallLevel.toLowerCase(),
    training_goals: swimmer.trainingGoals, f2_report: report,
    performance_history: trials.filter((t) => t.versions.length).map((t) => ({
      stroke: t.stroke.toLowerCase(), distance_m: t.distanceM,
      time_seconds: Number(t.versions[0].timeSeconds), trial_date: dateOnly(t.trialDate), is_current: true,
    })),
    training_history: [...new Set(history.map((h) => h.exerciseId))].map((id) => ({ exercise_id: id })),
  };
  const result = await callAi("/training/recommendations", payload);
  if (result.success === false) {
    const errors = Array.isArray(result.errors) ? result.errors.map((message) => ({ field: "ai", message: String(message) })) : [];
    throw new AppError(422, "AI_VALIDATION_ERROR", "بيانات التوصيات غير مقبولة لدى الخدمة", errors);
  }
  if (result.success !== true || !Array.isArray(result.recommendations)) {
    throw new AppError(502, "AI_GENERATION_FAILED", "لم تنجح خدمة التوصيات في توليد الخطة");
  }
  if (result.recommendations.some((r) => !r || typeof r.exercise_id !== "string" ||
    typeof r.exercise_name !== "string" || r.exercise_id.length > 50 || r.exercise_name.length > 200)) {
    throw new AppError(502, "AI_BAD_RESPONSE", "بيانات التوصيات غير صالحة");
  }
  const plan = await prisma.trainingPlan.create({ data: {
    swimmerId: swimmer.id, createdBy: req.user.userId,
    metadata: {
      warnings: result.warnings || [], missing_information: result.missing_information || [],
      performance_analysis: result.performance_analysis || {},
    },
    recommendations: { create: result.recommendations.map((r) => ({
      exerciseId: r.exercise_id, exerciseName: r.exercise_name, details: r,
    })) },
  }, include: { recommendations: true } });
  success(res, plan, "تم حفظ التوصيات للمراجعة", 201);
}
async function listPlans(req, res) {
  const swimmer = await getSwimmer(req);
  const plans = await prisma.trainingPlan.findMany({
    where: { swimmerId: swimmer.id }, include: { recommendations: true },
    orderBy: { id: "desc" },
  });
  success(res, plans, "تم جلب التوصيات");
}
async function review(req, res) {
  const academyId = await resolveAcademyId(req);
  const row = await prisma.trainingRecommendation.findFirst({
    where: { id: req.validated.params.recommendationId, plan: { swimmer: { academyId } } },
    include: { plan: { select: { swimmerId: true } } },
  });
  if (!row) throw new AppError(404, "NOT_FOUND", "التوصية غير موجودة");
  await findSwimmer(row.plan.swimmerId, academyId, req.user);
  const updated = await prisma.trainingRecommendation.updateMany({
    where: { id: row.id, status: "pending" },
    data: { status: req.body.status, reviewedBy: req.user.userId, reviewedAt: new Date(), reviewComment: req.body.comment },
  });
  if (!updated.count) throw new AppError(409, "ALREADY_REVIEWED", "تمت مراجعة التوصية بالفعل");
  success(res, await prisma.trainingRecommendation.findUnique({ where: { id: row.id } }), "تم حفظ المراجعة");
}

module.exports = { getGoals, setGoals, listHistory, addHistory, generate, listPlans, review };