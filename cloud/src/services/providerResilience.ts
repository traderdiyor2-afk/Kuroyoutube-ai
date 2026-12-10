/**
 * Best-effort per-process provider cooldowns. Serverless instances do not share memory,
 * so this protects repeated requests handled by the same warm instance; it is not a
 * replacement for a shared distributed quota ledger.
 */
const MAX_COOLDOWN_MS = 15 * 60 * 1000;
const RATE_LIMIT_BASE_MS = 30 * 1000;
const SERVER_ERROR_BASE_MS = 5 * 1000;

type ProviderState = { failures: number; until: number };
const states = new Map<string, ProviderState>();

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

/** Record transient quota/server failures; permanent auth/config errors are not cooled down. */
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

export function clearProviderFailure(providerId: string): void {
  states.delete(providerId);
}

/** Test-only reset; not used by runtime code. */
export function resetProviderCooldowns(): void {
  states.clear();
}
