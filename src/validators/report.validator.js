const { z } = require("zod");
const { isoDate } = require("./common.validator");

// تاريخ حقيقي (بيرفض 2026-02-30 مثلاً)
const realDate = isoDate.refine(
  (v) => new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v,
  "تاريخ غير صالح"
);

// GET /reports/attendance — نافذة الـ 28 يوم المنتهية في asOf
const attendanceReport = z.object({
  asOf: realDate.optional(),
  group_id: z.coerce.number().int().positive().optional(),
});
// GET /reports/finance
const financeReport = z
  .object({ from: realDate.optional(), to: realDate.optional() })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: "from لازم يكون قبل to",
    path: ["from"],
  });

module.exports = { attendanceReport, financeReport };