const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { addDays, localDateOf } = require("../utils/time");
const { findSwimmer, findForFamily, isFamily } = require("./swimmer.controller");

const CORE_QUESTIONS = [
  { key: "body_position", label: "Body Position", required: true },
  { key: "leg_kick", label: "Leg Kick", required: true },
  { key: "arm_stroke", label: "Arm Stroke", required: true },
  { key: "breathing", label: "Breathing", required: true },
  { key: "turns_starts", label: "Turns and Starts", required: false },
];

const evaluationInclude = {
  swimmer: { select: { id: true, fullName: true } },
  creator: { select: { id: true, name: true } },
  versions: {
    orderBy: { version: "desc" },
    include: {
      scores: { orderBy: { skill: "asc" } },
      recorder: { select: { id: true, name: true } },
    },
  },
};

const latestEvaluationInclude = {
  ...evaluationInclude,
  versions: {
    take: 1,
    orderBy: { version: "desc" },
    include: {
      scores: { orderBy: { skill: "asc" } },
      recorder: { select: { id: true, name: true } },
    },
  },
};

const latestTimeTrialInclude = {
  swimmer: { select: { id: true, fullName: true } },
  creator: { select: { id: true, name: true } },
  versions: {
    take: 1,
    orderBy: { version: "desc" },
    include: { recorder: { select: { id: true, name: true } } },
  },
};

const allTimeTrialVersionsInclude = {
  swimmer: { select: { id: true, fullName: true } },
  versions: {
    orderBy: { version: "asc" },
    include: { recorder: { select: { id: true, name: true } } },
  },
};

const dateValue = (value) => new Date(`${value}T00:00:00.000Z`);
const todayCairo = () => localDateOf(new Date(), "Africa/Cairo");

const authorizedSwimmer = (req, academyId, swimmerId) =>
  isFamily(req.user)
    ? findForFamily(swimmerId, req.user, academyId)
    : findSwimmer(swimmerId, academyId, req.user);

const ensureSessionForSwimmer = async (sessionId, swimmerId, academyId, user) => {
  const session = await prisma.session.findFirst({
    where: {
      id: sessionId,
      academyId,
      ...(user.role === "coach" && { group: { coachId: user.userId } }),
    },
    select: { id: true, startsAt: true, groupId: true },
  });
  if (!session) throw new AppError(404, "NOT_FOUND", "الجلسة غير موجودة للسباح");

  const sessionDate = dateValue(localDateOf(session.startsAt, "Africa/Cairo"));
  const enrollment = await prisma.swimmerGroup.findFirst({
    where: {
      academyId,
      groupId: session.groupId,
      swimmerId,
      joinedAt: { lte: sessionDate },
      OR: [{ leftAt: null }, { leftAt: { gte: sessionDate } }],
    },
    select: { id: true },
  });
  if (!enrollment) throw new AppError(404, "NOT_FOUND", "السباح لم يكن مسجلًا في جروب الجلسة وقتها");
  return session;
};

const validateAnswerKeys = async (academyId, answerMap) => {
  const customQuestions = await prisma.evaluationQuestion.findMany({
    where: { academyId, isActive: true },
    select: { key: true },
  });
  const allowed = new Set([
    ...CORE_QUESTIONS.map((question) => question.key),
    ...customQuestions.map((question) => question.key),
  ]);
  const unknown = Object.keys(answerMap).filter((key) => !allowed.has(key));
  if (unknown.length) {
    throw new AppError(422, "VALIDATION_ERROR", "يوجد سؤال غير معروف أو غير نشط", [
      { field: "body.answers", message: `مفاتيح غير صالحة: ${unknown.join(", ")}` },
    ]);
  }
};

const formatEvaluationVersion = (version, swimmerId) => ({
  swimmerId,
  id: version.id,
  version: version.version,
  evaluatedOn: localDateOf(version.evaluatedOn, "UTC"),
  overallLevel: version.overallLevel,
  style: version.style,
  comment: version.comment,
  scores: Object.fromEntries(version.scores.map(({ skill, score }) => [skill, Number(score)])),
  recordedBy: version.recorder,
  createdAt: version.createdAt,
});

