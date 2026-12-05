const { z } = require("zod");
const { pagination, isoDate } = require("./common.validator");

const body = z
  .string({ message: "نص الملاحظة مطلوب" })
  .trim()
  .min(1, "نص الملاحظة مطلوب")
  .max(2000, "الملاحظة أطول من 2000 حرف");

// POST /swimmers/:id/notes
const createNote = z.object({
  body,
  session_id: z.number().int().positive().nullable().optional(),
});

// PATCH /notes/:noteId
const updateNote = z.object({ body });

// /notes/:noteId
const noteParam = z.object({
  noteId: z.coerce.number().int().positive("المعرّف غير صالح"),
});

// GET /swimmers/:id/notes?page=&limit=&from=&to=
const listQuery = pagination.extend({
  from: isoDate.optional(),
  to: isoDate.optional(),
});

module.exports = { createNote, updateNote, noteParam, listQuery };
