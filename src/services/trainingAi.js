const AppError = require("../utils/AppError");

async function callAi(path, body) {
  const base = process.env.AI_BASE_URL;
  if (!base) throw new AppError(503, "AI_UNAVAILABLE", "رابط خدمة الذكاء الاصطناعي غير مضبوط");
  let response;
  try {
    response = await fetch(base.replace(/\/+$/, "") + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new AppError(503, "AI_UNAVAILABLE", "خدمة الذكاء الاصطناعي غير متاحة حاليًا");
  }
  let result;
  try { result = await response.json(); } catch {
    throw new AppError(502, "AI_BAD_RESPONSE", "استجابة خدمة الذكاء الاصطناعي غير صالحة");
  }
  if (response.status === 422) {
    const details = Array.isArray(result.detail) ? result.detail.map((item) => ({
      field: Array.isArray(item.loc) ? item.loc.filter((part) => part !== "body").join(".") : "",
      message: item.msg || "Invalid input",
    })) : [];
    throw new AppError(422, "AI_VALIDATION_ERROR", "الخدمة رفضت بيانات الطلب", details);
  }
  if (!response.ok) throw new AppError(502, "AI_ERROR", "تعذر إتمام الطلب لدى خدمة الذكاء الاصطناعي");
  return result;
}

module.exports = { callAi };