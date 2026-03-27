/*
  Warnings:

  - Changed the type of `level` on the `ProfileOptionValue` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.
  - Made the column `updatedAt` on table `ProfileOptionValue` required. This step will fail if there are existing NULL values in that column.

*/
-- 1️⃣ Create Enum Type
CREATE TYPE "Level" AS ENUM ('SITE', 'USER');

-- 2️⃣ Alter column safely
ALTER TABLE "ProfileOptionValue"
ALTER COLUMN "level"
TYPE "Level"
USING "level"::text::"Level";