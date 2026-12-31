ALTER TABLE "User" ADD COLUMN "phone" VARCHAR(30), ADD COLUMN "coach_profile" JSONB;
ALTER TABLE "swimmers" ADD COLUMN "profile_details" JSONB;
