const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const v = require("../validators/parent.validator");
const c = require("../controllers/parent.controller");

const router = express.Router();

router.use(requireAuth);

// GET /api/v1/parents
router.post("/parents", authorize("admin", "academy_owner"), validate({ body: v.createParent }), c.createParent);
router.get("/parents", authorize("admin", "academy_owner"), validate({ query: v.listQuery }), c.listParents);

// GET /api/v1/parent/me/children
router.get("/parent/me/children", authorize("parent"), c.myChildren);

// GET /api/v1/swimmer/me
router.get("/swimmer/me", authorize("swimmer"), c.swimmerMe);

module.exports = router;