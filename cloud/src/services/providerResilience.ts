import { prisma } from "@/lib/prisma";

/**
 * Provider cooldowns are persisted in Postgres so independent Vercel instances
 * observe the same rate-limit window. In-memory state remains a fast best-effort
 * cache and a graceful fallback when the database is temporarily unavailable.
 */
const MAX_COOLDOWN_MS = 15 * 60 * 1000;
const RATE_LIMIT_BASE_MS = 30 * 1000;
const SERVER_ERROR_BASE_MS = 5 * 1000;

type ProviderState = { failures: number; until: number };
const states = new Map<string, ProviderState>();

export interface ProviderCooldownStore {
  getCooldownUntil(providerId: string): Promise<Date | null>;
  recordFailure(providerId: string, status: number, retryAfter: string | null | undefined): Promise<Date>;
  clear(providerId: string): Promise<void>;
}

const databaseStore: ProviderCooldownStore = {
  async getCooldownUntil(providerId) {
    const row = await prisma.providerCooldown.findUnique({
      where: { providerId },
      select: { cooldownUntil: true },
    });
    return row?.cooldownUntil ?? null;
  },
  async recordFailure(providerId, status, retryAfter) {
    const baseMs = status === 429 ? RATE_LIMIT_BASE_MS : SERVER_ERROR_BASE_MS;
    const hintedMs = status === 429 ? retryAfterMilliseconds(retryAfter) ?? 0 : 0;
    const firstCooldownMs = Math.min(MAX_COOLDOWN_MS, Math.max(baseMs, hintedMs));
    const rows = await prisma.$queryRaw<Array<{ cooldownUntil: Date }>>`
      INSERT INTO "ProviderCooldown" ("providerId", "failureCount", "cooldownUntil", "lastStatus", "updatedAt")
      VALUES (${providerId}, 1, NOW() + (${firstCooldownMs} * INTERVAL '1 millisecond'), ${status}, NOW())
      ON CONFLICT ("providerId") DO UPDATE SET
        "failureCount" = LEAST("ProviderCooldown"."failureCount" + 1, 100),
        "cooldownUntil" = GREATEST(
          "ProviderCooldown"."cooldownUntil",
          NOW() + (
            LEAST(${MAX_COOLDOWN_MS}, GREATEST(
              ${baseMs} * POWER(2, LEAST("ProviderCooldown"."failureCount", 8)),
              ${hintedMs}
            )) * INTERVAL '1 millisecond'
          )
        ),
        "lastStatus" = EXCLUDED."lastStatus",
        "updatedAt" = NOW()
      RETURNING "cooldownUntil"
    `;
    if (!rows[0]) throw new Error("Provider cooldown upsert returned no row");
    return rows[0].cooldownUntil;
  },
  async clear(providerId) {
    await prisma.providerCooldown.deleteMany({ where: { providerId } });
  },
};

export function retryAfterMilliseconds(value: string | null | undefined, now = Date.now()): number | null {
  if (!value?.trim()) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(MAX_COOLDOWN_MS, Math.max(1000, seconds * 1000));
  const date = Date.parse(value);
  if (!Number.isFinite(date)) return null;
  return Math.min(MAX_COOLDOWN_MS, Math.max(1000, date - now));
}

export function providerCooldownRemaining(providerId: string, now = Date.now()): number {
  const state = states.get(providerId);
  if (!state || state.until <= now) {
    if (state) states.delete(providerId);
    return 0;
  }
  return state.until - now;
}

/** Record transient quota/server failures in the local cache. */
export function recordProviderFailure(
  providerId: string,
  status: number | undefined,
  retryAfter: string | null | undefined,
  now = Date.now(),
): number {
  const transient = status === 408 || status === 429 || (status !== undefined && status >= 500 && status <= 599);
  if (!transient) return 0;
  const previous = states.get(providerId);
  const failures = (previous?.failures ?? 0) + 1;
  const hinted = status === 429 ? retryAfterMilliseconds(retryAfter, now) : null;
  const base = status === 429 ? RATE_LIMIT_BASE_MS : SERVER_ERROR_BASE_MS;
  const exponential = Math.min(MAX_COOLDOWN_MS, base * 2 ** Math.min(failures - 1, 8));
  const cooldown = Math.max(hinted ?? 0, exponential);
  states.set(providerId, { failures, until: now + cooldown });
  return cooldown;
}

/** Backwards-compatible local-only clear used by legacy callers and unit tests. */
export function clearProviderFailure(providerId: string): void {
  states.delete(providerId);
}

/** Shared lookup; falls back to local memory if Postgres is unreachable. */
export async function sharedProviderCooldownRemaining(
  providerId: string,
  now = Date.now(),
  store: ProviderCooldownStore = databaseStore,
): Promise<number> {
  const localRemaining = providerCooldownRemaining(providerId, now);
  try {
    const until = await store.getCooldownUntil(providerId);
    return Math.max(localRemaining, until ? Math.max(0, until.getTime() - now) : 0);
  } catch {
    return localRemaining;
  }
}

/** Atomically persist cooldown extension across serverless instances. */
export async function recordSharedProviderFailure(
  providerId: string,
  status: number | undefined,
  retryAfter: string | null | undefined,
  now = Date.now(),
  store: ProviderCooldownStore = databaseStore,
): Promise<number> {
  const localCooldown = recordProviderFailure(providerId, status, retryAfter, now);
  const transient = status === 408 || status === 429 || (status !== undefined && status >= 500 && status <= 599);
  if (!transient) return 0;
  try {
    const until = await store.recordFailure(providerId, status!, retryAfter);
    return Math.max(localCooldown, Math.max(0, until.getTime() - now));
  } catch {
    return localCooldown;
  }
}

/** Clear both the local cache and the shared cooldown after a successful provider call. */
export async function clearSharedProviderFailure(
  providerId: string,
  store: ProviderCooldownStore = databaseStore,
): Promise<void> {
  states.delete(providerId);
  try {
    await store.clear(providerId);
  } catch {
    // The local cache is still cleared; a stale shared record expires by itself.
  }
}

/** Test-only reset; not used by runtime code. */
export function resetProviderCooldowns(): void {
  states.clear();
}
