-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'ONBOARDING';

-- AlterTable
ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "supabaseId" TEXT;
ALTER TABLE "User" ADD COLUMN "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE UNIQUE INDEX "User_supabaseId_key" ON "User"("supabaseId");

-- Demo and existing accounts have already finished setup
UPDATE "User" SET "onboardingCompleted" = true;
