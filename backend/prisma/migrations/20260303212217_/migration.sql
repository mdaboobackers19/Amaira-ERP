/*
  Warnings:

  - Made the column `updatedAt` on table `ProfileOptionValue` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "ProfileOptionValue" ALTER COLUMN "updatedAt" SET NOT NULL;

-- DropEnum
DROP TYPE "level";
