/*
  Warnings:

  - You are about to drop the column `Brandcode` on the `Brand` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[brandCode]` on the table `Brand` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `brandCode` to the `Brand` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "Brand_Brandcode_key";

-- AlterTable
ALTER TABLE "Brand" DROP COLUMN "Brandcode",
ADD COLUMN     "brandCode" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Brand_brandCode_key" ON "Brand"("brandCode");
