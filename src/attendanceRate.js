const { addDays, localDateOf } = require("./time");

const WINDOW_DAYS = 28; // آخر 4 أسابيع
const MIN_ELIGIBLE = 4; // أقل من كده = بيانات غير كافية

// أعمدة @db.Date بترجع Date، فبنحوّلها لـ "YYYY-MM-DD"
const toDay = (value) => (value ? value.toISOString().slice(0, 10) : null);

// هل السباح كان عضو في الجروب في اليوم ده؟ (يوم الدخول والخروج محسوبين)
const wasEnrolled = (memberships, groupId, day) =>
  memberships.some(
    (m) =>
      m.groupId === groupId &&
      toDay(m.joinedAt) <= day &&
      (!m.leftAt || day <= toDay(m.leftAt))
  );

/**
 * sessions:    [{ groupId, startsAt, status, attendance: { status } | null }]
 * memberships: [{ groupId, joinedAt, leftAt }]
 * asOf:        "YYYY-MM-DD" آخر يوم في الفترة
 */
const computeAttendanceRate = ({ sessions, memberships, asOf, tz }) => {
  const from = addDays(asOf, -(WINDOW_DAYS - 1));
  const counts = { present: 0, late: 0, absent: 0, excused: 0 };
  let unrecorded = 0;

  for (const s of sessions) {
    if (s.status === "cancelled") continue;

    const day = localDateOf(s.startsAt, tz);
    if (day < from || day > asOf) continue;
    if (!wasEnrolled(memberships, s.groupId, day)) continue;

    const status = s.attendance?.status;
    if (!status) {
      unrecorded += 1; // مفيش تسجيل ≠ غياب
      continue;
    }
    counts[status] += 1;
  }

  const eligible = counts.present + counts.late + counts.absent + counts.excused;
  const attended = counts.present + counts.late;
  const denominator = eligible - counts.excused;

  const result = {
    window: { from, to: asOf, days: WINDOW_DAYS },
    counts: { eligible, ...counts, attended, denominator },
    unrecordedSessions: unrecorded,
    status: "OK",
    ratePercent: null,
  };

  if (eligible < MIN_ELIGIBLE || denominator < 1) {
    return { ...result, status: "INSUFFICIENT_DATA" };
  }

  return {
    ...result,
    ratePercent: Math.round((attended / denominator) * 1000) / 10,
  };
};

module.exports = { WINDOW_DAYS, MIN_ELIGIBLE, computeAttendanceRate };