const AppError = require("../utils/AppError");

const notFound = (req, res, next) => {
  next(new AppError(404, "NOT_FOUND", "المسار غير موجود"));
};

const errorHandler = (err, req, res, next) => {
  // أخطاء Prisma
  if (err.code === "P2002") {
    err = new AppError(409, "CONFLICT", "البيانات موجودة بالفعل");
  } else if (err.code === "P2003") {
    err = new AppError(422, "VALIDATION_ERROR", "مرجع غير صالح لسجل غير موجود");
  } else if (err.code === "P2025") {
    err = new AppError(404, "NOT_FOUND", "السجل غير موجود");
  }

  // JSON غلط في الـ body
  if (err.type === "entity.parse.failed") {
    err = new AppError(400, "BAD_REQUEST", "JSON غير صالح");
  }

  if (!(err instanceof AppError)) {
    console.error(err);
    err = new AppError(500, "INTERNAL_SERVER_ERROR", "حدث خطأ في الخادم");
  }

  const body = {
    success: false,
    message: err.message,
    errorCode: err.errorCode,
  };
  if (err.details) body.errors = err.details;

  res.status(err.statusCode).json(body);
};

module.exports = { notFound, errorHandler };