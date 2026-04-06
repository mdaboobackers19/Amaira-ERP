-- AlterEnum
ALTER TYPE "TransferStatus" ADD VALUE 'INITIATED';

-- AlterTable
ALTER TABLE "StockTransfer" ADD COLUMN     "approvalComment" TEXT,
ADD COLUMN     "comment" TEXT,
ADD COLUMN     "initiateComment" TEXT,
ADD COLUMN     "initiatedAt" TIMESTAMP(3),
ADD COLUMN     "initiatedBy" TEXT,
ADD COLUMN     "rejectedBy" TEXT,
ADD COLUMN     "rejectionAt" TIMESTAMP(3),
ADD COLUMN     "rejectionComment" TEXT,
ALTER COLUMN "createdBy" DROP NOT NULL;
