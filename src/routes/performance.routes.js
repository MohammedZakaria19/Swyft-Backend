const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/performance.validator");
const c = require("../controllers/performance.controller");

const router = express.Router();
router.use(requireAuth);

const staff = authorize("admin", "academy_owner", "coach");
const writers = authorize("academy_owner", "coach");
const readers = authorize("admin", "academy_owner", "coach", "parent", "swimmer");

router.get("/evaluation-questions", staff, c.listQuestions);
router.post("/evaluation-questions", authorize("academy_owner"), validate({ body: v.createQuestion }), c.createQuestion);

router.post("/swimmers/:id/evaluations", writers, validate({ params: idParam, body: v.evaluationBody }), c.createEvaluation);
router.get("/swimmers/:id/evaluations", readers, validate({ params: idParam, query: v.listQuery }), c.listEvaluations);
router.get("/swimmers/:id/progress", readers, validate({ params: idParam }), c.progress);
router.get("/evaluations/:evaluationId", readers, validate({ params: v.evaluationParam }), c.getEvaluation);
router.post("/evaluations/:evaluationId/versions", writers, validate({ params: v.evaluationParam, body: v.evaluationBody }), c.createEvaluationVersion);
router.get("/evaluations/:evaluationId/versions", staff, validate({ params: v.evaluationParam }), c.listEvaluationVersions);

router.get("/swimmers/:id/time-trials/compare", readers, validate({ params: idParam, query: v.compareQuery }), c.compareTimeTrials);
router.post("/swimmers/:id/time-trials", writers, validate({ params: idParam, body: v.createTimeTrial }), c.createTimeTrial);
router.get("/swimmers/:id/time-trials", readers, validate({ params: idParam, query: v.listQuery }), c.listTimeTrials);
router.post("/time-trials/:timeTrialId/versions", writers, validate({ params: v.timeTrialParam, body: v.createTimeTrialVersion }), c.createTimeTrialVersion);
router.get("/time-trials/:timeTrialId/versions", staff, validate({ params: v.timeTrialParam }), c.listTimeTrialVersions);

module.exports = router;
