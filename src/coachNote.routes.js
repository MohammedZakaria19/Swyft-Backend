const express = require("express");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validate = require("../middlewares/validate.middleware");
const { idParam } = require("../validators/common.validator");
const v = require("../validators/coachNote.validator");
const c = require("../controllers/coachNote.controller");

const router = express.Router();
router.use(requireAuth);

const staff = authorize("admin", "academy_owner", "coach");
const anyRole = authorize("admin", "academy_owner", "coach", "parent", "swimmer");

router.get("/swimmers/:id/notes", anyRole, validate({ params: idParam, query: v.listQuery }), c.list);
router.post("/swimmers/:id/notes", staff, validate({ params: idParam, body: v.createNote }), c.create);
router.patch("/notes/:noteId", staff, validate({ params: v.noteParam, body: v.updateNote }), c.update);
router.delete("/notes/:noteId", staff, validate({ params: v.noteParam }), c.remove);

module.exports = router;
