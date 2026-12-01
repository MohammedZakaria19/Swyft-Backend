const { z } = require("zod");
const { isoDate } = require("./common.validator");

const enroll = z.object({
  swimmer_id: z.number().int().positive(),
  start_date: isoDate,
});

const endEnrollment = z.object({ left_at: isoDate });

const params = z.object({
  id: z.coerce.number().int().positive(),
  enrollmentId: z.coerce.number().int().positive(),
});

module.exports = { enroll, endEnrollment, params };