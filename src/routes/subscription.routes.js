const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/subscription.validator");
const c = require("../controllers/subscription.controller");

const router = express.Router();
router.use(requireAuth);

const owner = authorize("academy_owner");
const subscriptionReaders = authorize("academy_owner", "parent", "swimmer");
const planReaders = authorize("academy_owner", "parent", "swimmer");

router.get("/subscription-plans", planReaders, c.listPlans);
router.post("/subscription-plans", owner, validate({ body: v.createPlan }), c.createPlan);
router.patch("/subscription-plans/:planId", owner, validate({ params: v.planIdParam, body: v.updatePlan }), c.updatePlan);

router.post("/swimmers/:id/subscriptions", owner, validate({ params: idParam, body: v.createSubscription }), c.createSubscription);
router.get("/subscriptions", owner, validate({ query: v.listSubscriptions }), c.listSubscriptions);
router.get("/subscriptions/:subscriptionId", subscriptionReaders, validate({ params: v.subscriptionParam }), c.getSubscription);
router.patch("/subscriptions/:subscriptionId/status", owner, validate({ params: v.subscriptionParam, body: v.updateSubscriptionStatus }), c.updateSubscriptionStatus);

router.post("/subscriptions/:subscriptionId/payments", owner, validate({ params: v.subscriptionParam, body: v.recordPayment }), c.recordPayment);
router.get("/subscriptions/:subscriptionId/payments", subscriptionReaders, validate({ params: v.subscriptionParam }), c.listPayments);
router.post("/payments/:paymentId/void", owner, validate({ params: v.paymentParam, body: v.voidPayment }), c.voidPayment);

module.exports = router;
