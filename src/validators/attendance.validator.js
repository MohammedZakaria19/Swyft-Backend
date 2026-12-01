const { z } = require("zod");

const status = z.enum(["present", "absent", "late", "excused"], {
  message: "الحالة غير صالحة (present / absent / late / excused)",
});

const note = z.string().trim().max(500, "الملاحظة أطول من 500 حرف").nullable().optional();

const recordItem = z.object({
  swimmer_id: z.number().int().positive(),
  status,
  note,
});

// PUT /sessions/:id/attendance
const saveAttendance = z
  .object({
    records: z
      .array(recordItem)
      .min(1, "لازم تبعت سباح واحد على الأقل")
      .max(200, "الحد الأقصى 200 سباح في الطلب"),
  })
  .refine(
    (v) => new Set(v.records.map((r) => r.swimmer_id)).size === v.records.length,
    { message: "في سباح متكرر في القائمة", path: ["records"] }
  );

// PATCH /sessions/:id/attendance/:swimmerId
const updateOne = z
  .object({ status: status.optional(), note })
  .refine((v) => v.status !== undefined || v.note !== undefined, {
    message: "لازم تبعت status أو note",
  });

const swimmerParams = z.object({
  id: z.coerce.number().int().positive("المعرّف غير صالح"),
  swimmerId: z.coerce.number().int().positive("معرّف السباح غير صالح"),
});

module.exports = { saveAttendance, updateOne, swimmerParams };