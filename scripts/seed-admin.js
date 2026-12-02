// الاستخدام (PowerShell):
//   $env:ADMIN_EMAIL="admin@test.com"; $env:ADMIN_PASSWORD="StrongPass123"; node scripts/seed-admin.js
// بينشئ حساب admin، ولو الحساب موجود وهو admin بيعيد ضبط الباسورد.
require("dotenv").config();
const bcrypt = require("bcrypt");
const prisma = require("../src/config/prisma");

const main = async () => {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || "Admin";

  if (!email || !password) {
    throw new Error("لازم تحدد ADMIN_EMAIL و ADMIN_PASSWORD كمتغيرات بيئة");
  }
  if (password.length < 8 || password.length > 72) {
    throw new Error("الباسورد لازم يكون من 8 إلى 72 حرف");
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== "admin") {
    throw new Error(`البريد ${email} مستخدم بالفعل لحساب غير admin (${existing.role})`);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.upsert({
    where: { email },
    update: { passwordHash, name },
    create: { name, email, passwordHash, role: "admin" },
    select: { id: true, name: true, email: true, role: true },
  });

  console.log(existing ? "تم تحديث حساب الأدمن:" : "تم إنشاء حساب الأدمن:", user);
};

main()
  .catch((err) => {
    console.error("فشل:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());