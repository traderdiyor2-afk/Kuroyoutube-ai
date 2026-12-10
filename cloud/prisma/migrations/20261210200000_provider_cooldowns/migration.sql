-- Persist provider cooldowns across independent serverless instances.
CREATE TABLE "ProviderCooldown" (
    "providerId" VARCHAR(64) NOT NULL,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "cooldownUntil" TIMESTAMPTZ(3) NOT NULL,
    "lastStatus" INTEGER,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProviderCooldown_pkey" PRIMARY KEY ("providerId")
);

CREATE INDEX "ProviderCooldown_cooldownUntil_idx" ON "ProviderCooldown"("cooldownUntil");

-- The application connects with its server-side database credentials only.
-- No public Data API grants or browser-facing RLS policies are added.
ALTER TABLE "ProviderCooldown" ENABLE ROW LEVEL SECURITY;
