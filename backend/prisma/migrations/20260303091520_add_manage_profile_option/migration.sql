/*
  Warnings:

  - You are about to drop the column `level` on the `ProfileOption` table. All the data in the column will be lost.
  - You are about to drop the column `optionCode` on the `ProfileOption` table. All the data in the column will be lost.
  - You are about to drop the column `username` on the `ProfileOption` table. All the data in the column will be lost.
  - You are about to drop the column `value` on the `ProfileOption` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[code]` on the table `ProfileOption` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `code` to the `ProfileOption` table without a default value. This is not possible if the table is not empty.
  - Added the required column `label` to the `ProfileOption` table without a default value. This is not possible if the table is not empty.
  - Added the required column `type` to the `ProfileOption` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "ProfileOption_optionCode_level_username_key";

-- AlterTable
ALTER TABLE "ProfileOption" DROP COLUMN "level",
DROP COLUMN "optionCode",
DROP COLUMN "username",
DROP COLUMN "value",
ADD COLUMN     "code" TEXT NOT NULL,
ADD COLUMN     "defaultValue" TEXT,
ADD COLUMN     "label" TEXT NOT NULL,
ADD COLUMN     "max" INTEGER,
ADD COLUMN     "min" INTEGER,
ADD COLUMN     "type" TEXT NOT NULL;

-- DropEnum
DROP TYPE "ProfileLevel";

-- CreateTable
CREATE TABLE "ProfileOptionValue" (
    "id" TEXT NOT NULL,
    "optionCode" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "username" TEXT,
    "value" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProfileOptionValue_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProfileOption_code_key" ON "ProfileOption"("code");
