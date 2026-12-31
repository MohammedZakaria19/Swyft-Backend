const express = require("express");
const { z } = require("zod");
const requireAuth = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const validateBody = require("../validators/validate");
const { loginSchema } = require("../validators/auth.validator");
const { login } = require("../controllers/auth.controller");
const c = require("../controllers/flutter.controller");
const e = require("../controllers/flutterEvaluation.controller");
const router = express.Router();
router.use((req,res,next) => {
  const json = res.json.bind(res);
  res.json = (body) => res.statusCode >= 400 ? json({message:typeof body.message === "string" ? body.message : "Request failed",
    code:body.code || body.errorCode || ({400:"BAD_REQUEST",401:"UNAUTHORIZED",403:"FORBIDDEN",404:"NOT_FOUND"}[res.statusCode] || "INTERNAL_SERVER_ERROR")}) : json(body);
  next();
});
const identifier = z.string().regex(/^[1-9]\d*$/).refine((v) => Number.isSafeInteger(Number(v)));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => {
  const d = new Date(v + "T00:00:00Z");
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10) === v;
});
const dateTime = z.string().datetime({offset:true});
const record = z.object({swimmerId:identifier,status:z.enum(["pending","present","absent","excused"]),
  checkInTime:dateTime.nullable().optional(),note:z.string().max(500).nullable().optional()});
const save = z.object({date,sessions:z.array(z.object({sessionId:identifier,records:z.array(record).min(1).max(200)
  .refine((a) => new Set(a.map((r) => r.swimmerId)).size===a.length)})).min(1).max(100)
  .refine((a) => new Set(a.map((s) => s.sessionId)).size===a.length)});
const groupPatch = z.object({name:z.string().trim().min(1).max(150).optional(),
  category:z.enum(["competitive","junior","beginners","masters"]).nullable().optional(),
  division:z.string().trim().max(100).nullable().optional(),levelLabel:z.string().trim().max(100).nullable().optional()}).strict();
const levelProgress = z.object({title:z.string(),nextLevel:z.string(),progress:z.number().min(0).max(1),
  currentStandard:z.string(),targetGoal:z.string()});
const swimmerPatch = z.object({levelNumber:z.number().int().positive().nullable().optional(),
  specialty:z.string().trim().max(100).nullable().optional(),imageUrl:z.string().url().max(1000).nullable().optional(),
  profileDetails:z.object({levelProgress:levelProgress.nullable().optional(),strokeRate:z.number().nonnegative().nullable().optional(),
    cadenceLabel:z.string().max(100).nullable().optional()}).optional()}).strict();
const coachPatch = z.object({name:z.string().trim().min(2).max(100).optional(),roleTitle:z.string().max(100).optional(),
  season:z.string().max(40).optional(),facility:z.string().max(200).optional(),imageUrl:z.string().url().nullable().optional(),
  experiences:z.array(z.object({title:z.string(),club:z.string(),period:z.string(),description:z.string()})).max(100).optional(),
  certifications:z.array(z.string().max(200)).max(100).optional(),
  preferences:z.object({notificationsEnabled:z.boolean().optional(),laneTimersSynced:z.boolean().optional(),
    language:z.enum(["en","ar"]).optional()}).optional()}).strict();
router.post("/auth/login",validateBody(loginSchema),(req,res,next) => {
  const json = res.json.bind(res);
  res.json = (body) => json(body.user ? {...body,user:{...body.user,id:String(body.user.id)}} :
    {...body,code:res.statusCode===401 ? "INVALID_CREDENTIALS" : "BAD_REQUEST"});
  return login(req,res,next);
});
router.use(requireAuth,authorize("coach"));
router.get("/evaluations/context",(req,res,next) => {
  const query = z.object({swimmerId:identifier,type:z.enum(["morning","drills","endurance"])}).safeParse(req.query);
  if (!query.success) return res.status(400).json({message:"Invalid evaluation context",code:"BAD_REQUEST"});
  return e.evaluationContext(req,res,next);
});
const card = z.object({swimmerId:identifier,trialId:identifier});
const submission = card.extend({type:z.enum(["morning","drills","endurance"]),
  metrics:z.array(z.object({key:z.string().regex(/^[a-z][a-z0-9_]{1,39}$/),
    score:z.number().int().min(1).max(5)})).min(1).max(50)
    .refine((a) => new Set(a.map((m) => m.key)).size === a.length),
  note:z.string().max(1000).nullable().optional()});
router.post("/evaluations",validateBody(submission),e.submit);
router.post("/ai/summary",validateBody(card),e.summary);
router.post("/ai/drills",validateBody(card),e.drills);
router.get("/coach/home",c.home);
router.get("/coach/profile",c.coachProfile);
router.patch("/coach/profile",validateBody(coachPatch),c.updateCoachProfile);
router.get("/groups",c.groups);
router.get("/groups/:id",c.group);
router.patch("/groups/:id",validateBody(groupPatch),c.updateGroup);
router.patch("/groups/:id/swimmers/:swimmerId",validateBody(z.object({lane:z.number().int().positive().nullable().optional(),status:z.enum(["on_deck","off_deck"]).nullable().optional()}).refine((v) => v.lane !== undefined || v.status !== undefined)),c.updateLane);
router.get("/swimmers/:id",c.profile);
router.patch("/swimmers/:id",validateBody(swimmerPatch),c.updateSwimmer);
router.post("/swimmers/:id/notes",validateBody(z.object({note:z.string().trim().min(1).max(2000),sessionId:identifier.nullable().optional()})),c.addNote);
router.get("/attendance",(req,res,next) => {
  const parsed = date.safeParse(req.query.date);
  if (!parsed.success) return res.status(400).json({message:"Invalid date",code:"BAD_REQUEST"});
  return c.attendance(req,res,next);
});
router.post("/attendance",validateBody(save),c.saveAttendance);
module.exports = router;