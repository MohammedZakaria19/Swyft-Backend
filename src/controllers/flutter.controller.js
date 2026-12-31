const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { resolveAcademyId } = require("../utils/academyAccess");
const { findSwimmer } = require("./swimmer.controller");
const { DEFAULT_TZ, localToUtc, addDays } = require("../utils/time");

const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const id = (value) => value == null ? null : String(value);
const dateParts = (date) => Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
  timeZone: DEFAULT_TZ, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
}).formatToParts(date).filter((p) => p.type !== "literal").map((p) => [p.type, p.value]));
const day = (date = new Date()) => {
  const p = dateParts(date);
  return p.year + "-" + p.month + "-" + p.day;
};
function timestamp(value) {
  if (!value) return null;
  const d = new Date(value), p = dateParts(d);
  const localAsUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  const minutes = Math.round((localAsUtc - Math.floor(d.getTime() / 1000) * 1000) / 60000);
  const sign = minutes < 0 ? "-" : "+", abs = Math.abs(minutes);
  return p.year + "-" + p.month + "-" + p.day + "T" + p.hour + ":" + p.minute + ":" + p.second +
    sign + String(Math.floor(abs / 60)).padStart(2, "0") + ":" + String(abs % 60).padStart(2, "0");
}
function numberId(value) {
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new AppError(400, "BAD_REQUEST", "Invalid identifier");
  }
  return Number(value);
}
async function context(req) {
  if (!req.headers["x-academy-id"]) {
    const memberships = await prisma.coachMembership.findMany({
      where: { coachId: req.user.userId, status: "ACTIVE" }, select: { academyId: true },
    });
    if (memberships.length !== 1) throw new AppError(400, "ACADEMY_REQUIRED", "Select an academy using x-academy-id");
    req.headers["x-academy-id"] = String(memberships[0].academyId);
  }
  return resolveAcademyId(req);
}
const sessionLanes = (s) => (s?.lanes || []).map((l) => l.lane.laneNumber).sort((a,b) => a-b);
const laneInclude = { include: { lane: true } };
const currentMember = (m, date) => m.joinedAt.toISOString().slice(0,10) <= date &&
  (!m.leftAt || m.leftAt.toISOString().slice(0,10) >= date);
