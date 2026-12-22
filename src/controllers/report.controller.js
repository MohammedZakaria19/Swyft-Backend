const prisma = require("../config/prisma");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { DEFAULT_TZ, localToUtc, localDateOf, addDays } = require("../utils/time");
const { loadAttendanceStats } = require("../utils/attendanceStats");
const AppError = require("../utils/AppError");
const round1 = (n) => Math.round(n * 10) / 10;
const cents = (value) => Math.round(Number(value) * 100);
const dbDate = (day) => new Date(`${day}T00:00:00.000Z`); // لأعمدة @db.Date

// المستحقات: نفس منطق /outstanding-balances (غير الملغي وعليه رصيد، والمتأخر = بعد تاريخ البداية)
const outstandingTotals = async (academyId) => {
  const subs = await prisma.swimmerSubscription.findMany({
    where: { academyId, status: { not: "CANCELLED" } },
    select: {
      amountDue: true,
      startDate: true,
      payments: { where: { status: "RECORDED" }, select: { amount: true } },
    },
  });

  const now = localDateOf(new Date(), DEFAULT_TZ);
  const byStatus = {
    UNPAID: { count: 0, amount: 0 },
    PARTIALLY_PAID: { count: 0, amount: 0 },
    OVERDUE: { count: 0, amount: 0 },
  };
  let total = 0;
  let count = 0;

  for (const s of subs) {
    const paid = s.payments.reduce((t, p) => t + cents(p.amount), 0);
    const remaining = cents(s.amountDue) - paid;
    if (remaining <= 0) continue; // مدفوع بالكامل

    const status =
      now > localDateOf(s.startDate, "UTC") ? "OVERDUE" : paid > 0 ? "PARTIALLY_PAID" : "UNPAID";
    byStatus[status].count += 1;
    byStatus[status].amount += remaining;
    total += remaining;
    count += 1;
  }

  for (const item of Object.values(byStatus)) item.amount /= 100;
  return { count, totalRemaining: total / 100, byStatus };
};

// المحصّل: الدفعات المسجلة (غير الملغاة) في فترة
const collectedIn = async (academyId, { from, to }) => {
  const result = await prisma.payment.aggregate({
    where: { academyId, status: "RECORDED", paymentDate: { gte: dbDate(from), lte: dbDate(to) } },
    _sum: { amount: true },
  });
  return cents(result._sum.amount ?? 0) / 100;
};

