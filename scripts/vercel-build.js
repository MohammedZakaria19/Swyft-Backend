const { execFileSync } = require("node:child_process");

// Vercel previews must never migrate the production database.
if (process.env.VERCEL_ENV === "production") {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL is required for the production deployment.");
    process.exit(1);
  }
  execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit" });
}