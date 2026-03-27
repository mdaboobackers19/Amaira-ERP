-- CreateEnum
CREATE TYPE "ProfileLevel" AS ENUM ('SYSTEM', 'BRANCH', 'USER');

-- CreateTable
CREATE TABLE "ProfileOption" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "value" TEXT NOT NULL,
    "level" "ProfileLevel" NOT NULL DEFAULT 'SYSTEM',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProfileOption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProfileOption_code_key" ON "ProfileOption"("code");
