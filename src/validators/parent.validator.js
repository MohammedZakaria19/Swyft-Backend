const { z } = require("zod");

// POST /swimmers/:id/parents
const linkParent = z.object({
  parent_id: z.number().int().positive("معرّف ولي الأمر غير صالح"),
  relationship: z.string().trim().min(2, "صلة القرابة قصيرة").max(50),
  is_primary: z.boolean().optional().default(false),
});

// :id و :linkId في الرابط
const linkParams = z.object({
  id: z.coerce.number().int().positive("المعرّف غير صالح"),
  linkId: z.coerce.number().int().positive("معرّف الربط غير صالح"),
});

// GET /parents
const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
const createParent = z.object({
  name: z.string().trim().min(2, "الاسم قصير").max(150),
  email: z.string().trim().toLowerCase().email("إيميل غير صالح"),
  password: z.string().min(8, "الباسورد لازم 8 حروف على الأقل"),
});
module.exports = { linkParent, linkParams, listQuery, createParent };