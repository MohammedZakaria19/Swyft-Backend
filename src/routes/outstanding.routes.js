const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const v = require("../validators/outstanding.validator");
const c = require("../controllers/outstanding.controller");

const router = express.Router();

router.get(
  "/outstanding-balances",
  requireAuth,
  authorize("academy_owner"),
  validate({ query: v.listOutstanding }),
  c.listOutstandingBalances
);

module.exports = router;
