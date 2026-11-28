const AppError = require("../utils/AppError");

// الاستخدام: validate({ body: schema, query: schema, params: schema })
const validate = (schemas) => (req, res, next) => {
  const errors = [];

  for (const part of ["body", "query", "params"]) {
    if (!schemas[part]) continue;

    const result = schemas[part].safeParse(req[part]);

    if (!result.success) {
      for (const issue of result.error.issues) {
        errors.push({
          field: [part, ...issue.path].join("."),
          message: issue.message,
        });
      }
    } else if (part === "body") {
      req.body = result.data;
    } else {
      // في Express 5 الـ query و params للقراءة فقط، فبنخزّن النتيجة هنا
      req.validated = { ...req.validated, [part]: result.data };
    }
  }

  if (errors.length > 0) {
    return next(
      new AppError(422, "VALIDATION_ERROR", "بيانات غير صالحة", errors)
    );
  }

  next();
};

module.exports = validate;