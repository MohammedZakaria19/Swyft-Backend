const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/attendance.validator");
const c = require("../controllers/attendance.controller");

const router = express.Router();
router.use(requireAuth);

const view = authorize("admin", "academy_owner", "coach"); // قراءة
const record = authorize("admin", "coach"); // تسجيل وتعديل
const adminOnly = authorize("admin"); // حذف

router.get("/sessions/:id/attendance", view, validate({ params: idParam }), c.list);
router.put("/sessions/:id/attendance", record, validate({ params: idParam, body: v.saveAttendance }), c.save);
router.patch("/sessions/:id/attendance/:swimmerId", record, validate({ params: v.swimmerParams, body: v.updateOne }), c.updateOne);
router.delete("/sessions/:id/attendance/:swimmerId", adminOnly, validate({ params: v.swimmerParams }), c.remove);

module.exports = router;