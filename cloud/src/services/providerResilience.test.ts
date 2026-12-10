import { afterEach, describe, expect, it } from "vitest";
import {
  clearProviderFailure,
  providerCooldownRemaining,
  recordProviderFailure,
  resetProviderCooldowns,
  retryAfterMilliseconds,
} from "./providerResilience";

afterEach(resetProviderCooldowns);

describe("provider resilience", () => {
  it("parses Retry-After seconds and HTTP dates with a safe cap", () => {
    const now = Date.parse("2026-12-10T12:00:00.000Z");
    expect(retryAfterMilliseconds("12", now)).toBe(12_000);
    expect(retryAfterMilliseconds("Wed, 10 Dec 2026 12:00:20 GMT", now)).toBe(20_000);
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
});
