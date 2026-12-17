/*
  Warnings:

  - A unique constraint covering the columns `[activeResumeVersionId]` on the table `User` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "activeResumeVersionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_activeResumeVersionId_key" ON "User"("activeResumeVersionId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_activeResumeVersionId_fkey" FOREIGN KEY ("activeResumeVersionId") REFERENCES "ResumeVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
