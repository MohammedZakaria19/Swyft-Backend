CREATE TYPE "GroupCategory" AS ENUM ('competitive', 'junior', 'beginners', 'masters');
ALTER TABLE "Group" ADD COLUMN "category" "GroupCategory", ADD COLUMN "division" VARCHAR(100), ADD COLUMN "level_label" VARCHAR(100);
ALTER TABLE "swimmers" ADD COLUMN "level_number" INTEGER, ADD COLUMN "specialty" VARCHAR(100), ADD COLUMN "image_url" VARCHAR(1000);
ALTER TABLE "swimmer_groups" ADD COLUMN "lane_number" INTEGER;
ALTER TYPE "attendance_status" ADD VALUE 'pending';
ALTER TABLE "attendance_records" ADD COLUMN "check_in_time" TIMESTAMP(3);