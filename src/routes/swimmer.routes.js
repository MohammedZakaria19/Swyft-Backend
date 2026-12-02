const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/swimmer.validator");
const c = require("../controllers/swimmer.controller");
const pv = require("../validators/parent.validator");
const pc = require("../controllers/parent.controller");

const router = express.Router();

router.use(requireAuth);

router.get("/", authorize("admin", "academy_owner", "coach"), validate({ query: v.listQuery }), c.list);
router.get("/:id", authorize("admin", "academy_owner", "coach", "parent", "swimmer"), validate({ params: idParam }), c.getOne);
router.get("/:id/groups", authorize("admin", "academy_owner", "coach", "parent", "swimmer"), validate({ params: idParam }), c.listGroups);
router.post("/", authorize("admin", "academy_owner"), validate({ body: v.createSwimmer }), c.create);
router.patch("/:id", authorize("admin", "academy_owner"), validate({ params: idParam, body: v.updateSwimmer }), c.update);
router.patch("/:id/status", authorize("admin", "academy_owner"), validate({ params: idParam, body: v.updateStatus }), c.updateStatus);
router.post("/:id/parents", authorize("admin", "academy_owner"), validate({ params: idParam, body: pv.linkParent }), pc.link);
router.get("/:id/parents", authorize("admin", "academy_owner"), validate({ params: idParam }), pc.listForSwimmer);
router.delete("/:id/parents/:linkId", authorize("admin", "academy_owner"), validate({ params: pv.linkParams }), pc.unlink);

module.exports = router;