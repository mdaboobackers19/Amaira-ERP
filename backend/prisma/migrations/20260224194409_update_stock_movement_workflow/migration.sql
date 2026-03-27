-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "autoApproved" BOOLEAN NOT NULL DEFAULT false;
