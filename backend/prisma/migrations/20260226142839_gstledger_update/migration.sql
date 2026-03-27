/*
  Warnings:

  - You are about to drop the column `filedAt` on the `GSTLedger` table. All the data in the column will be lost.
  - You are about to drop the column `isFiled` on the `GSTLedger` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "FilingStatus" AS ENUM ('PENDING', 'PAID', 'FILED');

-- AlterTable
ALTER TABLE "GSTLedger" DROP COLUMN "filedAt",
DROP COLUMN "isFiled",
ADD COLUMN     "challanNo" TEXT,
ADD COLUMN     "filedDate" TIMESTAMP(3),
ADD COLUMN     "filingStatus" "FilingStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "paymentDate" TIMESTAMP(3);
