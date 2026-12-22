const prisma = require("../config/prisma");
const { DEFAULT_TZ, localToUtc, addDays } = require("./time");
const { WINDOW_DAYS, computeAttendanceRate } = require("./attendanceRate");

const RATE_THRESHOLD = 60; // أقل من 60% = تنبيه (R4a)
const UNRECORDED_LIMIT = 50; // 50% جلسات غير مسجلة = تنبيه جودة بيانات

const round1 = (n) => Math.round(n * 10) / 10;

// تجميع نتايج computeAttendanceRate لمجموعة سباحين
// السباح اللي بياناته مش كافية مش بيدخل في النسبة، بس بيتعد لوحده
const aggregate = (items) => {
  const counts = { present: 0, late: 0, absent: 0, excused: 0 };
  let withRate = 0;
  let insufficient = 0;
  let below = 0;
  let eligible = 0;
  let unrecorded = 0;

  for (const { rate } of items) {
    eligible += rate.counts.eligible;
    unrecorded += rate.unrecordedSessions;
    if (rate.status !== "OK") {
      insufficient += 1;
      continue;
    }
    withRate += 1;
    for (const key of Object.keys(counts)) counts[key] += rate.counts[key];
    if (rate.ratePercent < RATE_THRESHOLD) below += 1;
  }

  const attended = counts.present + counts.late;
  const denominator = attended + counts.absent;
  const held = eligible + unrecorded;
  const unrecordedPercent = held ? round1((unrecorded / held) * 100) : null;

  return {
    swimmers: items.length,
    withRate,
    insufficientData: insufficient,
    belowThreshold: below,
    counts,
    ratePercent: denominator ? round1((attended / denominator) * 100) : null,
    dataQuality: {
      unrecordedSessions: unrecorded,
      unrecordedPercent,
      notice: unrecordedPercent !== null && unrecordedPercent >= UNRECORDED_LIMIT,
    },
  };
};

/**معلومات عشان اعرف الحسبه
 * إحصائيات الحضور لآخر 28 يوم، بنفس قواعد الـ 
 * - الجلسة المؤهلة: مش ملغية، السباح كان في الجروب يومها، وليها حالة مسجلة
 * - الجلسة بدون تسجيل مش غياب، بتتعد كـ unrecorded
 * - الجلسات المستقبلية مستبعدة
 * - أقل من 4 جلسات مؤهلة = INSUFFICIENT_DATA
 */
const loadAttendanceStats = async (academyId, { asOf, groupId } = {}) => {
  const from = addDays(asOf, -(WINDOW_DAYS - 1));
  const end = new Date(
    Math.min(localToUtc(addDays(asOf, 1), "00:00").getTime(), Date.now())
  );

  const [groups, memberships, sessions] = await Promise.all([
    prisma.group.findMany({
      where: { academyId, ...(groupId && { id: groupId }) },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.swimmerGroup.findMany({
      where: { academyId, swimmer: { status: "active" }, ...(groupId && { groupId }) },
      select: {
        swimmerId: true,
        groupId: true,
        joinedAt: true,
        leftAt: true,
        swimmer: { select: { fullName: true } },
      },
    }),
    prisma.session.findMany({
      where: {
        academyId,
        ...(groupId && { groupId }),
        startsAt: { gte: localToUtc(from, "00:00"), lt: end },
      },
      select: {
        groupId: true,
        startsAt: true,
        status: true,
        attendance: { select: { swimmerId: true, status: true } },
      },
    }),
  ]);

  const sessionsByGroup = new Map();
  for (const s of sessions) {
    if (!sessionsByGroup.has(s.groupId)) sessionsByGroup.set(s.groupId, []);
    sessionsByGroup.get(s.groupId).push(s);
  }

  const rateFor = (swimmerId, own) => {
    const groupIds = [...new Set(own.map((m) => m.groupId))];
    const rows = groupIds.flatMap((id) =>
      (sessionsByGroup.get(id) ?? []).map((s) => ({
        groupId: s.groupId,
        startsAt: s.startsAt,
        status: s.status,
        attendance: s.attendance.find((a) => a.swimmerId === swimmerId) ?? null,
      }))
    );
    return computeAttendanceRate({ sessions: rows, memberships: own, asOf, tz: DEFAULT_TZ });
  };

  // لكل سباح: كل عضوياته (أو عضوية الجروب المطلوب بس لو group_id مبعوت)
  const bySwimmer = new Map();
  for (const m of memberships) {
    if (!bySwimmer.has(m.swimmerId)) {
      bySwimmer.set(m.swimmerId, { fullName: m.swimmer.fullName, memberships: [] });
    }
    bySwimmer.get(m.swimmerId).memberships.push(m);
  }

  const swimmers = [...bySwimmer.entries()].map(([swimmerId, s]) => ({
    swimmerId,
    fullName: s.fullName,
    rate: rateFor(swimmerId, s.memberships),
  }));

  const groupStats = groups.map((g) => {
    const items = [...bySwimmer.entries()]
      .map(([swimmerId, s]) => ({ swimmerId, own: s.memberships.filter((m) => m.groupId === g.id) }))
      .filter((x) => x.own.length > 0)
      .map((x) => ({ swimmerId: x.swimmerId, rate: rateFor(x.swimmerId, x.own) }));
    return { groupId: g.id, name: g.name, ...aggregate(items) };
  });

  return {
    window: { from, to: asOf, days: WINDOW_DAYS },
    threshold: RATE_THRESHOLD,
    groups,
    totals: aggregate(swimmers),
    groupStats,
    swimmers,
  };
};

module.exports = { RATE_THRESHOLD, loadAttendanceStats };