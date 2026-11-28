const { z } = require("zod");
const { isoDate } = require("./common.validator");

const createSwimmer = z.object({
  full_name: z.string().trim().min(2, "الاسم قصير").max(150),
  date_of_birth: isoDate,
  medical_notes: z.string().max(2000).optional(),
});

const updateSwimmer = z
  .object({
    full_name: z.string().trim().min(2).max(150).optional(),
    date_of_birth: isoDate.optional(),
    medical_notes: z.string().max(2000).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "لازم تبعتي حقل واحد على الأقل");

const updateStatus = z.object({
  status: z.enum(["active", "inactive"], { message: "الحالة غير صالحة" }),
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(["active", "inactive"]).optional(),
});

module.exports = { createSwimmer, updateSwimmer, updateStatus, listQuery };