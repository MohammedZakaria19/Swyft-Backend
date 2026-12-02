-- CreateEnum
CREATE TYPE "session_status" AS ENUM ('scheduled', 'completed', 'cancelled');

-- CreateTable
CREATE TABLE "swimmer_groups" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "swimmer_id" INTEGER NOT NULL,
    "group_id" INTEGER NOT NULL,
    "joined_at" DATE NOT NULL,
    "left_at" DATE,

    CONSTRAINT "swimmer_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schedules" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "group_id" INTEGER NOT NULL,
    "pool_id" INTEGER NOT NULL,
    "day_of_week" INTEGER NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "end_time" VARCHAR(5) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE,
    "status" "record_status" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "group_id" INTEGER NOT NULL,
    "pool_id" INTEGER NOT NULL,
    "schedule_id" INTEGER,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "status" "session_status" NOT NULL DEFAULT 'scheduled',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_lanes" (
    "session_id" INTEGER NOT NULL,
    "lane_id" INTEGER NOT NULL,
    "reserved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_lanes_pkey" PRIMARY KEY ("session_id","lane_id")
);

-- CreateIndex
CREATE INDEX "swimmer_groups_academy_id_idx" ON "swimmer_groups"("academy_id");

-- CreateIndex
CREATE INDEX "swimmer_groups_swimmer_id_idx" ON "swimmer_groups"("swimmer_id");

-- CreateIndex
CREATE INDEX "swimmer_groups_group_id_idx" ON "swimmer_groups"("group_id");

-- CreateIndex
CREATE INDEX "schedules_academy_id_idx" ON "schedules"("academy_id");

-- CreateIndex
CREATE INDEX "schedules_group_id_idx" ON "schedules"("group_id");

-- CreateIndex
CREATE INDEX "sessions_academy_id_starts_at_idx" ON "sessions"("academy_id", "starts_at");

-- CreateIndex
CREATE INDEX "sessions_group_id_idx" ON "sessions"("group_id");

-- AddForeignKey
ALTER TABLE "swimmer_groups" ADD CONSTRAINT "swimmer_groups_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swimmer_groups" ADD CONSTRAINT "swimmer_groups_swimmer_id_fkey" FOREIGN KEY ("swimmer_id") REFERENCES "swimmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swimmer_groups" ADD CONSTRAINT "swimmer_groups_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_pool_id_fkey" FOREIGN KEY ("pool_id") REFERENCES "pools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "Group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_pool_id_fkey" FOREIGN KEY ("pool_id") REFERENCES "pools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_lanes" ADD CONSTRAINT "session_lanes_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_lanes" ADD CONSTRAINT "session_lanes_lane_id_fkey" FOREIGN KEY ("lane_id") REFERENCES "pool_lanes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
