-- CreateEnum
CREATE TYPE "record_status" AS ENUM ('active', 'inactive');

-- CreateTable
CREATE TABLE "branches" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "address" VARCHAR(255),
    "phone" VARCHAR(30),
    "status" "record_status" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pools" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "location" VARCHAR(255),
    "length_meters" DECIMAL(6,2) NOT NULL,
    "status" "record_status" NOT NULL DEFAULT 'active',

    CONSTRAINT "pools_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pool_lanes" (
    "id" SERIAL NOT NULL,
    "pool_id" INTEGER NOT NULL,
    "lane_number" INTEGER NOT NULL,
    "status" "record_status" NOT NULL DEFAULT 'active',

    CONSTRAINT "pool_lanes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "branches_academy_id_idx" ON "branches"("academy_id");

-- CreateIndex
CREATE UNIQUE INDEX "branches_academy_id_name_key" ON "branches"("academy_id", "name");

-- CreateIndex
CREATE INDEX "pools_academy_id_idx" ON "pools"("academy_id");

-- CreateIndex
CREATE INDEX "pools_branch_id_idx" ON "pools"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "pool_lanes_pool_id_lane_number_key" ON "pool_lanes"("pool_id", "lane_number");

-- AddForeignKey
ALTER TABLE "branches" ADD CONSTRAINT "branches_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pools" ADD CONSTRAINT "pools_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pools" ADD CONSTRAINT "pools_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pool_lanes" ADD CONSTRAINT "pool_lanes_pool_id_fkey" FOREIGN KEY ("pool_id") REFERENCES "pools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;