const DEFAULT_TZ = "Africa/Cairo";

// الفرق بالميلي ثانية بين التوقيت المحلي وUTC عند لحظة معينة
const tzOffsetMs = (date, tz) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);

  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - date.getTime();
};

// "2026-12-01" + "18:00" (بتوقيت القاهرة) → Date بـ UTC
const localToUtc = (dateStr, timeStr, tz = DEFAULT_TZ) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = timeStr.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);

  const off1 = tzOffsetMs(new Date(guess), tz);
  let utc = guess - off1;

  // تصحيح لو الفرق اتغير (التوقيت الصيفي)
  const off2 = tzOffsetMs(new Date(utc), tz);
  if (off2 !== off1) utc = guess - off2;

  return new Date(utc);
};

// يوم الأسبوع (0=الأحد ... 6=السبت) لتاريخ YYYY-MM-DD
const dayOfWeekOf = (dateStr) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

// "2026-12-01" + n يوم → "2026-12-02"
const addDays = (dateStr, n) => {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
};
// لحظة (Date بـ UTC) → تاريخها المحلي "YYYY-MM-DD" بتوقيت tz
const localDateOf = (date, tz = DEFAULT_TZ) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

module.exports = { DEFAULT_TZ, localToUtc, dayOfWeekOf, addDays, localDateOf };