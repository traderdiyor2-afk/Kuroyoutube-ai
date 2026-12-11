import { describe, expect, it } from "vitest";
import { runWithMediaFailover, type MediaProvider } from "./media-failover";

describe("runWithMediaFailover", () => {
  it("uses the next free provider when the preferred provider fails", async () => {
    const providers: MediaProvider<string, string>[] = [
      { id: "gpu-a", capability: "video-generation", freeOnly: true,
        health: async () => ({ available: true, free: true }),
        run: async () => { throw new Error("worker unavailable"); } },
      { id: "gpu-b", capability: "video-generation", freeOnly: true,
        health: async () => ({ available: true, free: true }),
        run: async (input) => `ok:${input}` },
    ];
    const result = await runWithMediaFailover("video-generation", providers, "job");
    expect(result.output).toBe("ok:job");
    expect(result.selectedProvider).toBe("gpu-b");
    expect(result.mode).toBe("fallback");
    expect(result.attempts).toHaveLength(2);
  });

  it("never invokes a provider that is not explicitly free-only", async () => {
    let called = false;
    const providers: MediaProvider<string, string>[] = [
      { id: "paid-api", capability: "render", freeOnly: false,
        health: async () => ({ available: true, free: false }),
        run: async () => { called = true; return "paid"; } },
    ];
    await expect(runWithMediaFailover("render", providers, "job"))
      .rejects.toThrow("No free render provider");
    expect(called).toBe(false);
  });
});
