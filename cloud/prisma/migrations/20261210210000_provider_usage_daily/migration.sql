CREATE TABLE "ProviderUsageDaily" (
  "day" DATE NOT NULL,
  "providerId" VARCHAR(64) NOT NULL,
  "requestCount" INTEGER NOT NULL DEFAULT 0,
  "tokenBudgetUsed" INTEGER NOT NULL DEFAULT 0,
  "inputTokens" INTEGER NOT NULL DEFAULT 0,
  "outputTokens" INTEGER NOT NULL DEFAULT 0,
  "estimatedCostUsd" DECIMAL(14,8) NOT NULL DEFAULT 0,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProviderUsageDaily_pkey" PRIMARY KEY ("day", "providerId")
);

CREATE INDEX "ProviderUsageDaily_providerId_day_idx"
  ON "ProviderUsageDaily" ("providerId", "day");

ALTER TABLE "ProviderUsageDaily" ENABLE ROW LEVEL SECURITY;