const eventName = (t) => t.distanceM + "m " + t.stroke[0] + t.stroke.slice(1).toLowerCase();
const seconds = (t) => t.versions[0] ? Number(t.versions[0].timeSeconds) : null;
function milestones(trials) {
  const best = new Map(), results = [];
  for (const t of [...trials].sort((a,b) => a.trialDate - b.trialDate || a.id - b.id)) {
    const time = seconds(t), key = [t.swimmerId, t.stroke, t.distanceM].join(":");
    if (time === null) continue;
    const prior = best.get(key);
    if (prior !== undefined && time < prior) results.push({ trial: t, diff: +(time-prior).toFixed(3) });
    if (prior === undefined || time < prior) best.set(key, time);
  }
  return results;
}
async function loadTrials(academyId, swimmerIds) {
  if (!swimmerIds.length) return [];
  return prisma.timeTrial.findMany({
    where: { academyId, swimmerId: { in: swimmerIds } },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, swimmer: true },
    orderBy: [{ trialDate: "asc" }, { id: "asc" }],
  });
}
async function loadGroups(academyId, coachId) {
  const today = day(), from = addDays(today, -27);
  return prisma.group.findMany({
    where: { academyId, coachId }, orderBy: { name: "asc" },
    include: {
      coach: { select: { id: true, name: true } },
      schedules: { where: { status: "active" }, include: { pool: true }, orderBy: { dayOfWeek: "asc" } },
      swimmerGroups: { include: { swimmer: true } },
      sessions: {
        where: { status: { not: "cancelled" }, startsAt: { gte: localToUtc(from,"00:00"), lt: localToUtc(addDays(today,1),"00:00") } },
        include: { lanes: laneInclude, pool: true, attendance: true }, orderBy: { startsAt: "desc" },
      },
    },
  });
}
function groupView(g, today = day()) {
  const members = g.swimmerGroups.filter((m) => currentMember(m, today));
  const schedule = g.schedules[0];
  const session = g.sessions.find((s) => day(s.startsAt) === today);
  const records = g.sessions.filter((s) => s.startsAt <= new Date()).flatMap((s) => s.attendance);
  const counted = records.filter((r) => ["present","late","absent"].includes(r.status));
  const present = counted.filter((r) => r.status !== "absent").length;
  const active = !!schedule || members.length > 0;
  return {
    id: id(g.id), title: g.name, division: g.division, level: g.levelLabel,
    category: g.category, statusLabel: active ? "Active Block" : "Inactive",
    isActive: active, days: [...new Set(g.schedules.map((s) => days[s.dayOfWeek]).filter(Boolean))],
    startTime: schedule?.startTime ?? null, endTime: schedule?.endTime ?? null,
    pool: schedule?.pool.name ?? session?.pool.name ?? null,
    lanes: sessionLanes(session), swimmersCount: new Set(members.map((m) => m.swimmerId)).size,
    coaches: [{ id: id(g.coach.id), name: g.coach.name }],
    attendance: counted.length ? Math.round(present / counted.length * 100) : null,
    pbMonth: null, initials: [...new Set(members.map((m) => m.swimmer.fullName.trim()[0]).filter(Boolean))],
    footerNote: null,
  };
}
async function groupData(req) {
  const academyId = await context(req);
  const groups = await loadGroups(academyId, req.user.userId);
  const swimmerIds = [...new Set(groups.flatMap((g) => g.swimmerGroups.filter((m) => currentMember(m,day())).map((m) => m.swimmerId)))];
  const trials = await loadTrials(academyId, swimmerIds);
  const pbs = milestones(trials).filter((m) => day(m.trial.trialDate).slice(0,7) === day().slice(0,7));
  return { academyId, groups, swimmerIds, trials, pbs };
}
function withPbs(g, pbs) {
  const members = new Set(g.swimmerGroups.filter((m) => currentMember(m,day())).map((m) => m.swimmerId));
  return { ...groupView(g), pbMonth: pbs.filter((p) => members.has(p.trial.swimmerId)).length };
}
async function groups(req, res) {
  const { groups: rows, pbs } = await groupData(req);
  const category = req.query.category, q = String(req.query.q || "").trim().toLowerCase();
  if (category && !["competitive","junior","beginners","masters"].includes(category)) {
    throw new AppError(400, "BAD_REQUEST", "Invalid category");
  }
  const categories = ["competitive","junior","beginners","masters"].map((key) => ({
    key, label: key[0].toUpperCase() + key.slice(1), count: rows.filter((g) => g.category === key).length,
  }));
  const filtered = rows.filter((g) => {
    const v = withPbs(g,pbs);
    return (!category || g.category === category) && (!q || [g.name, ...v.lanes,
      ...g.swimmerGroups.filter((m) => currentMember(m,day())).map((m) => m.swimmer.fullName),
      ...g.swimmerGroups.map((m) => m.laneNumber).filter((n) => n != null)]
      .some((x) => String(x).toLowerCase().includes(q)));
  });
  const heat = rows.flatMap((g) => g.sessions.filter((s) => s.startsAt <= new Date() && s.endsAt > new Date()).map((s) => ({g,s})))[0];
  res.json({ activeHeat: heat ? { groupId: id(heat.g.id), groupName: heat.g.name, lanes: sessionLanes(heat.s) } : null,
    categories, groups: filtered.map((g) => withPbs(g,pbs)) });
}
async function group(req,res) {
  const groupId = numberId(req.params.id);
  const { groups: rows, trials, pbs } = await groupData(req);
  const g = rows.find((r) => r.id === groupId);
  if (!g) throw new AppError(404,"NOT_FOUND","Group not found");
  const session = g.sessions.find((s) => day(s.startsAt) === day());
  const attendance = new Map((session?.attendance || []).map((a) => [a.swimmerId,a.status]));
  const members = g.swimmerGroups.filter((m) => currentMember(m,day()));
  const unique = [...new Map(members.map((m) => [m.swimmerId,m])).values()];
  const swimmers = unique.map((m) => {
    const s = m.swimmer, latest = trials.filter((t) => t.swimmerId === s.id).at(-1);
    const best = latest ? trials.filter((t) => t.swimmerId === s.id && t.stroke === latest.stroke && t.distanceM === latest.distanceM)
      .map(seconds).filter((x) => x !== null) : [];
    const present = ["present","late"].includes(attendance.get(s.id));
    return { id:id(s.id), name:s.fullName, imageUrl:s.imageUrl, lane:m.laneNumber,
      isPresent:present, status:m.deckStatus ?? null, level:s.levelNumber,
      specialty:s.specialty, event:latest ? eventName(latest) : null, bestTime:best.length ? Math.min(...best) : null };
  });
  if (req.query.sort === "lane") swimmers.sort((a,b) => (a.lane ?? Infinity) - (b.lane ?? Infinity));
  res.json({ group:withPbs(g,pbs), activeHeatsCount:0, swimmers });
}
async function home(req,res) {
  const { academyId, groups: rows, swimmerIds, trials } = await groupData(req);
  const today = day(), now = new Date();
  const next = await prisma.session.findFirst({
    where:{ academyId, group:{coachId:req.user.userId}, status:"scheduled", startsAt:{gte:now} },
    include:{ group:true, lanes:laneInclude }, orderBy:{startsAt:"asc"},
  });
  const sessions = rows.flatMap((g) => g.sessions.filter((s) => day(s.startsAt) === today && s.startsAt <= now));
  const records = sessions.flatMap((s) => s.attendance).filter((a) => a.status !== "pending");
  const present = records.filter((a) => ["present","late"].includes(a.status)).length;
  const excused = records.filter((a) => a.status === "excused").length;
  const denominator = records.length - excused;
  const [coach, evaluationsCount] = await Promise.all([
    prisma.user.findUnique({where:{id:req.user.userId},select:{name:true,coachProfile:true}}),
    prisma.evaluation.count({where:{academyId,swimmerId:{in:swimmerIds},createdAt:{gte:localToUtc(today,"00:00"),lt:localToUtc(addDays(today,1),"00:00")}}}),
  ]);
  const pb = milestones(trials).sort((a,b) => b.trial.trialDate-a.trial.trialDate || b.trial.id-a.trial.id)[0];
  res.json({
    header:{name:coach.name,profileImage:coach.coachProfile?.imageUrl ?? null,hasNotification:false},
    nextSession:next ? {sessionId:id(next.id),groupId:id(next.groupId),groupName:next.group.name,startTime:timestamp(next.startsAt),lanes:sessionLanes(next)} : null,
    coachingGroups:{activeSquads:rows.filter((g) => groupView(g).isActive).length,swimmersCount:swimmerIds.length,
      squads:rows.map((g) => ({id:id(g.id),name:g.name,swimmersCount:groupView(g).swimmersCount}))},
    stats:{attendancePercent:denominator ? Math.round(present/denominator*100) : 0,presentCount:present,totalCount:records.length,excusedCount:excused,evaluationsCount},
    recentMilestone:pb ? {swimmerId:id(pb.trial.swimmerId),swimmerName:pb.trial.swimmer.fullName,imageUrl:pb.trial.swimmer.imageUrl,
      event:eventName(pb.trial),time:seconds(pb.trial),timeDiff:pb.diff,achievedAt:null} : null,
  });
}
const noteInclude = { coach:{select:{name:true,role:true,coachProfile:true}}, session:{include:{group:{select:{name:true}}}} };
const noteView = (n) => n ? ({id:id(n.id),note:n.body,recordedAt:timestamp(n.createdAt),
  sessionName:n.session?.group.name ?? null,isVerified:null,coachName:n.coach.name,coachRole:n.coach.coachProfile?.roleTitle ?? n.coach.role,coachImageUrl:n.coach.coachProfile?.imageUrl ?? null}) : null;
