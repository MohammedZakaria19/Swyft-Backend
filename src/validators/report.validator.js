const { z } = require("zod");
const { isoDate } = require("./common.validator");

const realDate = isoDate.refine((v) => {
  const date = new Date(v + "T00:00:00Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v;
}, "تاريخ غير صالح");

const attendanceReport = z.object({
  asOf: realDate.optional(),
  group_id: z.coerce.number().int().positive().optional(),
});
const financeReport = z.object({ from: realDate.optional(), to: realDate.optional() })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { message: "from لازم يكون قبل to", path: ["from"] });

module.exports = { attendanceReport, financeReport };
