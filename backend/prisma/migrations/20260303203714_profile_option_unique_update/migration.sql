-- AlterTable
ALTER TABLE "ProfileOptionValue" ADD COLUMN     "updatedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "ProfileOptionValue_optionCode_idx" ON "ProfileOptionValue"("optionCode");
