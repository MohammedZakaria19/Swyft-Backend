CREATE TYPE "training_review_status" AS ENUM ('pending', 'approved', 'rejected');
ALTER TABLE "swimmers" ADD COLUMN "training_goals" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
CREATE TABLE "training_history" (
  "id" SERIAL PRIMARY KEY, "swimmer_id" INTEGER NOT NULL, "exercise_id" VARCHAR(50) NOT NULL,
  "performed_on" DATE NOT NULL, "notes" VARCHAR(1000), "recorded_by" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "training_history_swimmer_id_fkey" FOREIGN KEY ("swimmer_id") REFERENCES "swimmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "training_history_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "training_history_swimmer_id_performed_on_idx" ON "training_history"("swimmer_id", "performed_on");
CREATE TABLE "training_plans" (
  "id" SERIAL PRIMARY KEY, "swimmer_id" INTEGER NOT NULL, "created_by" INTEGER NOT NULL,
  "metadata" JSONB NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "training_plans_swimmer_id_fkey" FOREIGN KEY ("swimmer_id") REFERENCES "swimmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "training_plans_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "training_plans_swimmer_id_idx" ON "training_plans"("swimmer_id");
CREATE TABLE "training_recommendations" (
  "id" SERIAL PRIMARY KEY, "plan_id" INTEGER NOT NULL, "exercise_id" VARCHAR(50) NOT NULL,
  "exercise_name" VARCHAR(200) NOT NULL, "details" JSONB NOT NULL,
  "status" "training_review_status" NOT NULL DEFAULT 'pending',
  "reviewed_by" INTEGER, "reviewed_at" TIMESTAMP(3), "review_comment" VARCHAR(1000),
  CONSTRAINT "training_recommendations_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "training_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "training_recommendations_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "training_recommendations_plan_id_idx" ON "training_recommendations"("plan_id");