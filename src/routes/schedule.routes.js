const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/schedule.validator");
const gv = require("../validators/groupSwimmer.validator");
const sc = require("../controllers/schedule.controller");
const ss = require("../controllers/session.controller");
const gc = require("../controllers/groupSwimmer.controller");

const router = express.Router();
router.use(requireAuth);

const manage = authorize("admin", "academy_owner");
const staff = authorize("admin", "academy_owner", "coach");
const view = authorize("admin", "academy_owner", "coach", "parent", "swimmer");

// ---- Schedules ----
router.get("/schedules", manage, sc.list);
router.post("/schedules", manage, validate({ body: v.createSchedule }), sc.create);
router.get("/schedules/:id", authorize("admin", "academy_owner", "coach", "parent", "swimmer"), validate({ params: idParam }), sc.getOne);
router.patch("/schedules/:id", manage, validate({ params: idParam, body: v.updateSchedule }), sc.update);
router.post("/schedules/:id/sessions", manage, validate({ params: idParam, body: v.generateSessions }), sc.generate);

// ---- Sessions ----
router.get("/sessions", view, validate({ query: v.sessionsQuery }), ss.list);
router.post("/sessions", manage, validate({ body: v.createSession }), ss.create);
router.get("/sessions/:id", authorize("admin", "academy_owner", "coach", "parent", "swimmer"), validate({ params: idParam }), ss.getOne);
router.patch("/sessions/:id", manage, validate({ params: idParam, body: v.updateSession }), ss.update);
router.patch("/sessions/:id/status", manage, validate({ params: idParam, body: v.updateSessionStatus }), ss.updateStatus);
router.post("/sessions/:id/lanes", manage, validate({ params: idParam, body: v.assignLanes }), ss.assignLanes);

// ---- جدولي ----
router.get("/me/schedule", authorize("coach", "parent", "swimmer"), validate({ query: v.sessionsQuery }), ss.mySchedule);

// ---- سباحين الجروب ----
router.post("/groups/:id/swimmers", manage, validate({ params: idParam, body: gv.enroll }), gc.enroll);
router.get("/groups/:id/swimmers", staff, validate({ params: idParam }), gc.listSwimmers);
router.patch("/groups/:id/swimmers/:enrollmentId", manage, validate({ params: gv.params, body: gv.endEnrollment }), gc.endEnrollment);

module.exports = router;