const formatEvaluation = (evaluation) => {
  const versions = evaluation.versions ?? [];
  return {
    id: evaluation.id,
    academyId: evaluation.academyId,
    swimmer: evaluation.swimmer,
    sessionId: evaluation.sessionId,
    createdBy: evaluation.creator,
    createdAt: evaluation.createdAt,
    currentVersion: versions[0] ? formatEvaluationVersion(versions[0], evaluation.swimmerId) : null,
    ...(versions.length > 1 && { versions: versions.map((version) => formatEvaluationVersion(version, evaluation.swimmerId)) }),
  };
};

const formatTimeTrialVersion = (version) => ({
  id: version.id,
  version: version.version,
  timeSeconds: Number(version.timeSeconds),
  changeReason: version.changeReason,
  recordedBy: version.recorder,
  createdAt: version.createdAt,
});

const formatTimeTrial = (trial) => {
  const versions = trial.versions ?? [];
  return {
    id: trial.id,
    academyId: trial.academyId,
    swimmer: trial.swimmer,
    sessionId: trial.sessionId,
    stroke: trial.stroke, type: trial.type,
    distanceM: trial.distanceM,
    trialDate: localDateOf(trial.trialDate, "UTC"),
    createdBy: trial.creator,
    createdAt: trial.createdAt,
    currentVersion: versions[0] ? formatTimeTrialVersion(versions[0]) : null,
  };
};

const findEvaluation = async (evaluationId, academyId, user) => {
  const evaluation = await prisma.evaluation.findFirst({
    where: { id: evaluationId, academyId },
    include: evaluationInclude,
  });
  if (!evaluation) throw new AppError(404, "NOT_FOUND", "التقييم غير موجود");
  await authorizedSwimmer({ user }, academyId, evaluation.swimmerId);
  return evaluation;
};

const findTimeTrial = async (timeTrialId, academyId, user, include = latestTimeTrialInclude) => {
  const trial = await prisma.timeTrial.findFirst({
    where: { id: timeTrialId, academyId },
    include,
  });
  if (!trial) throw new AppError(404, "NOT_FOUND", "قياس الزمن غير موجود");
  await authorizedSwimmer({ user }, academyId, trial.swimmerId);
  return trial;
};

const createEvaluationVersionRecord = async (tx, evaluationId, body, userId, version) =>
  tx.evaluationVersion.create({
    data: {
      evaluationId,
      version,
      evaluatedOn: dateValue(body.evaluation_date),
      overallLevel: body.overall_level,
      style: body.style,
      comment: body.comment ?? null,
      recordedBy: userId,
      scores: {
        create: Object.entries(body.answers).map(([skill, score]) => ({ skill, score })),
      },
    },
  });

const findQuestions = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const custom = await prisma.evaluationQuestion.findMany({
    where: { academyId, isActive: true },
    select: { id: true, key: true, label: true },
    orderBy: { id: "asc" },
  });
  success(res, {
    ratingScale: { min: 1, max: 5 },
    items: [
      ...CORE_QUESTIONS.map((question) => ({ ...question, id: null, custom: false })),
      ...custom.map((question) => ({ ...question, required: false, custom: true })),
    ],
  }, "تم جلب أسئلة التقييم");
};

const createQuestion = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { key, label } = req.body;
  if (CORE_QUESTIONS.some((question) => question.key === key)) {
    throw new AppError(409, "CONFLICT", "مفتاح السؤال مستخدم ضمن المهارات الأساسية");
  }

  try {
    const question = await prisma.evaluationQuestion.create({
      data: { academyId, key, label, createdBy: req.user.userId },
      select: { id: true, key: true, label: true, isActive: true, createdAt: true },
    });
    success(res, question, "تم إضافة سؤال التقييم", 201);
  } catch (error) {
    if (error.code === "P2002") throw new AppError(409, "CONFLICT", "مفتاح السؤال موجود بالفعل");
    throw error;
  }
};

