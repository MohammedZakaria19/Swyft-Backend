const { z } = require("zod");

// :id في الرابط
const idParam = z.object({
  id: z.coerce.number().int().positive("المعرّف غير صالح"),
});

// ?page=1&limit=20 (الحد الأقصى 100)
const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

// تاريخ بصيغة YYYY-MM-DD
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ لازم يكون بصيغة YYYY-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(v)), "تاريخ غير صالح");

module.exports = { idParam, pagination, isoDate };