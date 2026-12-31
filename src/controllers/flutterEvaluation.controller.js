const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { findSwimmer } = require("./swimmer.controller");
const { context, numberId, day } = require("./flutter.controller");
const { callAi } = require("../services/trainingAi");
const allowedSkills = new Set(["body_position","leg_kick","arm_stroke","breathing","turns_starts"]);
const rating = (score) => score === 5 ? "Excellent" : score === 4 ? "Optimal" : score === 3 ? "Good" : score === 2 ? "Fair" : "Needs improvement";
const title = (key) => key.split("_").filter(Boolean).map((s) => s[0].toUpperCase()+s.slice(1)).join(" ");
const current = {orderBy:{version:"desc"},take:1};
async function swimmerContext(req, value) {
  const academyId = await context(req), swimmerId = numberId(value);
  const swimmer = await findSwimmer(swimmerId,academyId,req.user);
  return {academyId,swimmer};
}
async function evaluationContext(req,res) {
  const {academyId,swimmer} = await swimmerContext(req,req.query.swimmerId);
  const trialQuery = {include:{versions:current},orderBy:[{trialDate:"desc"},{id:"desc"}]};
  const trial = await prisma.timeTrial.findFirst({...trialQuery,where:{academyId,swimmerId:swimmer.id,type:req.query.type}}) ??
    await prisma.timeTrial.findFirst({...trialQuery,where:{academyId,swimmerId:swimmer.id,type:null}});
  const membership = await prisma.swimmerGroup.findFirst({where:{academyId,swimmerId:swimmer.id,leftAt:null},
    include:{group:true},orderBy:{joinedAt:"desc"}});
  const evaluation = trial ? await prisma.evaluation.findFirst({where:{academyId,swimmerId:swimmer.id,timeTrialId:trial.id},
    include:{versions:{...current,include:{scores:true}}},orderBy:{id:"desc"}}) : null;
  const version = evaluation?.versions[0];
  const scores = version?.scores || [];
  const custom = await prisma.evaluationQuestion.findMany({where:{academyId,isActive:true},select:{key:true,label:true}});
  const labels = new Map([...[...allowedSkills,"dive_breakout","stroke_rate"].map((key) => [key,title(key)]),
    ...custom.map((q) => [q.key,q.label])]);
  const values = new Map(scores.map((s) => [s.skill,Number(s.score)]));
  for (const key of values.keys()) if (!labels.has(key)) labels.set(key,title(key));
  const metrics = [...labels].map(([key,label]) => ({key,title:label,score:values.get(key) ?? null,
    rating:values.has(key) ? rating(values.get(key)) : null}));
  let pbDiff = null;
  if (trial?.versions[0]) {
    const prior = await prisma.timeTrial.findMany({where:{academyId,swimmerId:swimmer.id,stroke:trial.stroke,distanceM:trial.distanceM,
      OR:[{trialDate:{lt:trial.trialDate}},{trialDate:trial.trialDate,id:{lt:trial.id}}]},include:{versions:current}});
    const times = prior.filter((t) => t.versions.length).map((t) => Number(t.versions[0].timeSeconds));
    if (times.length) pbDiff = +(Number(trial.versions[0].timeSeconds)-Math.min(...times)).toFixed(3);
  }
  const event = trial ? trial.distanceM+"m "+title(trial.stroke.toLowerCase()) : null;
  res.json({topBar:{session:trial?.sessionId ?? null},swimmer:{id:String(swimmer.id),name:swimmer.fullName,
    level:swimmer.levelNumber,info:membership ? membership.group.name+(membership.laneNumber == null ? "" : " • Lane "+membership.laneNumber) : null,
    imageUrl:swimmer.imageUrl},trial:trial?.versions[0] ? {id:String(trial.id),type:trial.type,
      title:trial.trialDate.toISOString().slice(0,10)+" • "+event+" Time-Trial",seconds:Number(trial.versions[0].timeSeconds),pbDiff,metrics} : null,
    note:version?.comment ?? null});
}
async function submit(req,res) {
  const {academyId,swimmer} = await swimmerContext(req,req.body.swimmerId);
  const trialId = numberId(req.body.trialId);
  const trial = await prisma.timeTrial.findFirst({where:{id:trialId,academyId,swimmerId:swimmer.id}});
  if (!trial) throw new AppError(404,"NOT_FOUND","Trial not found");
  if (trial.type && trial.type !== req.body.type) throw new AppError(400,"BAD_REQUEST","Trial type does not match");
  const level = await prisma.evaluationVersion.findFirst({where:{overallLevel:{not:null},evaluation:{academyId,swimmerId:swimmer.id}},
    orderBy:[{evaluatedOn:"desc"},{id:"desc"}],select:{overallLevel:true}});
  const saved = await prisma.$transaction(async (tx) => {
    if (!trial.type) await tx.timeTrial.update({where:{id:trial.id},data:{type:req.body.type}});
    const evaluation = await tx.evaluation.create({data:{academyId,swimmerId:swimmer.id,timeTrialId:trial.id,
      sessionId:trial.sessionId,createdBy:req.user.userId}});
    await tx.evaluationVersion.create({data:{evaluationId:evaluation.id,version:1,evaluatedOn:new Date(day()+"T00:00:00Z"),
      overallLevel:level?.overallLevel ?? null,style:trial.stroke,comment:req.body.note ?? null,recordedBy:req.user.userId,
      scores:{create:req.body.metrics.map((m) => ({skill:m.key,score:m.score}))}}});
    return evaluation;
  });
  res.status(201).json({id:String(saved.id),message:"Evaluation submitted"});
}
async function cardData(req) {
  const {academyId,swimmer} = await swimmerContext(req,req.body.swimmerId);
  const trial = await prisma.timeTrial.findFirst({where:{id:numberId(req.body.trialId),academyId,swimmerId:swimmer.id},
    include:{versions:current}});
  if (!trial) throw new AppError(404,"NOT_FOUND","Trial not found");
  const evaluation = await prisma.evaluation.findFirst({where:{academyId,swimmerId:swimmer.id,timeTrialId:trial.id},
    include:{versions:{...current,include:{scores:true}}},orderBy:{id:"desc"}});
  const v = evaluation?.versions[0];
  const history = await prisma.timeTrial.findMany({where:{academyId,swimmerId:swimmer.id,stroke:trial.stroke,distanceM:trial.distanceM,
    trialDate:{lte:trial.trialDate}},include:{versions:current},orderBy:[{trialDate:"asc"},{id:"asc"}]});
  const assessments = history.filter((t) => t.versions.length).map((t) => ({
    swimmer_id:swimmer.id,date:t.trialDate.toISOString().slice(0,10),
    technical:t.id===trial.id ? (v?.scores || []).filter((s) => allowedSkills.has(s.skill) &&
      Number.isInteger(Number(s.score)) && Number(s.score)>=1 && Number(s.score)<=5).map((s) => ({
        skill:s.skill,style:trial.stroke.toLowerCase(),score:Number(s.score)})) : [],
    performance:[{style:t.stroke.toLowerCase(),distance_meters:t.distanceM,completion_time_seconds:Number(t.versions[0].timeSeconds)}],
  }));
  if (!assessments.length) throw new AppError(422,"MISSING_DATA","No trial times available");
  const report = await callAi("/strengths-weaknesses/analyze",{assessments});
  return {academyId,swimmer,trial,history,report};
}
async function summary(req,res) {
  const {report} = await cardData(req);
  const collect = (section) => Object.values(section || {}).flat().filter((x) => x && typeof x === "object")
    .map((x) => x.skill || x.stroke || x.name).filter(Boolean);
  const strengths = collect(report.strengths), weaknesses = collect(report.weaknesses);
  const parts = [];
  if (strengths.length) parts.push("Strengths: "+[...new Set(strengths)].join(", "));
  if (weaknesses.length) parts.push("Focus on: "+[...new Set(weaknesses)].join(", "));
  if (!parts.length) throw new AppError(422,"INSUFFICIENT_DATA","Not enough analysis data for a summary");
  res.json({summary:parts.join(". ")+"."});
}
async function drills(req,res) {
  const {academyId,swimmer,trial,history,report} = await cardData(req);
  const level = await prisma.evaluationVersion.findFirst({where:{overallLevel:{not:null},evaluation:{academyId,swimmerId:swimmer.id}},
    orderBy:[{evaluatedOn:"desc"},{id:"desc"}]});
  if (!level || !swimmer.trainingGoals.length) throw new AppError(422,"MISSING_DATA","Set a skill level and training goals first");
  const past = await prisma.trainingHistory.findMany({where:{swimmerId:swimmer.id},select:{exerciseId:true}});
  const result = await callAi("/training/recommendations",{swimmer_id:swimmer.id,skill_level:level.overallLevel.toLowerCase(),
    training_goals:swimmer.trainingGoals,f2_report:report,performance_history:history.filter((t) => t.versions.length).map((t) => ({
      stroke:t.stroke.toLowerCase(),distance_m:t.distanceM,time_seconds:Number(t.versions[0].timeSeconds),
      trial_date:t.trialDate.toISOString().slice(0,10),is_current:true})),
    training_history:past.map((p) => ({exercise_id:p.exerciseId}))});
  if (!result.success || !Array.isArray(result.recommendations)) throw new AppError(502,"AI_ERROR","Recommendation generation failed");
  res.json({drills:result.recommendations.map((r) => ({title:r.exercise_name,description:(r.reasons || []).join(" ")}))});
}
module.exports = {evaluationContext,submit,summary,drills};