const createEvaluation = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await findSwimmer(req.validated.params.id, academyId, req.user);
  const body = req.body;
  await validateAnswerKeys(academyId, body.answers);
  if (body.session_id) await ensureSessionForSwimmer(body.session_id, swimmer.id, academyId, req.user);

  const evaluation = await prisma.$transaction(async (tx) => {
    const created = await tx.evaluation.create({
      data: {
        academyId,
        swimmerId: swimmer.id,
        sessionId: body.session_id ?? null,
        createdBy: req.user.userId,
      },
    });
    await createEvaluationVersionRecord(tx, created.id, body, req.user.userId, 1);
    return tx.evaluation.findUnique({ where: { id: created.id }, include: latestEvaluationInclude });
  });

  success(res, formatEvaluation(evaluation), "تم تسجيل التقييم", 201);
};

const listEvaluations = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const { page, limit, from, to } = req.validated.query;
  const dateFilter = from || to
    ? { evaluatedOn: { ...(from && { gte: dateValue(from) }), ...(to && { lte: dateValue(to) }) } }
    : undefined;
  const where = {
    academyId,
    swimmerId: swimmer.id,
    ...(dateFilter && { versions: { some: dateFilter } }),
  };
  const [rows, total] = await Promise.all([
    prisma.evaluation.findMany({
      where,
      include: latestEvaluationInclude,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.evaluation.count({ where }),
  ]);
  success(res, {
    swimmerId: swimmer.id,
    items: rows.map(formatEvaluation),
    page,
    limit,
    total,
  }, "تم جلب التقييمات");
};

const getEvaluation = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const evaluation = await findEvaluation(req.validated.params.evaluationId, academyId, req.user);
  success(res, formatEvaluation(evaluation), "تم جلب التقييم");
};

const createEvaluationVersion = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const evaluation = await findEvaluation(req.validated.params.evaluationId, academyId, req.user);
  await validateAnswerKeys(academyId, req.body.answers);
  const latest = evaluation.versions[0]?.version ?? 0;

  await prisma.$transaction(async (tx) => {
    await createEvaluationVersionRecord(tx, evaluation.id, req.body, req.user.userId, latest + 1);
  });
  const updated = await prisma.evaluation.findUnique({ where: { id: evaluation.id }, include: evaluationInclude });
  success(res, formatEvaluation(updated), "تم حفظ إصدار جديد من التقييم", 201);
};

const listEvaluationVersions = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const evaluation = await findEvaluation(req.validated.params.evaluationId, academyId, req.user);
  success(res, {
    evaluationId: evaluation.id,
    items: [...evaluation.versions].sort((a, b) => a.version - b.version).map((version) => formatEvaluationVersion(version, evaluation.swimmerId)),
  }, "تم جلب إصدارات التقييم");
};

const progress = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const rows = await prisma.evaluation.findMany({
    where: { academyId, swimmerId: swimmer.id },
    include: latestEvaluationInclude,
    orderBy: { createdAt: "desc" },
  });
  const history = rows.map(formatEvaluation);
  const skillKeys = [...new Set(history.flatMap((item) => Object.keys(item.currentVersion?.scores ?? {})))];
  const skillProgress = Object.fromEntries(skillKeys.map((key) => {
    const values = history
      .map((item) => ({ evaluatedOn: item.currentVersion?.evaluatedOn, score: item.currentVersion?.scores[key] }))
      .filter((item) => item.score !== undefined);
    return [key, {
      latest: values[0] ?? null,
      previous: values[1] ?? null,
      change: values.length > 1 ? values[0].score - values[1].score : null,
    }];
  }));
  success(res, { swimmerId: swimmer.id, evaluationCount: history.length, skills: skillProgress, history }, "تم حساب تقدم السباح");
};

