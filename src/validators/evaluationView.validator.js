const { pagination } = require("./common.validator");

// GET /swimmers/:id/evaluations?page=&limit=
const listQuery = pagination;

module.exports = { listQuery };