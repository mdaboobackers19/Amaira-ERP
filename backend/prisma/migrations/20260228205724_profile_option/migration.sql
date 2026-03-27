/*
  Warnings:

  - The values [SYSTEM,BRANCH] on the enum `ProfileLevel` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `code` on the `ProfileOption` table. All the data in the column will be lost.
  - You are about to drop the column `description` on the `ProfileOption` table. All the data in the column will be lost.
  - You are about to drop the column `name` on the `ProfileOption` table. All the data in the column will be lost.
  - You are about to drop the column `updatedAt` on the `ProfileOption` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[optionCode,level,username]` on the table `ProfileOption` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `optionCode` to the `ProfileOption` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "ProfileLevel_new" AS ENUM ('SITE', 'USER');
ALTER TABLE "ProfileOption" ALTER COLUMN "level" DROP DEFAULT;
ALTER TABLE "ProfileOption" ALTER COLUMN "level" TYPE "ProfileLevel_new" USING ("level"::text::"ProfileLevel_new");
ALTER TYPE "ProfileLevel" RENAME TO "ProfileLevel_old";
ALTER TYPE "ProfileLevel_new" RENAME TO "ProfileLevel";
DROP TYPE "ProfileLevel_old";
COMMIT;

-- DropIndex
DROP INDEX "ProfileOption_code_key";

-- AlterTable
ALTER TABLE "ProfileOption" DROP COLUMN "code",
DROP COLUMN "description",
DROP COLUMN "name",
DROP COLUMN "updatedAt",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "optionCode" TEXT NOT NULL,
ADD COLUMN     "username" TEXT,
ALTER COLUMN "level" DROP DEFAULT;

-- CreateIndex
CREATE UNIQUE INDEX "ProfileOption_optionCode_level_username_key" ON "ProfileOption"("optionCode", "level", "username");
