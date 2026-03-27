-- CreateEnum
CREATE TYPE "OnlinePlatform" AS ENUM ('AMAZON_IN', 'AMAZON_COM', 'FLIPKART', 'MEESHO', 'MYNTRA', 'INSTAGRAM');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PaymentStatus" ADD VALUE 'COMPLETED';
ALTER TYPE "PaymentStatus" ADD VALUE 'SETTLED';

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "isPrinted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paymentStatus" "PaymentStatus" NOT NULL,
ADD COLUMN     "platform" "OnlinePlatform",
ADD COLUMN     "platformOrderId" TEXT;