const createTimeTrial = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await findSwimmer(req.validated.params.id, academyId, req.user);
  const body = req.body;
  const session = body.session_id
    ? await ensureSessionForSwimmer(body.session_id, swimmer.id, academyId, req.user)
    : null;
  const trialDate = body.trial_date ?? (session ? localDateOf(session.startsAt, "Africa/Cairo") : todayCairo());

  try {
    const trial = await prisma.$transaction(async (tx) => {
      const created = await tx.timeTrial.create({
        data: {
          academyId,
          swimmerId: swimmer.id,
          sessionId: body.session_id ?? null,
          stroke: body.stroke,
            type: body.trial_type ?? null,
          distanceM: body.distance_m,
          trialDate: dateValue(trialDate),
          createdBy: req.user.userId,
        },
      });
      await tx.timeTrialVersion.create({
        data: {
          timeTrialId: created.id,
          version: 1,
          timeSeconds: String(body.time_seconds),
          recordedBy: req.user.userId,
        },
      });
      return tx.timeTrial.findUnique({ where: { id: created.id }, include: latestTimeTrialInclude });
    });
    success(res, formatTimeTrial(trial), "تم تسجيل قياس الزمن", 201);
  } catch (error) {
    if (error.code === "P2002") throw new AppError(409, "CONFLICT", "يوجد قياس مسجل لنفس السباح والمسافة في هذه الجلسة");
    throw error;
  }
};

const listTimeTrials = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const { page, limit, from, to } = req.validated.query;
  const where = {
    academyId,
    swimmerId: swimmer.id,
    ...(from || to ? {
      trialDate: {
        ...(from && { gte: dateValue(from) }),
        ...(to && { lte: dateValue(to) }),
      },
    } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.timeTrial.findMany({
      where,
      include: latestTimeTrialInclude,
      orderBy: [{ trialDate: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.timeTrial.count({ where }),
  ]);
  success(res, { swimmerId: swimmer.id, items: rows.map(formatTimeTrial), page, limit, total }, "تم جلب قياسات الزمن");
};

const compareTimeTrials = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const { stroke, distance_m } = req.validated.query;
  const rows = await prisma.timeTrial.findMany({
    where: { academyId, swimmerId: swimmer.id, stroke, distanceM: distance_m },
    include: latestTimeTrialInclude,
    orderBy: [{ trialDate: "asc" }, { createdAt: "asc" }],
  });
  success(res, {
    swimmerId: swimmer.id,
    stroke,
    distanceM: distance_m,
    items: rows.map(formatTimeTrial),
  }, "تمت مقارنة القياسات المتطابقة");
};

const createTimeTrialVersion = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const trial = await findTimeTrial(req.validated.params.timeTrialId, academyId, req.user, allTimeTrialVersionsInclude);
  const latest = trial.versions.at(-1)?.version ?? 0;
  await prisma.timeTrialVersion.create({
    data: {
      timeTrialId: trial.id,
      version: latest + 1,
      timeSeconds: String(req.body.time_seconds),
      changeReason: req.body.change_reason ?? null,
      recordedBy: req.user.userId,
    },
  });
  const updated = await findTimeTrial(trial.id, academyId, req.user);
  success(res, formatTimeTrial(updated), "تم حفظ إصدار جديد من قياس الزمن", 201);
};

const listTimeTrialVersions = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const trial = await findTimeTrial(req.validated.params.timeTrialId, academyId, req.user, allTimeTrialVersionsInclude);
  success(res, {
    timeTrialId: trial.id,
    items: trial.versions.map(formatTimeTrialVersion),
  }, "تم جلب إصدارات القياس");
};

module.exports = {
  listQuestions: findQuestions,
  createQuestion,
  createEvaluation,
  listEvaluations,
  getEvaluation,
  createEvaluationVersion,
  listEvaluationVersions,
  progress,
  createTimeTrial,
  listTimeTrials,
  compareTimeTrials,
  createTimeTrialVersion,
  listTimeTrialVersions,
};