// GET /dashboard/overview
const overview = async (req, res) => {
  const academyId = await resolveAcademyId(req);

  // "النهارده" بتوقيت القاهرة: من بداية اليوم لبداية بكره
  const today = localDateOf(new Date(), DEFAULT_TZ);
  const startOfToday = localToUtc(today, "00:00");
  const startOfTomorrow = localToUtc(addDays(today, 1), "00:00");

  const [activeSwimmers, activeCoaches, groups, sessionsToday, stats, outstanding, collectedThisMonth] =
    await Promise.all([
      prisma.swimmer.count({ where: { academyId, status: "active" } }),
      prisma.coachMembership.count({ where: { academyId, status: "ACTIVE" } }),
      prisma.group.count({ where: { academyId } }),
      prisma.session.count({
        where: {
          academyId,
          status: { not: "cancelled" },
          startsAt: { gte: startOfToday, lt: startOfTomorrow },
        },
      }),
      loadAttendanceStats(academyId, { asOf: today }),
      outstandingTotals(academyId),
      collectedIn(academyId, { from: `${today.slice(0, 7)}-01`, to: today }),
    ]);

  const { window, threshold, totals } = stats;

  success(
    res,
    {
      asOf: today,
      counts: { activeSwimmers, activeCoaches, groups, sessionsToday },
      attendance: {
        window,
        threshold,
        ratePercent: totals.ratePercent,
        withRate: totals.withRate,
        insufficientData: totals.insufficientData,
        belowThreshold: totals.belowThreshold,
        dataQuality: totals.dataQuality,
      },
      finance: { collectedThisMonth, outstanding },
    },
    "تم جلب لوحة التحكم"
  );
};
// GET /reports/attendance
const attendance = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { asOf = localDateOf(new Date(), DEFAULT_TZ), group_id } = req.validated.query;

  const stats = await loadAttendanceStats(academyId, { asOf, groupId: group_id });
  if (group_id && !stats.groups.length) {
    throw new AppError(404, "NOT_FOUND", "الجروب غير موجود");
  }
  success(
    res,
    {
      window: stats.window,
      threshold: stats.threshold,
      totals: stats.totals,
      groups: stats.groupStats,
      // السباحين تحت الحد (R4a) من الأقل نسبة
      belowThreshold: stats.swimmers
        .filter((s) => s.rate.status === "OK" && s.rate.ratePercent < stats.threshold)
        .map((s) => ({
          swimmerId: s.swimmerId,
          fullName: s.fullName,
          ratePercent: s.rate.ratePercent,
          counts: s.rate.counts,
        }))
        .sort((a, b) => a.ratePercent - b.ratePercent),
    },
    "تم إنشاء تقرير الحضور"
  );
};
// GET /reports/groups/:id/performance
const groupPerformance = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const group = await prisma.group.findFirst({
    where: { id: req.validated.params.id, academyId },
    select: { id: true, name: true },
  });
  if (!group) throw new AppError(404, "NOT_FOUND", "الجروب غير موجود");

  const asOf = localDateOf(new Date(), DEFAULT_TZ);

  // السباحين الحاليين في الجروب + حضورهم
  const [members, stats] = await Promise.all([
    prisma.swimmerGroup.findMany({
      where: {
        academyId,
        groupId: group.id,
        swimmer: { status: "active" },
        joinedAt: { lte: dbDate(asOf) },
        OR: [{ leftAt: null }, { leftAt: { gte: dbDate(asOf) } }],
      },
      include: { swimmer: { select: { id: true, fullName: true } } },
    }),
    loadAttendanceStats(academyId, { asOf, groupId: group.id }),
  ]);
  const ids = members.map((m) => m.swimmerId);
  const rates = new Map(stats.swimmers.map((s) => [s.swimmerId, s.rate]));

  const versions = await prisma.evaluationVersion.findMany({
    where: { evaluation: { academyId, swimmerId: { in: ids } } },
    include: { scores: true, evaluation: { select: { swimmerId: true } } },
  });

  // الـ MVP: كل تقييم بيتعد مرة واحدة بنسخته الحالية بس (أعلى version)
  const current = new Map();
  for (const v of versions) {
    const prev = current.get(v.evaluationId);
    if (!prev || v.version > prev.version) current.set(v.evaluationId, v);
  }

  // وبعدين أحدث تقييم لكل سباح
  const latest = new Map();
  const newestFirst = [...current.values()].sort(
    (a, b) => b.evaluatedOn - a.evaluatedOn || b.evaluationId - a.evaluationId
  );
  for (const v of newestFirst) {
    if (!latest.has(v.evaluation.swimmerId)) latest.set(v.evaluation.swimmerId, v);
  }

  // توزيع المستويات ومتوسط كل مهارة
  const levels = { BEGINNER: 0, INTERMEDIATE: 0, ADVANCED: 0 };
  const sums = {};
  for (const v of latest.values()) {
    levels[v.overallLevel] += 1;
    for (const { skill, score } of v.scores) {
      sums[skill] ??= { total: 0, count: 0 };
      sums[skill].total += score;
      sums[skill].count += 1;
    }
  }

  success(
    res,
    {
      group,
      asOf,
      attendanceWindow: stats.window,
      swimmerCount: members.length,
      evaluatedCount: latest.size,
      notEvaluatedCount: members.length - latest.size,
      levels,
      skillAverages: Object.fromEntries(
        Object.entries(sums).map(([skill, s]) => [
          skill,
          { average: round1(s.total / s.count), swimmers: s.count },
        ])
      ),
      attendance: stats.groupStats[0] ?? null,
      swimmers: members.map((m) => {
        const v = latest.get(m.swimmerId);
        const rate = rates.get(m.swimmerId);
        return {
          swimmerId: m.swimmerId,
          fullName: m.swimmer.fullName,
          attendanceStatus: rate?.status ?? "INSUFFICIENT_DATA",
          attendanceRate: rate?.ratePercent ?? null,
          latestEvaluation: v
            ? {
                evaluatedOn: localDateOf(v.evaluatedOn, "UTC"),
                overallLevel: v.overallLevel,
                averageScore: v.scores.length
                  ? round1(v.scores.reduce((t, s) => t + s.score, 0) / v.scores.length)
                  : null,
              }
            : null,
        };
      }),
    },
    "تم إنشاء تقرير أداء المجموعة"
  );
};
// GET /reports/finance
const finance = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const to = req.validated.query.to ?? localDateOf(new Date(), DEFAULT_TZ);
  const from = req.validated.query.from ?? addDays(to, -27); // الافتراضي: آخر 28 يوم
  if (from > to) throw new AppError(422, "VALIDATION_ERROR", "from لازم يكون قبل to");

  const range = { gte: dbDate(from), lte: dbDate(to) };

  const [byMethodRows, voidedPayments, outstanding] = await Promise.all([
    prisma.payment.groupBy({
      by: ["method"],
      where: { academyId, status: "RECORDED", paymentDate: range },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.count({ where: { academyId, status: "VOIDED", paymentDate: range } }),
    outstandingTotals(academyId),
  ]);

  const byMethod = { CASH: 0, BANK_TRANSFER: 0 };
  let total = 0;
  let count = 0;
  for (const row of byMethodRows) {
    byMethod[row.method] = cents(row._sum.amount) / 100;
    total += cents(row._sum.amount);
    count += row._count._all;
  }

  success(
    res,
    {
      period: { from, to },
      collected: { total: total / 100, count, byMethod },
      voidedPayments, // الدفعات الملغاة ما بتتحسبش ضمن المحصّل
      outstanding, // الوضع الحالي، مش مرتبط بالفترة
    },
    "تم إنشاء التقرير المالي"
  );
};
module.exports = { overview, attendance, groupPerformance, finance };