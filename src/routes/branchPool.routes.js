const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/branchPool.validator");
const c = require("../controllers/branchPool.controller");

const router = express.Router();
router.use(requireAuth);
const manage = authorize("admin", "academy_owner");
const view = authorize("admin", "academy_owner", "coach", "parent", "swimmer");

router.get("/branches", view, validate({ query: v.branchQuery }), c.listBranches);
router.post("/branches", manage, validate({ body: v.branchCreate }), c.createBranch);
router.get("/branches/:id", view, validate({ params: idParam }), c.getBranch);
router.patch("/branches/:id", manage, validate({ params: idParam, body: v.branchUpdate }), c.updateBranch);
router.get("/pools", view, validate({ query: v.poolQuery }), c.listPools);
router.post("/pools", manage, validate({ body: v.poolCreate }), c.createPool);
router.get("/pools/:id", view, validate({ params: idParam }), c.getPool);
router.patch("/pools/:id", manage, validate({ params: idParam, body: v.poolUpdate }), c.updatePool);

module.exports = router;
