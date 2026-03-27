/*
  Warnings:

  - A unique constraint covering the columns `[optionCode,level,username]` on the table `ProfileOptionValue` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "ProfileOptionValue_optionCode_level_username_key" ON "ProfileOptionValue"("optionCode", "level", "username");
