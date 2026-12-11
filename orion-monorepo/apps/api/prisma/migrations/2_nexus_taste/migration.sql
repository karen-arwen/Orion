-- CreateTable
CREATE TABLE "TasteConsent" (
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "enabledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncAt" TIMESTAMP(3),

    CONSTRAINT "TasteConsent_pkey" PRIMARY KEY ("userId","source")
);

-- CreateTable
CREATE TABLE "TasteItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TasteItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TasteItem_userId_source_idx" ON "TasteItem"("userId", "source");

-- AddForeignKey
ALTER TABLE "TasteConsent" ADD CONSTRAINT "TasteConsent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TasteItem" ADD CONSTRAINT "TasteItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

