const { z } = require("zod");

const status = z.enum(["active", "inactive"]);
const name = z.string().trim().min(2).max(150);
const branchCreate = z.object({
  name,
  address: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  status: status.optional(),
});

const hasFields = (value) => Object.keys(value).length > 0;
const branchUpdate = branchCreate.partial().refine(hasFields, "أرسل حقلًا واحدًا على الأقل");
const lengthMeters = z.number().finite().positive().max(9999.99).refine(
  (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-7,
  "الطول يقبل منزلتين عشريتين بحد أقصى"
);
const poolCreate = z.object({
  branch_id: z.number().int().positive(),
  name,
  location: z.string().trim().max(255).nullable().optional(),
  length_meters: lengthMeters,
  status: status.optional(),
});
const poolUpdate = poolCreate.partial().refine(hasFields, "أرسل حقلًا واحدًا على الأقل");
const branchQuery = z.object({ status: status.optional() });
const poolQuery = branchQuery.extend({ branch_id: z.coerce.number().int().positive().optional() });

module.exports = { branchCreate, branchUpdate, poolCreate, poolUpdate, branchQuery, poolQuery };
