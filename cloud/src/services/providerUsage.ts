import { prisma } from "@/lib/prisma";

const DEFAULT_DAILY_REQUEST_LIMIT = 120;
const DEFAULT_DAILY_TOKEN_LIMIT = 1_000_000;

function positiveLimit(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

export function estimatePromptTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function utcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function configuredRate(providerId: string, kind: "INPUT" | "OUTPUT"): number | null {
  const key = `LLM_COST_${providerId.toUpperCase()}_${kind}_USD_PER_1M`;
  const raw = process.env[key];
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 && raw?.trim() ? value : null;
}

export interface UsageReservation { providerId: string; day: Date; estimatedInputTokens: number }
export interface ProviderTokenUsage { inputTokens?: number | null; outputTokens?: number | null }

/** Reserve one request and estimated prompt tokens atomically before provider use. Limits are per provider and UTC day. */
export async function reserveProviderUsage(providerId: string, prompt: string, now = new Date()): Promise<UsageReservation> {
  const day = utcDay(now);
  const estimatedInputTokens = estimatePromptTokens(prompt);
  const requestLimit = positiveLimit("LLM_DAILY_REQUEST_LIMIT", DEFAULT_DAILY_REQUEST_LIMIT);
  const tokenLimit = positiveLimit("LLM_DAILY_TOKEN_LIMIT", DEFAULT_DAILY_TOKEN_LIMIT);
  const rows = await prisma.$queryRaw<Array<{ requestCount: number; tokenBudgetUsed: number }>>`
    INSERT INTO "ProviderUsageDaily"
      ("day", "providerId", "requestCount", "tokenBudgetUsed", "inputTokens", "outputTokens", "estimatedCostUsd", "updatedAt")
    SELECT ${day}, ${providerId}, 1, ${estimatedInputTokens}, 0, 0, 0, NOW()
    WHERE ${estimatedInputTokens} <= ${tokenLimit} AND ${requestLimit} >= 1
    ON CONFLICT ("day", "providerId") DO UPDATE SET
      "requestCount" = "ProviderUsageDaily"."requestCount" + 1,
      "tokenBudgetUsed" = "ProviderUsageDaily"."tokenBudgetUsed" + ${estimatedInputTokens},
      "updatedAt" = NOW()
    WHERE "ProviderUsageDaily"."requestCount" < ${requestLimit}
      AND "ProviderUsageDaily"."tokenBudgetUsed" + ${estimatedInputTokens} <= ${tokenLimit}
    RETURNING "requestCount", "tokenBudgetUsed"
  `;
  if (!rows[0]) throw new Error(`Daily LLM budget reached for ${providerId}; request skipped until the next UTC day or budget adjustment.`);
  return { providerId, day, estimatedInputTokens };
}

/** Release a reservation when a provider rejects/times out before usage is returned. Failed attempts must not burn the daily budget. */
export async function releaseProviderUsage(reservation: UsageReservation): Promise<void> {
  await prisma.$executeRaw`
    UPDATE "ProviderUsageDaily"
    SET "requestCount" = GREATEST(0, "requestCount" - 1),
        "tokenBudgetUsed" = GREATEST(0, "tokenBudgetUsed" - ${reservation.estimatedInputTokens}),
        "updatedAt" = NOW()
    WHERE "day" = ${reservation.day} AND "providerId" = ${reservation.providerId}
  `;
}

/** Replace the prompt estimate with provider-reported token usage and record costs only from explicitly configured rates. */
export async function settleProviderUsage(reservation: UsageReservation, usage: ProviderTokenUsage): Promise<void> {
  const inputTokens = Number.isSafeInteger(usage.inputTokens) && (usage.inputTokens ?? -1) >= 0 ? usage.inputTokens! : reservation.estimatedInputTokens;
  const outputTokens = Number.isSafeInteger(usage.outputTokens) && (usage.outputTokens ?? -1) >= 0 ? usage.outputTokens! : 0;
  const inputRate = configuredRate(reservation.providerId, "INPUT");
  const outputRate = configuredRate(reservation.providerId, "OUTPUT");
  const estimatedCost = inputRate !== null && outputRate !== null ? (inputTokens * inputRate + outputTokens * outputRate) / 1_000_000 : 0;
  await prisma.$executeRaw`
    UPDATE "ProviderUsageDaily"
    SET "tokenBudgetUsed" = GREATEST(0, "tokenBudgetUsed" - ${reservation.estimatedInputTokens} + ${inputTokens + outputTokens}),
        "inputTokens" = "inputTokens" + ${inputTokens},
        "outputTokens" = "outputTokens" + ${outputTokens},
        "estimatedCostUsd" = "estimatedCostUsd" + ${estimatedCost},
        "updatedAt" = NOW()
    WHERE "day" = ${reservation.day} AND "providerId" = ${reservation.providerId}
  `;
}

export async function getProviderUsageToday(now = new Date()) {
  return prisma.providerUsageDaily.findMany({ where: { day: utcDay(now) }, orderBy: { providerId: "asc" } });
}