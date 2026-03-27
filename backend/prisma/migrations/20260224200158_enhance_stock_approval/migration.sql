/*
  Warnings:

  - You are about to drop the column `approvedAt` on the `StockMovement` table. All the data in the column will be lost.
  - You are about to drop the column `autoApproved` on the `StockMovement` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "StockMovement" DROP COLUMN "approvedAt",
DROP COLUMN "autoApproved",
ADD COLUMN     "approvalAt" TIMESTAMP(3),
ADD COLUMN     "approvalComment" TEXT,
ADD COLUMN     "rejectedBy" TEXT,
ADD COLUMN     "rejectionAt" TIMESTAMP(3),
ADD COLUMN     "rejectionComment" TEXT;
