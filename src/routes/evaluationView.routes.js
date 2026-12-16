const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/evaluationView.validator");
const c = require("../controllers/evaluationView.controller");

const router = express.Router();
router.use(requireAuth);

const anyRole = authorize("admin", "academy_owner", "coach", "parent", "swimmer");

router.get("/swimmers/:id/evaluations", anyRole, validate({ params: idParam, query: v.listQuery }), c.list);
router.get("/evaluations/:id", anyRole, validate({ params: idParam }), c.getOne);

module.exports = router;