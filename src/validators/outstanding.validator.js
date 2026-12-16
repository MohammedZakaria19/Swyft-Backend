const { z } = require("zod");
const { pagination } = require("./common.validator");

const listOutstanding = pagination.extend({
  payment_status: z.enum(["UNPAID", "PARTIALLY_PAID", "OVERDUE"]).optional(),
  swimmer_id: z.coerce.number().int().positive().optional(),
});

module.exports = { listOutstanding };
