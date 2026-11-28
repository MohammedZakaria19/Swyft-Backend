-- CreateTable
CREATE TABLE "swimmers" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "user_id" INTEGER,
    "full_name" VARCHAR(150) NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "medical_notes" TEXT,
    "status" "record_status" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "swimmers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_swimmers" (
    "id" SERIAL NOT NULL,
    "academy_id" INTEGER NOT NULL,
    "parent_id" INTEGER NOT NULL,
    "swimmer_id" INTEGER NOT NULL,
    "relationship" VARCHAR(50) NOT NULL,
    "is_primary" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "parent_swimmers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "swimmers_user_id_key" ON "swimmers"("user_id");

-- CreateIndex
CREATE INDEX "swimmers_academy_id_idx" ON "swimmers"("academy_id");

-- CreateIndex
CREATE INDEX "parent_swimmers_academy_id_idx" ON "parent_swimmers"("academy_id");

-- CreateIndex
CREATE INDEX "parent_swimmers_swimmer_id_idx" ON "parent_swimmers"("swimmer_id");

-- CreateIndex
CREATE UNIQUE INDEX "parent_swimmers_parent_id_swimmer_id_key" ON "parent_swimmers"("parent_id", "swimmer_id");

-- AddForeignKey
ALTER TABLE "swimmers" ADD CONSTRAINT "swimmers_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "swimmers" ADD CONSTRAINT "swimmers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_swimmers" ADD CONSTRAINT "parent_swimmers_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "Academy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_swimmers" ADD CONSTRAINT "parent_swimmers_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_swimmers" ADD CONSTRAINT "parent_swimmers_swimmer_id_fkey" FOREIGN KEY ("swimmer_id") REFERENCES "swimmers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
