-- CreateEnum
CREATE TYPE "JobFit" AS ENUM ('STRONG', 'BORDERLINE', 'POOR');

-- AlterTable
ALTER TABLE "JobAnalysis" ADD COLUMN     "fit" "JobFit",
ADD COLUMN     "fitReason" TEXT,
ALTER COLUMN "score" DROP NOT NULL;
