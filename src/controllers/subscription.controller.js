const prisma = require("../config/prisma");
const { Prisma } = require("@prisma/client");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { addDays, localDateOf } = require("../utils/time");
const { findSwimmer, findForFamily, isFamily } = require("./swimmer.controller");

const subscriptionInclude = {
  plan: { select: { id: true, name: true, durationDays: true } },
  swimmer: { select: { id: true, fullName: true } },
  payments: {
    where: { status: "RECORDED" },
    select: { amount: true },
  },
};

const paymentInclude = {
  recorder: { select: { id: true, name: true } },
  voider: { select: { id: true, name: true } },
};

const cents = (value) => Math.round(Number(value) * 100);
const moneyNumber = (value) => cents(value) / 100;
const today = () => localDateOf(new Date(), "Africa/Cairo");
const dateValue = (value) => new Date(`${value}T00:00:00.000Z`);

const balanceFor = (subscription) => {
  const paid = (subscription.payments ?? []).reduce((total, payment) => total + cents(payment.amount), 0);
  return {
    amountDue: moneyNumber(subscription.amountDue),
    paidAmount: paid / 100,
    remainingBalance: Math.max(0, cents(subscription.amountDue) - paid) / 100,
  };
};

const formatSubscription = (subscription) => ({
  id: subscription.id,
  academyId: subscription.academyId,
  swimmer: subscription.swimmer,
  plan: subscription.plan,
  startDate: localDateOf(subscription.startDate, "UTC"),
  endDate: localDateOf(subscription.endDate, "UTC"),
  status: subscription.status,
  ...balanceFor(subscription),
  createdAt: subscription.createdAt,
});

const formatPayment = (payment) => ({
  id: payment.id,
  subscriptionId: payment.subscriptionId,
  amount: moneyNumber(payment.amount),
  paymentDate: localDateOf(payment.paymentDate, "UTC"),
  method: payment.method,
  referenceNumber: payment.referenceNumber,
  status: payment.status,
  recordedBy: payment.recorder,
  recordedAt: payment.recordedAt,
  voidedBy: payment.voider,
  voidedAt: payment.voidedAt,
  voidReason: payment.voidReason,
});

const findSubscription = async (subscriptionId, academyId) => {
  const subscription = await prisma.swimmerSubscription.findFirst({
    where: { id: subscriptionId, academyId },
    include: subscriptionInclude,
  });
  if (!subscription) throw new AppError(404, "NOT_FOUND", "الاشتراك غير موجود");
  return subscription;
};

const assertSubscriptionReadable = async (subscription, user, academyId) => {
  if (isFamily(user)) {
    await findForFamily(subscription.swimmerId, user, academyId);
  } else {
    await findSwimmer(subscription.swimmerId, academyId, user);
  }
};

const listPlans = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const plans = await prisma.subscriptionPlan.findMany({
    where: { academyId, isActive: true },
    select: { id: true, name: true, price: true, durationDays: true, isActive: true },
    orderBy: { name: "asc" },
  });
  success(res, plans.map((plan) => ({ ...plan, price: moneyNumber(plan.price) })), "تم جلب باقات الاشتراك");
};

const createPlan = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  try {
    const plan = await prisma.subscriptionPlan.create({
      data: {
        academyId,
        name: req.body.name,
        price: String(req.body.price),
        durationDays: req.body.duration_days,
        createdBy: req.user.userId,
      },
      select: { id: true, name: true, price: true, durationDays: true, isActive: true, createdAt: true },
    });
    success(res, { ...plan, price: moneyNumber(plan.price) }, "تم إنشاء باقة الاشتراك", 201);
  } catch (error) {
    if (error.code === "P2002") throw new AppError(409, "CONFLICT", "اسم الباقة مستخدم في الأكاديمية");
    throw error;
  }
};

