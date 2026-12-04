-- CreateTable
CREATE TABLE "CheckpointLike" (
    "userId" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckpointLike_pkey" PRIMARY KEY ("userId","logId")
);

-- CreateTable
CREATE TABLE "CheckpointComment" (
    "id" TEXT NOT NULL,
    "logId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CheckpointComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CheckpointLike_logId_idx" ON "CheckpointLike"("logId");

-- CreateIndex
CREATE INDEX "CheckpointComment_logId_createdAt_idx" ON "CheckpointComment"("logId", "createdAt");

-- AddForeignKey
ALTER TABLE "CheckpointLike" ADD CONSTRAINT "CheckpointLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckpointLike" ADD CONSTRAINT "CheckpointLike_logId_fkey" FOREIGN KEY ("logId") REFERENCES "LogEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckpointComment" ADD CONSTRAINT "CheckpointComment_logId_fkey" FOREIGN KEY ("logId") REFERENCES "LogEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CheckpointComment" ADD CONSTRAINT "CheckpointComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
