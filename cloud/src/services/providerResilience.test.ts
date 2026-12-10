import { afterEach, describe, expect, it } from "vitest";
import {
  clearProviderFailure,
  clearSharedProviderFailure,
  providerCooldownRemaining,
  recordProviderFailure,
  recordSharedProviderFailure,
  resetProviderCooldowns,
  retryAfterMilliseconds,
  sharedProviderCooldownRemaining,
  type ProviderCooldownStore,
} from "./providerResilience";

afterEach(resetProviderCooldowns);

describe("provider resilience", () => {
  it("parses Retry-After seconds and HTTP dates with a safe cap", () => {
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    expect(retryAfterMilliseconds("12", now)).toBe(12_000);
    expect(retryAfterMilliseconds("Thu, 10 Dec 2026 12:00:20 GMT", now)).toBe(20_000);
    expect(retryAfterMilliseconds("99999", now)).toBe(15 * 60 * 1000);
    expect(retryAfterMilliseconds("n/a", now)).toBeNull();
  });

  it("backs off repeated 429 responses and respects Retry-After", () => {
    const now = 1_000_000;
    expect(recordProviderFailure("groq", 429, "45", now)).toBe(45_000);
    expect(providerCooldownRemaining("groq", now + 1_000)).toBe(44_000);
    expect(recordProviderFailure("groq", 429, null, now + 2_000)).toBe(60_000);
    expect(providerCooldownRemaining("groq", now + 62_000)).toBe(0);
  });

  it("uses a shorter exponential cooldown for transient server errors", () => {
    const now = 500;
    expect(recordProviderFailure("openrouter", 503, null, now)).toBe(5_000);
    expect(recordProviderFailure("openrouter", 503, null, now + 1)).toBe(10_000);
  });

  it("does not cool down for permanent configuration/auth errors and can clear on recovery", () => {
    expect(recordProviderFailure("gemini", 401, null, 100)).toBe(0);
    expect(providerCooldownRemaining("gemini", 100)).toBe(0);
    recordProviderFailure("gemini", 429, null, 100);
    clearProviderFailure("gemini");
    expect(providerCooldownRemaining("gemini", 100)).toBe(0);
  });

  it("reads a cooldown persisted by another serverless instance", async () => {
    const now = Date.now();
    const store: ProviderCooldownStore = {
      getCooldownUntil: async () => new Date(now + 45_000),
      recordFailure: async () => new Date(now + 60_000),
      clear: async () => undefined,
    };
    expect(await sharedProviderCooldownRemaining("groq", now, store)).toBe(45_000);
  });

  it("persists transient failures and clears the shared cooldown after recovery", async () => {
    const now = Date.now();
    let until: Date | null = null;
    const store: ProviderCooldownStore = {
      getCooldownUntil: async () => until,
      recordFailure: async () => {
        until = new Date(now + 60_000);
        return until;
      },
      clear: async () => { until = null; },
    };
    expect(await recordSharedProviderFailure("groq", 429, "45", now, store)).toBe(60_000);
    expect(await sharedProviderCooldownRemaining("groq", now, store)).toBe(60_000);
    await clearSharedProviderFailure("groq", store);
    expect(await sharedProviderCooldownRemaining("groq", now, store)).toBe(0);
  });
});
