const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/attendance.validator");
const c = require("../controllers/attendance.controller");
const attView = require("../controllers/attendanceview.controller"); // عرض ونسب الحضور (بتاعتك)

const router = express.Router();
router.use(requireAuth);

const view = authorize("admin", "academy_owner", "coach"); // قراءة
const record = authorize("admin", "coach"); // تسجيل وتعديل
const adminOnly = authorize("admin"); // حذف
const anyRole = authorize("admin", "academy_owner", "coach", "parent", "swimmer");


router.get("/sessions/:id/attendance", view, validate({ params: idParam }), c.list);
router.put("/sessions/:id/attendance", record, validate({ params: idParam, body: v.saveAttendance }), c.save);
router.patch("/sessions/:id/attendance/:swimmerId", record, validate({ params: v.swimmerParams, body: v.updateOne }), c.updateOne);
router.delete("/sessions/:id/attendance/:swimmerId", adminOnly, validate({ params: v.swimmerParams }), c.remove);


// ---- عرض الحضور والنسبة  ----
router.get("/swimmers/:id/attendance", anyRole, validate({ params: idParam, query: v.listQuery }), attView.list);
router.get("/swimmers/:id/attendance/rate", anyRole, validate({ params: idParam, query: v.rateQuery }), attView.rate);
router.get("/parent/me/children/:id/attendance", authorize("parent"), validate({ params: idParam, query: v.listQuery }), attView.childAttendance);
router.get("/swimmer/me/attendance", authorize("swimmer"), validate({ query: v.listQuery }), attView.myAttendance);

module.exports = router;

