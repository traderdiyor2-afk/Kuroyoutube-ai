import { describe, expect, it } from "vitest";
import { AGNES_QUEUE_FULL_COOLDOWN_MS, agnesQueueCooldownUntil, isAgnesQueueFullError } from "./agnesResilience";

describe("Agnes queue resilience", () => {
  it("recognizes the explicit queue-full response", () => {
    expect(isAgnesQueueFullError('Agnes returned 503: {"code":"video_queue_full"}')).toBe(true);
    expect(isAgnesQueueFullError("Agnes returned 503: temporary upstream failure")).toBe(false);
    expect(isAgnesQueueFullError("Agnes returned 429")).toBe(false);
  });

  it("pauses a saturated provider for six hours", () => {
    const now = new Date("2026-12-11T08:00:00.000Z");
    expect(agnesQueueCooldownUntil(now).toISOString()).toBe("2026-12-11T14:00:00.000Z");
    expect(AGNES_QUEUE_FULL_COOLDOWN_MS).toBe(6 * 60 * 60 * 1000);
  });
});
