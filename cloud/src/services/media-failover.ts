/**
 * KURO media provider failover.
 *
 * Adapters for ComfyUI/Wan2GP/other generators and Remotion/FFmpeg renderers
 * implement this contract. Only explicitly free providers are eligible.
 * This module contains no provider credentials and never calls paid fallbacks.
 */
export type MediaCapability = "video-generation" | "render";

export type ProviderHealth = {
  available: boolean;
  free: boolean;
  quotaResetsAt?: number | null;
  freeUnitsRemaining?: number | null;
  reason?: string;
};

export type ProviderMetrics = {
  attempts: number;
  successes: number;
  failures: number;
  averageLatencyMs: number;
  qualityScore: number | null;
  lastSuccessAt: number | null;
  cooldownUntil: number;
};

export type MediaProvider<TInput, TOutput> = {
  id: string;
  capability: MediaCapability;
  /** Must be false if this request can incur any charge. */
  freeOnly: boolean;
  /** Adapters should honor the signal to stop work after a timeout. */
  health: (signal?: AbortSignal) => Promise<ProviderHealth>;
  run: (input: TInput, signal?: AbortSignal) => Promise<TOutput>;
  /** Override for long render jobs; defaults are 10s for health and 15m for execution. */
  healthTimeoutMs?: number;
  runTimeoutMs?: number;
};

export type ProviderAttempt = {
  providerId: string;
  ok: boolean;
  latencyMs: number;
  reason?: string;
};

export type FailoverResult<T> = {
  output: T;
  selectedProvider: string;
  attempts: ProviderAttempt[];
  mode: "best-available" | "fallback";
};

const metrics = new Map<string, ProviderMetrics>();
const quotaBlocks = new Map<string, number>();
const FAILURE_COOLDOWN_MS = 60_000;
const DEFAULT_HEALTH_TIMEOUT_MS = 10_000;
const DEFAULT_RUN_TIMEOUT_MS = 15 * 60_000;

function metric(id: string): ProviderMetrics {
  let value = metrics.get(id);
  if (!value) {
    value = {
      attempts: 0, successes: 0, failures: 0,
      averageLatencyMs: 0, qualityScore: null,
      lastSuccessAt: null, cooldownUntil: 0,
    };
    metrics.set(id, value);
  }
  return value;
}

/** Record real QA feedback; never fabricate scores for untested outputs. */
export function recordMediaQuality(providerId: string, score: number): void {
  if (!Number.isFinite(score) || score < 0 || score > 1) {
    throw new Error("quality score must be between 0 and 1");
  }
  metric(providerId).qualityScore = score;
}

export function getMediaProviderStats(): Record<string, ProviderMetrics> {
  return Object.fromEntries([...metrics.entries()].map(([id, value]) => [id, { ...value }]));
}

function performanceScore(m: ProviderMetrics): number {
  const reliability = (m.successes + 1) / (m.attempts + 2);
  const latency = m.averageLatencyMs > 0 ? 1 / (1 + m.averageLatencyMs / 30_000) : 0.5;
  const quality = m.qualityScore ?? 0.5;
  return reliability * 0.45 + quality * 0.40 + latency * 0.15;
}

function recordSuccess(id: string, elapsed: number): void {
  const m = metric(id);
  m.attempts += 1;
  m.successes += 1;
  m.averageLatencyMs = m.averageLatencyMs === 0
    ? elapsed
    : m.averageLatencyMs * 0.8 + elapsed * 0.2;
  m.lastSuccessAt = Date.now();
  m.cooldownUntil = 0;
  quotaBlocks.delete(id);
}

function recordFailure(id: string): void {
  const m = metric(id);
  m.attempts += 1;
  m.failures += 1;
  m.cooldownUntil = Date.now() + FAILURE_COOLDOWN_MS;
}

function blockForQuota(id: string, resetsAt?: number | null): void {
  quotaBlocks.set(id, resetsAt && resetsAt > Date.now()
    ? resetsAt
    : Date.now() + 60 * 60_000);
}

function isQuotaFailure(reason: string): boolean {
  return /quota|rate.?limit|insufficient.?credits|limit exceeded/i.test(reason);
}

async function withTimeout<T>(
  label: string,
  timeoutMs: number,
  operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`${label} timed out after ${timeoutMs}ms`);
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([operation(controller.signal), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function runWithMediaFailover<TInput, TOutput>(
  capability: MediaCapability,
  providers: MediaProvider<TInput, TOutput>[],
  input: TInput,
): Promise<FailoverResult<TOutput>> {
  const now = Date.now();
  const candidates = providers.filter(p => p.capability === capability && p.freeOnly);
  const usable: Array<{ provider: MediaProvider<TInput, TOutput>; score: number }> = [];
  const attempts: ProviderAttempt[] = [];

  for (const provider of candidates) {
    const blockedUntil = quotaBlocks.get(provider.id) ?? 0;
    if (blockedUntil > now) continue;
    if (blockedUntil) quotaBlocks.delete(provider.id);
    const m = metric(provider.id);
    if (m.cooldownUntil > now) continue;

    try {
      const health = await withTimeout(
        `${provider.id} health check`,
        provider.healthTimeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS,
        signal => provider.health(signal),
      );
      if (!health.available || !health.free || health.freeUnitsRemaining === 0) {
        const reason = health.reason ?? (!health.free ? "provider is not free" : "provider unavailable");
        if (isQuotaFailure(reason) || health.freeUnitsRemaining === 0) {
          blockForQuota(provider.id, health.quotaResetsAt);
        }
        continue;
      }
      usable.push({ provider, score: performanceScore(m) });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      recordFailure(provider.id);
      attempts.push({ providerId: provider.id, ok: false, latencyMs: 0, reason });
    }
  }

  usable.sort((a, b) => b.score - a.score);

  for (const { provider } of usable) {
    const started = Date.now();
    try {
      const output = await withTimeout(
        `${provider.id} execution`,
        provider.runTimeoutMs ?? DEFAULT_RUN_TIMEOUT_MS,
        signal => provider.run(input, signal),
      );
      const latencyMs = Date.now() - started;
      recordSuccess(provider.id, latencyMs);
      attempts.push({ providerId: provider.id, ok: true, latencyMs });
      return {
        output,
        selectedProvider: provider.id,
        attempts,
        mode: attempts.length === 1 ? "best-available" : "fallback",
      };
    } catch (error) {
      const latencyMs = Date.now() - started;
      const reason = error instanceof Error ? error.message : String(error);
      if (isQuotaFailure(reason)) blockForQuota(provider.id);
      recordFailure(provider.id);
      attempts.push({ providerId: provider.id, ok: false, latencyMs, reason });
    }
  }

  const details = attempts.map(a => `${a.providerId}: ${a.reason ?? "unavailable"}`).join("; ");
  throw new Error(
    `No free ${capability} provider is currently usable. ${details || "All free providers are unavailable or quota-limited."}`,
  );
}
