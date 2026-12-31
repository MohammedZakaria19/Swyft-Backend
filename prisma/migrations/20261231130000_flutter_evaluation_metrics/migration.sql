CREATE TYPE "trial_type" AS ENUM ('morning', 'drills', 'endurance');
ALTER TABLE "time_trials" ADD COLUMN "type" "trial_type";
ALTER TABLE "evaluations" ADD COLUMN "time_trial_id" INTEGER;
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_time_trial_id_fkey" FOREIGN KEY ("time_trial_id") REFERENCES "time_trials"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "evaluation_versions" ALTER COLUMN "overall_level" DROP NOT NULL;
ALTER TABLE "evaluation_scores" ALTER COLUMN "score" TYPE DECIMAL(3,1) USING "score"::DECIMAL(3,1);