const updatePlan = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const planId = req.validated.params.planId;
  const existing = await prisma.subscriptionPlan.findFirst({ where: { id: planId, academyId } });
  if (!existing) throw new AppError(404, "NOT_FOUND", "باقة الاشتراك غير موجودة");
  try {
    const plan = await prisma.subscriptionPlan.update({
      where: { id: existing.id },
      data: {
        ...(req.body.name !== undefined && { name: req.body.name }),
        ...(req.body.price !== undefined && { price: String(req.body.price) }),
        ...(req.body.duration_days !== undefined && { durationDays: req.body.duration_days }),
        ...(req.body.is_active !== undefined && { isActive: req.body.is_active }),
      },
      select: { id: true, name: true, price: true, durationDays: true, isActive: true, updatedAt: true },
    });
    success(res, { ...plan, price: moneyNumber(plan.price) }, "تم تعديل باقة الاشتراك");
  } catch (error) {
    if (error.code === "P2002") throw new AppError(409, "CONFLICT", "اسم الباقة مستخدم في الأكاديمية");
    throw error;
  }
};

const createSubscription = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await findSwimmer(req.validated.params.id, academyId, req.user);
  const plan = await prisma.subscriptionPlan.findFirst({
    where: { id: req.body.plan_id, academyId, isActive: true },
  });
  if (!plan) throw new AppError(404, "NOT_FOUND", "باقة الاشتراك غير موجودة أو غير نشطة");

  const endDate = addDays(req.body.start_date, plan.durationDays - 1);
  const subscription = await prisma.swimmerSubscription.create({
    data: {
      academyId,
      swimmerId: swimmer.id,
      planId: plan.id,
      startDate: dateValue(req.body.start_date),
      endDate: dateValue(endDate),
      amountDue: String(req.body.amount_due),
      status: "ACTIVE",
      createdBy: req.user.userId,
    },
    include: subscriptionInclude,
  });
  success(res, formatSubscription(subscription), "تم إنشاء اشتراك السباح", 201);
};

const listSubscriptions = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const { page, limit, status } = req.validated.query;
  const where = { academyId, status: status ?? "ACTIVE" };
  const [items, total] = await Promise.all([
    prisma.swimmerSubscription.findMany({
      where,
      include: subscriptionInclude,
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.swimmerSubscription.count({ where }),
  ]);
  success(res, { items: items.map(formatSubscription), page, limit, total }, "تم جلب الاشتراكات والرصيد المتبقي");
};

const getSubscription = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const subscription = await findSubscription(req.validated.params.subscriptionId, academyId);
  await assertSubscriptionReadable(subscription, req.user, academyId);
  success(res, formatSubscription(subscription), "تم جلب تفاصيل الاشتراك");
};

const updateSubscriptionStatus = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const subscription = await findSubscription(req.validated.params.subscriptionId, academyId);
  const updated = await prisma.swimmerSubscription.update({
    where: { id: subscription.id },
    data: { status: req.body.status },
    include: subscriptionInclude,
  });
  success(res, formatSubscription(updated), "تم تحديث حالة الاشتراك");
};

