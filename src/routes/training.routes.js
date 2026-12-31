const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/training.validator");
const c = require("../controllers/training.controller");

const router = express.Router();
router.use(requireAuth);
const staff = authorize("admin", "academy_owner", "coach");
const writers = authorize("academy_owner", "coach");
router.get("/swimmers/:id/training-goals", staff, validate({ params: idParam }), c.getGoals);
router.put("/swimmers/:id/training-goals", writers, validate({ params: idParam, body: v.goals }), c.setGoals);
router.get("/swimmers/:id/training-history", staff, validate({ params: idParam }), c.listHistory);
router.post("/swimmers/:id/training-history", writers, validate({ params: idParam, body: v.history }), c.addHistory);
router.get("/swimmers/:id/training-recommendations", staff, validate({ params: idParam }), c.listPlans);
router.post("/swimmers/:id/training-recommendations", writers, validate({ params: idParam }), c.generate);
router.patch("/training-recommendations/:recommendationId/review", writers,
  validate({ params: v.recommendationParam, body: v.review }), c.review);

module.exports = router;