const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const v = require("../validators/report.validator");
const c = require("../controllers/report.controller");
const { idParam } = require("../validators/common.validator");
const owner = authorize("academy_owner"); // المالي للمالك بس

const router = express.Router();
router.use(requireAuth);

// التقارير الإدارية: الأدمن والمالك بس (حسب الـ MVP)
const reports = authorize("admin", "academy_owner");

router.get("/dashboard/overview", reports, c.overview);
router.get("/reports/attendance", reports, validate({ query: v.attendanceReport }), c.attendance);
router.get("/reports/groups/:id/performance", reports, validate({ params: idParam }), c.groupPerformance);
router.get("/reports/finance", owner, validate({ query: v.financeReport }), c.finance);
module.exports = router;