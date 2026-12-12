CREATE TABLE "DirectorTask" (
  "id" TEXT NOT NULL,
  "source" TEXT NOT NULL DEFAULT 'chatgpt',
  "action" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  "approvalRequired" BOOLEAN NOT NULL DEFAULT true,
  "approvedAt" TIMESTAMP(3),
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "result" JSONB,
  "error" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DirectorTask_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DirectorTask_status_createdAt_idx" ON "DirectorTask"("status", "createdAt");
CREATE INDEX "DirectorTask_source_createdAt_idx" ON "DirectorTask"("source", "createdAt");
