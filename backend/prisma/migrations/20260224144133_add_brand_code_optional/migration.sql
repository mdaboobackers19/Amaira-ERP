/*
  Warnings:

  - A unique constraint covering the columns `[Brandcode]` on the table `Brand` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "Brand" ADD COLUMN     "Brandcode" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Brand_Brandcode_key" ON "Brand"("Brandcode");
