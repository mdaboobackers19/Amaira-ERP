/*
  Warnings:

  - You are about to drop the column `paymentMode` on the `Sale` table. All the data in the column will be lost.
  - Added the required column `saleType` to the `Sale` table without a default value. This is not possible if the table is not empty.
  - Added the required column `gstAmount` to the `SaleItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `gstPercent` to the `SaleItem` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "SaleType" AS ENUM ('OFFLINE', 'ONLINE');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'UPI', 'BANK_TRANSFER');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "gstPercent" DOUBLE PRECISION,
ADD COLUMN     "hsnCode" TEXT;

-- AlterTable
ALTER TABLE "Sale" DROP COLUMN "paymentMode",
ADD COLUMN     "saleType" "SaleType" NOT NULL;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "gstAmount" DOUBLE PRECISION NOT NULL,
ADD COLUMN     "gstPercent" DOUBLE PRECISION NOT NULL;

-- DropEnum
DROP TYPE "PaymentMode";

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
