/*
  Warnings:

  - Added the required column `subTotal` to the `Purchase` table without a default value. This is not possible if the table is not empty.
  - Added the required column `totalCGST` to the `Purchase` table without a default value. This is not possible if the table is not empty.
  - Added the required column `totalIGST` to the `Purchase` table without a default value. This is not possible if the table is not empty.
  - Added the required column `totalSGST` to the `Purchase` table without a default value. This is not possible if the table is not empty.
  - Made the column `invoiceNo` on table `Purchase` required. This step will fail if there are existing NULL values in that column.
  - Added the required column `gstAmount` to the `PurchaseItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `gstPercent` to the `PurchaseItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `totalAmount` to the `PurchaseItem` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "subTotal" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "supplierGST" TEXT,
ADD COLUMN     "totalCGST" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "totalIGST" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "totalSGST" DOUBLE PRECISION NOT NULL,
ALTER COLUMN "invoiceNo" SET NOT NULL;

-- AlterTable
ALTER TABLE "PurchaseItem" ADD COLUMN     "gstAmount" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "gstPercent" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "totalAmount" DOUBLE PRECISION NOT NULL;

-- CreateTable
CREATE TABLE "GSTLedger" (
    "id" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "outputGST" DOUBLE PRECISION NOT NULL,
    "inputGST" DOUBLE PRECISION NOT NULL,
    "netGST" DOUBLE PRECISION NOT NULL,
    "carryForward" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GSTLedger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GSTLedger_month_year_key" ON "GSTLedger"("month", "year");
