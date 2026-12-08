-- AlterEnum
ALTER TYPE "SignInMethod" ADD VALUE 'PHONE';

-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "phone" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- AlterTable
ALTER TABLE "EmailCode" ADD COLUMN     "phone" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Account_phone_key" ON "Account"("phone");

-- CreateIndex
CREATE INDEX "EmailCode_phone_createdAt_idx" ON "EmailCode"("phone", "createdAt");

