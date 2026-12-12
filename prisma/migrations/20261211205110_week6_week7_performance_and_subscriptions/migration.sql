-- CreateEnum
CREATE TYPE "OverallLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "swim_stroke" AS ENUM ('FREESTYLE', 'BACKSTROKE', 'BREASTSTROKE', 'BUTTERFLY');

-- CreateEnum
CREATE TYPE "subscription_status" AS ENUM ('ACTIVE', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('CASH', 'BANK_TRANSFER');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('RECORDED', 'VOIDED');

-- CreateTable
CREATE TABLE "evaluations" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "swimmer_id" INTEGER NOT NULL,
    "session_id" INTEGER,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluation_versions" (
    "id" SERIAL NOT NULL,
    "evaluation_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "evaluated_on" DATE NOT NULL,
    "overall_level" "OverallLevel" NOT NULL,
    "comment" VARCHAR(1000),
    "recorded_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluation_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluation_scores" (
    "version_id" INTEGER NOT NULL,
    "skill" VARCHAR(40) NOT NULL,
    "score" SMALLINT NOT NULL,

    CONSTRAINT "evaluation_scores_pkey" PRIMARY KEY ("version_id","skill")
);

-- CreateTable
CREATE TABLE "time_trials" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "swimmer_id" INTEGER NOT NULL,
    "session_id" INTEGER,
    "stroke" "swim_stroke" NOT NULL,
    "distance_m" INTEGER NOT NULL,
    "trial_date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_trials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "time_trial_versions" (
    "id" SERIAL NOT NULL,
    "time_trial_id" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "time_seconds" DECIMAL(8,3) NOT NULL,
    "change_reason" VARCHAR(500),
    "recorded_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "time_trial_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evaluation_questions" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "key" VARCHAR(50) NOT NULL,
    "label" VARCHAR(150) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evaluation_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_plans" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "duration_days" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "swimmer_subscriptions" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "swimmer_id" INTEGER NOT NULL,
    "plan_id" INTEGER NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "amount_due" DECIMAL(10,2) NOT NULL,
    "status" "subscription_status" NOT NULL DEFAULT 'ACTIVE',
    "created_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "swimmer_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "subscription_id" INTEGER NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "payment_date" DATE NOT NULL,
    "method" "payment_method" NOT NULL,
    "reference_number" VARCHAR(100),
    "status" "payment_status" NOT NULL DEFAULT 'RECORDED',
    "recorded_by" INTEGER NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voided_by" INTEGER,
    "voided_at" TIMESTAMP(3),
    "void_reason" VARCHAR(500),

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "evaluations_academy_id_swimmer_id_idx" ON "evaluations"("academy_id", "swimmer_id");

-- CreateIndex
CREATE UNIQUE INDEX "evaluation_versions_evaluation_id_version_key" ON "evaluation_versions"("evaluation_id", "version");

-- CreateIndex
CREATE INDEX "time_trials_academy_id_swimmer_id_stroke_distance_m_trial_d_idx" ON "time_trials"("academy_id", "swimmer_id", "stroke", "distance_m", "trial_date");

-- CreateIndex
CREATE UNIQUE INDEX "time_trials_session_id_swimmer_id_stroke_distance_m_key" ON "time_trials"("session_id", "swimmer_id", "stroke", "distance_m");

-- CreateIndex
CREATE UNIQUE INDEX "time_trial_versions_time_trial_id_version_key" ON "time_trial_versions"("time_trial_id", "version");

-- CreateIndex
CREATE INDEX "evaluation_questions_academy_id_is_active_idx" ON "evaluation_questions"("academy_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "evaluation_questions_academy_id_key_key" ON "evaluation_questions"("academy_id", "key");

-- CreateIndex
CREATE INDEX "subscription_plans_academy_id_is_active_idx" ON "subscription_plans"("academy_id", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "subscription_plans_academy_id_name_key" ON "subscription_plans"("academy_id", "name");

-- CreateIndex
CREATE INDEX "swimmer_subscriptions_academy_id_status_idx" ON "swimmer_subscriptions"("academy_id", "status");

-- CreateIndex
CREATE INDEX "swimmer_subscriptions_swimmer_id_start_date_idx" ON "swimmer_subscriptions"("swimmer_id", "start_date");

-- CreateIndex
CREATE INDEX "payments_academy_id_subscription_id_status_idx" ON "payments"("academy_id", "subscription_id", "status");

-- AddForeignKey
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_swimmer_id_fkey" FOREIGN KEY ("swimmer_id") REFERENCES "swimmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation_versions" ADD CONSTRAINT "evaluation_versions_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "evaluations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation_versions" ADD CONSTRAINT "evaluation_versions_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation_scores" ADD CONSTRAINT "evaluation_scores_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "evaluation_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_trials" ADD CONSTRAINT "time_trials_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_trials" ADD CONSTRAINT "time_trials_swimmer_id_fkey" FOREIGN KEY ("swimmer_id") REFERENCES "swimmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_trials" ADD CONSTRAINT "time_trials_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_trials" ADD CONSTRAINT "time_trials_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_trial_versions" ADD CONSTRAINT "time_trial_versions_time_trial_id_fkey" FOREIGN KEY ("time_trial_id") REFERENCES "time_trials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "time_trial_versions" ADD CONSTRAINT "time_trial_versions_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation_questions" ADD CONSTRAINT "evaluation_questions_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evaluation_questions" ADD CONSTRAINT "evaluation_questions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_plans" ADD CONSTRAINT "subscription_plans_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swimmer_subscriptions" ADD CONSTRAINT "swimmer_subscriptions_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swimmer_subscriptions" ADD CONSTRAINT "swimmer_subscriptions_swimmer_id_fkey" FOREIGN KEY ("swimmer_id") REFERENCES "swimmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swimmer_subscriptions" ADD CONSTRAINT "swimmer_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "subscription_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swimmer_subscriptions" ADD CONSTRAINT "swimmer_subscriptions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "swimmer_subscriptions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_voided_by_fkey" FOREIGN KEY ("voided_by") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Domain constraints: keep invalid values out even if an API validation is bypassed.
ALTER TABLE "evaluation_versions"
  ADD CONSTRAINT "evaluation_versions_version_positive_check" CHECK ("version" >= 1);

ALTER TABLE "evaluation_scores"
  ADD CONSTRAINT "evaluation_scores_score_range_check" CHECK ("score" BETWEEN 1 AND 5);

ALTER TABLE "time_trials"
  ADD CONSTRAINT "time_trials_distance_m_check" CHECK ("distance_m" IN (25, 50, 100, 200));

ALTER TABLE "time_trial_versions"
  ADD CONSTRAINT "time_trial_versions_version_positive_check" CHECK ("version" >= 1),
  ADD CONSTRAINT "time_trial_versions_time_seconds_positive_check" CHECK ("time_seconds" > 0);

ALTER TABLE "subscription_plans"
  ADD CONSTRAINT "subscription_plans_price_positive_check" CHECK ("price" > 0),
  ADD CONSTRAINT "subscription_plans_duration_days_positive_check" CHECK ("duration_days" > 0);

ALTER TABLE "swimmer_subscriptions"
  ADD CONSTRAINT "swimmer_subscriptions_amount_due_positive_check" CHECK ("amount_due" > 0),
  ADD CONSTRAINT "swimmer_subscriptions_date_order_check" CHECK ("end_date" >= "start_date");

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_amount_positive_check" CHECK ("amount" > 0),
  ADD CONSTRAINT "payments_void_audit_check" CHECK (
    ("status" = 'RECORDED' AND "voided_by" IS NULL AND "voided_at" IS NULL AND "void_reason" IS NULL)
    OR
    ("status" = 'VOIDED' AND "voided_by" IS NOT NULL AND "voided_at" IS NOT NULL AND NULLIF(BTRIM("void_reason"), '') IS NOT NULL)
  );
