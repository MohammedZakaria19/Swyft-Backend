const { z } = require("zod");
const { pagination, isoDate } = require("./common.validator");

const money = z.number().finite().positive().max(10000000).refine(
  (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-7,
  "المبلغ يجب أن يكون بحد أقصى منزلتين عشريتين"
);
const planIdParam = z.object({ planId: z.coerce.number().int().positive() });
const subscriptionParam = z.object({ subscriptionId: z.coerce.number().int().positive() });
const paymentParam = z.object({ paymentId: z.coerce.number().int().positive() });

const createPlan = z.object({
  name: z.string().trim().min(2).max(120),
  price: money,
  duration_days: z.number().int().min(1).max(3650),
});

const updatePlan = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  price: money.optional(),
  duration_days: z.number().int().min(1).max(3650).optional(),
  is_active: z.boolean().optional(),
}).refine((value) => Object.keys(value).length > 0, "أرسل حقلًا واحدًا على الأقل للتعديل");

const startDate = isoDate.refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}, "تاريخ بداية الاشتراك غير صالح");

const createSubscription = z.object({
  plan_id: z.number().int().positive(),
  start_date: startDate,
  amount_due: money,
});

const subscriptionStatus = z.enum(["ACTIVE", "EXPIRED", "CANCELLED"]);
const listSubscriptions = pagination.extend({ status: subscriptionStatus.optional() });
const updateSubscriptionStatus = z.object({ status: subscriptionStatus });

const paymentDate = isoDate.refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value && value <= today;
}, "تاريخ الدفع غير صالح أو في المستقبل");

const recordPayment = z.object({
  amount: money,
  payment_date: paymentDate,
  method: z.enum(["CASH", "BANK_TRANSFER"]),
  reference_number: z.string().trim().max(100).nullable().optional(),
});

const voidPayment = z.object({
  reason: z.string().trim().min(1, "سبب إلغاء الدفعة مطلوب").max(500),
});

module.exports = {
  planIdParam,
  subscriptionParam,
  paymentParam,
  createPlan,
  updatePlan,
  createSubscription,
  subscriptionStatus,
  listSubscriptions,
  updateSubscriptionStatus,
  recordPayment,
  voidPayment,
};
