-- AlterTable
ALTER TABLE "Habit" ADD COLUMN "shadowName" TEXT;

-- CreateTable
CREATE TABLE "LifeBoss" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "allyId" TEXT,
    "name" TEXT NOT NULL,
    "epithet" TEXT NOT NULL DEFAULT '',
    "icon" TEXT NOT NULL DEFAULT '☠',
    "stat" TEXT NOT NULL DEFAULT 'vontade',
    "steps" JSONB NOT NULL,
    "deadline" TIMESTAMP(3),
    "defeatedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LifeBoss_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Duel" (
    "id" TEXT NOT NULL,
    "challengerId" TEXT NOT NULL,
    "opponentId" TEXT NOT NULL,
    "stat" TEXT,
    "startDay" TEXT NOT NULL,
    "endDay" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "winnerId" TEXT,
    "stake" INTEGER NOT NULL DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Duel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LifeBoss_userId_idx" ON "LifeBoss"("userId");

-- CreateIndex
CREATE INDEX "LifeBoss_allyId_idx" ON "LifeBoss"("allyId");

-- CreateIndex
CREATE INDEX "Duel_challengerId_idx" ON "Duel"("challengerId");

-- CreateIndex
CREATE INDEX "Duel_opponentId_idx" ON "Duel"("opponentId");

-- AddForeignKey
ALTER TABLE "LifeBoss" ADD CONSTRAINT "LifeBoss_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LifeBoss" ADD CONSTRAINT "LifeBoss_allyId_fkey" FOREIGN KEY ("allyId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Duel" ADD CONSTRAINT "Duel_challengerId_fkey" FOREIGN KEY ("challengerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Duel" ADD CONSTRAINT "Duel_opponentId_fkey" FOREIGN KEY ("opponentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