async function profile(req,res) {
  const academyId = await context(req), swimmerId = numberId(req.params.id);
  const s = await findSwimmer(swimmerId, academyId, req.user);
  const [membership, academy, trials, evaluations, notes, attendance, parent] = await Promise.all([
    prisma.swimmerGroup.findFirst({where:{academyId,swimmerId,leftAt:null},include:{group:true},orderBy:{joinedAt:"desc"}}),
    prisma.academy.findUnique({where:{id:academyId}}), loadTrials(academyId,[swimmerId]),
    prisma.evaluation.findMany({where:{academyId,swimmerId},include:{versions:{orderBy:{version:"desc"},take:1,include:{scores:true}}}}),
    prisma.coachNote.findFirst({where:{academyId,swimmerId},include:noteInclude,orderBy:{createdAt:"desc"}}),
    prisma.attendance.findMany({where:{academyId,swimmerId,status:{in:["present","late","absent","excused"]}}}),
    prisma.parentSwimmer.findFirst({where:{academyId,swimmerId,isActive:true},include:{parent:{select:{name:true,phone:true}}},orderBy:{isPrimary:"desc"}}),
  ]);
  const latest = trials.at(-1), same = latest ? trials.filter((t) => t.stroke===latest.stroke && t.distanceM===latest.distanceM && seconds(t)!==null) : [];
  const season = same.filter((t) => day(t.trialDate).slice(0,4)===day().slice(0,4));
  const previous = same.filter((t) => t.id !== latest?.id && t.trialDate <= latest.trialDate);
  const seasonPb = season.length ? Math.min(...season.map(seconds)) : null;
  const pbChange = previous.length && seconds(latest) !== null ? +(seconds(latest)-Math.min(...previous.map(seconds))).toFixed(3) : null;
  const months = Array.from({length:6},(_,i) => {
    const p = dateParts(new Date());
    const d = new Date(Date.UTC(+p.year,+p.month-1-(5-i),1));
    const key = d.toISOString().slice(0,7);
    const times = same.filter((t) => t.trialDate.toISOString().slice(0,7)===key).map(seconds);
    return times.length ? {label:new Intl.DateTimeFormat("en",{month:"short",timeZone:"UTC"}).format(d),time:Math.min(...times)} : null;
  }).filter(Boolean);
  const version = evaluations.flatMap((e) => e.versions).sort((a,b) => b.evaluatedOn-a.evaluatedOn || b.id-a.id)[0];
  const attended = attendance.filter((a) => ["present","late"].includes(a.status)).length;
  const total = attendance.filter((a) => a.status !== "excused").length;
  const today = day(), birth = s.dateOfBirth.toISOString().slice(0,10);
  const age = +today.slice(0,4)- +birth.slice(0,4)-(today.slice(5)<birth.slice(5)?1:0);
  res.json({
    profile:{id:id(s.id),name:s.fullName,imageUrl:s.imageUrl,groupName:membership?.group.name ?? null,lane:membership?.laneNumber ?? null,
      age,level:s.levelNumber,specialty:s.specialty,academy:academy.name,parentName:parent?.parent.name ?? null,parentPhone:parent?.parent.phone ?? null},
    stats:attendance.length || latest || s.profileDetails ? {seasonPb,pbChange,attendancePercent:total ? Math.round(attended/total*1000)/10 : null,
      attendedSets:attended,totalSets:total,strokeRate:s.profileDetails?.strokeRate ?? null,cadenceLabel:s.profileDetails?.cadenceLabel ?? null} : null,
    levelProgress:s.profileDetails?.levelProgress ?? null,
    progression:latest ? {event:eventName(latest),pbTime:same.length ? Math.min(...same.map(seconds)) : null,points:months} : null,
    strokeSkills:version?.style ? version.scores.map((v) => ({stroke:version.style[0]+version.style.slice(1).toLowerCase(),
      skill:v.skill,percent:v.score*20})) : [],
    latestNote:noteView(notes),
  });
}
async function addNote(req,res) {
  const academyId = await context(req), swimmerId = numberId(req.params.id);
  await findSwimmer(swimmerId,academyId,req.user);
  const sessionId = req.body.sessionId == null ? null : numberId(req.body.sessionId);
  if (sessionId) {
    const session = await prisma.session.findFirst({where:{id:sessionId,academyId,group:{coachId:req.user.userId,
      swimmerGroups:{some:{swimmerId}}}}});
    if (!session) throw new AppError(404,"NOT_FOUND","Session not found");
  }
  const n = await prisma.coachNote.create({data:{academyId,swimmerId,coachId:req.user.userId,sessionId,body:req.body.note},include:noteInclude});
  res.status(201).json(noteView(n));
}
async function attendanceData(academyId,coachId,date) {
  const start = localToUtc(date,"00:00"), end = localToUtc(addDays(date,1),"00:00");
  const sessions = await prisma.session.findMany({where:{academyId,group:{coachId},status:{not:"cancelled"},startsAt:{gte:start,lt:end}},
    include:{group:{include:{swimmerGroups:{include:{swimmer:true}}}},lanes:laneInclude,attendance:true},orderBy:{startsAt:"asc"}});
  const entries = sessions.map((s) => {
    const members = [...new Map(s.group.swimmerGroups.filter((m) => currentMember(m,date)).map((m) => [m.swimmerId,m])).values()];
    const records = new Map(s.attendance.map((a) => [a.swimmerId,a]));
    const swimmers = members.map((m) => {
      const a = records.get(m.swimmerId);
      return {id:id(m.swimmerId),name:m.swimmer.fullName,lane:m.laneNumber,focus:m.swimmer.specialty,imageUrl:m.swimmer.imageUrl,
        checkInTime:timestamp(a?.checkInTime),note:a?.note ?? null,status:!a || a.status==="pending" ? "pending" : a.status==="late" ? "present" : a.status};
    });
    return {header:{sessionId:id(s.id),groupId:id(s.groupId),session:s.group.name,name:s.group.name,startTime:timestamp(s.startsAt),
      endTime:timestamp(s.endsAt),lanes:sessionLanes(s),presentCount:swimmers.filter((w) => w.status==="present").length,totalCount:swimmers.length},
      swimmers, started:s.startsAt <= new Date()};
  });
  const started = entries.filter((e) => e.started);
  return {date,overallPresence:{present:started.reduce((n,e) => n+e.header.presentCount,0),
    total:started.reduce((n,e) => n+e.header.totalCount,0)},groups:entries.map(({header,swimmers}) => ({header,swimmers}))};
}
async function attendance(req,res) {
  const academyId = await context(req);
  res.json(await attendanceData(academyId,req.user.userId,req.query.date));
}
async function saveAttendance(req,res) {
  const academyId = await context(req), date = req.body.date;
  const data = await attendanceData(academyId,req.user.userId,date);
  const sessions = new Map(data.groups.map((g) => [g.header.sessionId,new Set(g.swimmers.map((w) => w.id))]));
  const writes = [];
  for (const session of req.body.sessions) {
    const allowed = sessions.get(session.sessionId);
    if (!allowed) throw new AppError(404,"NOT_FOUND","Session not found for date");
    for (const r of session.records) {
      if (!allowed.has(r.swimmerId)) throw new AppError(404,"NOT_FOUND","Swimmer not found for session");
      const sessionId = numberId(session.sessionId), swimmerId = numberId(r.swimmerId);
      const fields = {status:r.status,note:r.note ?? null,checkInTime:r.checkInTime ? new Date(r.checkInTime) : null,recordedBy:req.user.userId};
      writes.push(prisma.attendance.upsert({where:{sessionId_swimmerId:{sessionId,swimmerId}},
        create:{academyId,sessionId,swimmerId,...fields},update:fields}));
    }
  }
  await prisma.$transaction(writes);
  const updated = await attendanceData(academyId,req.user.userId,date);
  res.json({message:"Attendance saved",overallPresence:updated.overallPresence});
}
async function coachProfile(req,res) {
  const academyId = await context(req);
  const [coach,academy,groups] = await Promise.all([
    prisma.user.findUnique({where:{id:req.user.userId},select:{name:true,role:true,coachProfile:true}}),
    prisma.academy.findUnique({where:{id:academyId}}),loadGroups(academyId,req.user.userId),
  ]);
  const swimmerIds = new Set(groups.flatMap((g) => g.swimmerGroups.filter((m) => currentMember(m,day())).map((m) => m.swimmerId)));
  const p = coach.coachProfile || {};
  res.json({header:{name:coach.name,role:p.roleTitle ?? coach.role,academy:academy.name,imageUrl:p.imageUrl ?? null},
    academy:{season:p.season ?? null,name:academy.name,location:academy.address,squads:groups.filter((g) => groupView(g).isActive).length+" Active",
      athletes:swimmerIds.size+" Swimmers",facility:p.facility ?? null},experiences:p.experiences ?? [],
    certifications:{title:"Certifications & Accreditations",items:p.certifications ?? []},
    preferences:{notificationsEnabled:false,laneTimersSynced:false,language:"en",...p.preferences}});
}
async function updateGroup(req,res) {
  const academyId = await context(req), groupId = numberId(req.params.id);
  const row = await prisma.group.findFirst({where:{id:groupId,academyId,coachId:req.user.userId}});
  if (!row) throw new AppError(404,"NOT_FOUND","Group not found");
  await prisma.group.update({where:{id:groupId},data:{...req.body}});
  return group(req,res);
}
async function updateSwimmer(req,res) {
  const academyId = await context(req), swimmerId = numberId(req.params.id);
  await findSwimmer(swimmerId,academyId,req.user);
  await prisma.swimmer.update({where:{id:swimmerId},data:req.body});
  return profile(req,res);
}
async function updateCoachProfile(req,res) {
  await context(req);
  const coach = await prisma.user.findUnique({where:{id:req.user.userId},select:{coachProfile:true}});
  const old = coach.coachProfile || {}, {name,...details} = req.body;
  const merged = {...old,...details,preferences:{...old.preferences,...details.preferences}};
  await prisma.user.update({where:{id:req.user.userId},data:{...(name && {name}),coachProfile:merged}});
  return coachProfile(req,res);
}
async function updateLane(req,res) {
  const academyId = await context(req), groupId = numberId(req.params.id), swimmerId = numberId(req.params.swimmerId);
  const group = await prisma.group.findFirst({where:{id:groupId,academyId,coachId:req.user.userId}});
  const membership = group && await prisma.swimmerGroup.findFirst({where:{academyId,groupId,swimmerId,leftAt:null},orderBy:{joinedAt:"desc"}});
  if (!membership) throw new AppError(404,"NOT_FOUND","Group membership not found");
  await prisma.swimmerGroup.update({where:{id:membership.id},data:{...(req.body.lane !== undefined && {laneNumber:req.body.lane}),...(req.body.status !== undefined && {deckStatus:req.body.status})}});
  return groupViewResponse(req,res);
}
async function groupViewResponse(req,res) { return group(req,res); }
module.exports = {home,groups,group,profile,addNote,attendance,saveAttendance,coachProfile,updateGroup,updateSwimmer,
  updateCoachProfile,updateLane,numberId,context,day};