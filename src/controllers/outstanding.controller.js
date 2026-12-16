const prisma = require("../config/prisma");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { localDateOf } = require("../utils/time");
//قايمة كل اللي عليهم فلوس في الأكاديمية

const cents = (value) => Math.round(Number(value) * 100);

// المستحقات: كل اشتراك غير ملغي عليه رصيد متبقي (حتى لو انتهت مدته)
const listOutstandingBalances = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { page, limit, payment_status, swimmer_id } = req.validated.query;

  const subscriptions = await prisma.swimmerSubscription.findMany({
    where: {
      academyId,
      status: { not: "CANCELLED" },
      ...(swimmer_id && { swimmerId: swimmer_id }),
    },
    include: {
      swimmer: { select: { id: true, fullName: true } },
      plan: { select: { id: true, name: true } },
      payments: { where: { status: "RECORDED" }, select: { amount: true } },
    },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
  });

  const today = localDateOf(new Date(), "Africa/Cairo");

  const outstanding = subscriptions
    .map((s) => {
      const paid = s.payments.reduce((total, p) => total + cents(p.amount), 0);
      const remaining = cents(s.amountDue) - paid;
      // ميعاد الاستحقاق = تاريخ بداية الاشتراك
      const dueDate = localDateOf(s.startDate, "UTC");
      const paymentStatus =
        today > dueDate ? "OVERDUE" : paid > 0 ? "PARTIALLY_PAID" : "UNPAID";

      return {
        subscriptionId: s.id,
        swimmer: s.swimmer,
        plan: s.plan,
        amountDue: cents(s.amountDue) / 100,
        paidAmount: paid / 100,
        remainingBalance: remaining / 100,
        dueDate,
        paymentStatus,
      };
    })
    .filter((item) => item.remainingBalance > 0)
    .filter((item) => !payment_status || item.paymentStatus === payment_status);

  const totalRemaining =
    outstanding.reduce((total, item) => total + cents(item.remainingBalance), 0) / 100;

  success(res, {
    items: outstanding.slice((page - 1) * limit, page * limit),
    page,
    limit,
    total: outstanding.length,
    totalRemaining,
  }, "تم جلب المستحقات والمتأخرات");
};

module.exports = { listOutstandingBalances };
