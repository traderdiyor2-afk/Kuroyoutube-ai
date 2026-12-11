/**
 * KURO media provider failover.
 *
 * Adapters for ComfyUI/Wan2GP/other generators and Remotion/FFmpeg renderers
 * implement this contract. The router selects the best currently-usable FREE
 * provider, retries the next candidate immediately on quota/provider failure,
 * and temporarily prefers the best measured performer.
 *
 * This module intentionally contains no provider credentials or paid fallback.
 */
export type MediaCapability = "video-generation" | "render";

export type ProviderHealth = {
  available: boolean;
  /** False when the provider requires a paid plan/key for this request. */
  free: boolean;
  /** Unix ms when a free quota is expected to reset; null means unknown. */
  quotaResetsAt?: number | null;
  /** Remaining free units if the adapter can determine them. */
  freeUnitsRemaining?: number | null;
  reason?: string;
};

export type ProviderMetrics = {
  attempts: number;
  successes: number;
  failures: number;
  averageLatencyMs: number;
  /** 0..1, set only from actual QA/evaluation results. */
  qualityScore: number | null;
  lastSuccessAt: number | null;
  cooldownUntil: number;
};

export type MediaProvider<TInput, TOutput> = {
  id: string;
  capability: MediaCapability;
  /** Set false for any provider that can incur a charge. */
  freeOnly: boolean;
  health: () => Promise<ProviderHealth>;
  run: (input: TInput) => Promise<TOutput>;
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
const PRIMARY_PREFERENCE_MS = 15 * 60_000;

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

/** Record real QA feedback; do not fabricate scores for untested outputs. */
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
  // Reliability and measured quality matter more than speed.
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

/**
 * Quota exhaustion blocks the provider until its reported reset time.
 * If no reset is known, it is blocked for one hour and health is rechecked later.
 */
function blockForQuota(id: string, resetsAt?: number | null): void {
  quotaBlocks.set(id, resetsAt && resetsAt > Date.now()
    ? resetsAt
    : Date.now() + 60 * 60_000);
}

export async function runWithMediaFailover<TInput, TOutput>(
  capability: MediaCapability,
  providers: MediaProvider<TInput, TOutput>[],
  input: TInput,
): Promise<FailoverResult<TOutput>> {
  const now = Date.now();
  const candidates = providers.filter(p => p.capability === capability && p.freeOnly);
  const usable: Array<{ provider: MediaProvider<TInput, TOutput>; score: number }> = [];

  for (const provider of candidates) {
    const blockedUntil = quotaBlocks.get(provider.id) ?? 0;
    if (blockedUntil > now) continue;
    if (blockedUntil) quotaBlocks.delete(provider.id);
    const m = metric(provider.id);
    if (m.cooldownUntil > now) continue;
    try {
      const health = await provider.health();
      if (!health.available || !health.free) {
        if (health.reason?.toLowerCase().includes("quota") ||
            health.freeUnitsRemaining === 0) {
          blockForQuota(provider.id, health.quotaResetsAt);
        }
        continue;
      }
      usable.push({ provider, score: performanceScore(m) });
    } catch {
      recordFailure(provider.id);
    }
  }

  usable.sort((a, b) => b.score - a.score);
  const attempts: ProviderAttempt[] = [];
  let succeeded = false;

  for (const { provider } of usable) {
    const started = Date.now();
    try {
      const output = await provider.run(input);
      const latencyMs = Date.now() - started;
      recordSuccess(provider.id, latencyMs);
      attempts.push({ providerId: provider.id, ok: true, latencyMs });
      succeeded = true;
      return {
        output,
        selectedProvider: provider.id,
        attempts,
        mode: attempts.length === 1 ? "best-available" : "fallback",
      };
    } catch (error) {
      const latencyMs = Date.now() - started;
      const reason = error instanceof Error ? error.message : String(error);
      if (/quota|rate.?limit|insufficient.?credits|limit exceeded/i.test(reason)) {
        blockForQuota(provider.id);
      }
      recordFailure(provider.id);
      attempts.push({ providerId: provider.id, ok: false, latencyMs, reason });
    }
  }

  if (!succeeded) {
    const details = attempts.map(a => `${a.providerId}: ${a.reason ?? "unavailable"}`).join("; ");
    throw new Error(
      `No free ${capability} provider is currently usable. ${details || "All free providers are unavailable or quota-limited."}`,
    );
  }
  throw new Error("Media failover ended unexpectedly");
}