const recordPayment = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const subscriptionId = req.validated.params.subscriptionId;
  const subscription = await findSubscription(subscriptionId, academyId);
  const requestedCents = cents(req.body.amount);

  try {
    const payment = await prisma.$transaction(async (tx) => {
      const current = await tx.swimmerSubscription.findFirst({
        where: { id: subscription.id, academyId },
        include: { payments: { where: { status: "RECORDED" }, select: { amount: true } } },
      });
      if (!current) throw new AppError(404, "NOT_FOUND", "الاشتراك غير موجود");
      const paidCents = current.payments.reduce((total, item) => total + cents(item.amount), 0);
      const remainingCents = cents(current.amountDue) - paidCents;
      if (requestedCents > remainingCents) {
        throw new AppError(422, "VALIDATION_ERROR", "قيمة الدفعة أكبر من الرصيد المتبقي", [
          { field: "body.amount", message: `المبلغ الأقصى للدفعة هو ${(remainingCents / 100).toFixed(2)}` },
        ]);
      }
      return tx.payment.create({
        data: {
          academyId,
          subscriptionId: subscription.id,
          amount: String(req.body.amount),
          paymentDate: dateValue(req.body.payment_date),
          method: req.body.method,
          referenceNumber: req.body.reference_number ?? null,
          recordedBy: req.user.userId,
        },
        include: paymentInclude,
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    success(res, formatPayment(payment), "تم تسجيل الدفعة", 201);
  } catch (error) {
    if (error.code === "P2034") throw new AppError(409, "CONFLICT", "حصل تعارض أثناء التسجيل؛ أعد المحاولة");
    throw error;
  }
};

const listPayments = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const subscription = await findSubscription(req.validated.params.subscriptionId, academyId);
  await assertSubscriptionReadable(subscription, req.user, academyId);
  const payments = await prisma.payment.findMany({
    where: { academyId, subscriptionId: subscription.id },
    include: paymentInclude,
    orderBy: [{ paymentDate: "desc" }, { id: "desc" }],
  });
  success(res, {
    subscriptionId: subscription.id,
    amountDue: balanceFor(subscription).amountDue,
    remainingBalance: balanceFor(subscription).remainingBalance,
    items: payments.map(formatPayment),
  }, "تم جلب سجل المدفوعات");
};

const voidPayment = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const paymentId = req.validated.params.paymentId;
  const payment = await prisma.payment.findFirst({ where: { id: paymentId, academyId } });
  if (!payment) throw new AppError(404, "NOT_FOUND", "الدفعة غير موجودة");
  if (payment.status === "VOIDED") throw new AppError(409, "CONFLICT", "الدفعة ملغاة بالفعل");

  const result = await prisma.payment.updateMany({
    where: { id: payment.id, academyId, status: "RECORDED" },
    data: {
      status: "VOIDED",
      voidReason: req.body.reason,
      voidedBy: req.user.userId,
      voidedAt: new Date(),
    },
  });
  if (result.count !== 1) throw new AppError(409, "CONFLICT", "تم تعديل حالة الدفعة؛ أعد تحميلها");

  const [updated, subscription] = await Promise.all([
    prisma.payment.findUnique({ where: { id: payment.id }, include: paymentInclude }),
    findSubscription(payment.subscriptionId, academyId),
  ]);
  success(res, {
    payment: formatPayment(updated),
    remainingBalance: balanceFor(subscription).remainingBalance,
  }, "تم إلغاء الدفعة مع الاحتفاظ بسجلها");
};
const getSwimmerFinancialSummary = async (req, res) => {//الملخص المالي لسباح واحد
  const academyId = await resolveAcademyId(req);
  const swimmerId = req.validated.params.id;
  let swimmer;
  if (isFamily(req.user)) {
    swimmer = await findForFamily(swimmerId, req.user, academyId);
  } else {swimmer = await findSwimmer(swimmerId, academyId, req.user);}
  const subscriptions = await prisma.swimmerSubscription.findMany({
    where: {
      academyId,
      swimmerId: swimmer.id,},
    include: subscriptionInclude,
    orderBy: { startDate: "desc" }, });
  const items = subscriptions.map((subscription) => {
    const balance = balanceFor(subscription);
        // الاشتراك الملغي ملوش رصيد متبقي
    if (subscription.status === "CANCELLED") {
      return { ...formatSubscription(subscription), remainingBalance: 0, paymentStatus: null };}
    const paymentStatus =
      balance.remainingBalance === 0
        ? "PAID"
        : balance.paidAmount > 0
          ? "PARTIALLY_PAID"
          : "UNPAID";
    return {
      ...formatSubscription(subscription),
      paymentStatus,};});
  const totals = items.reduce(
    (result, item) => ({
      amountDue: result.amountDue + cents(item.amountDue),
      paidAmount: result.paidAmount + cents(item.paidAmount),
      remainingBalance:
        result.remainingBalance + cents(item.remainingBalance),}), {
      amountDue: 0,
      paidAmount: 0,
      remainingBalance: 0,});
  success(
    res,{
      swimmer: {
        id: swimmer.id,
        fullName: swimmer.fullName, },
      totals: {
        amountDue: totals.amountDue / 100,
        paidAmount: totals.paidAmount / 100,
        remainingBalance: totals.remainingBalance / 100,},
      subscriptions: items,},
    "تم جلب الملخص المالي للسباح");};
module.exports = {
  listPlans,
  createPlan,
  updatePlan,
  createSubscription,
  listSubscriptions,
  getSubscription,
  updateSubscriptionStatus,
  recordPayment,
  listPayments,
  voidPayment,
   getSwimmerFinancialSummary,//ملخص الفلوس لسباح واحد
};
