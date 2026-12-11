import { describe, expect, it } from "vitest";
import { runWithMediaFailover, type MediaProvider } from "./media-failover";

describe("runWithMediaFailover", () => {
  it("uses the next free provider when the preferred provider fails", async () => {
    const providers: MediaProvider<string, string>[] = [
      { id: "gpu-a-timeout-case", capability: "video-generation", freeOnly: true,
        health: async () => ({ available: true, free: true }),
        run: async () => { throw new Error("worker unavailable"); } },
      { id: "gpu-b-timeout-case", capability: "video-generation", freeOnly: true,
        health: async () => ({ available: true, free: true }),
        run: async (input) => `ok:${input}` },
    ];
    const result = await runWithMediaFailover("video-generation", providers, "job");
    expect(result.output).toBe("ok:job");
    expect(result.selectedProvider).toBe("gpu-b-timeout-case");
    expect(result.mode).toBe("fallback");
    expect(result.attempts).toHaveLength(2);
  });

  it("never invokes a provider that is not explicitly free-only", async () => {
    let called = false;
    const providers: MediaProvider<string, string>[] = [
      { id: "paid-api-never-call", capability: "render", freeOnly: false,
        health: async () => ({ available: true, free: false }),
        run: async () => { called = true; return "paid"; } },
    ];
    await expect(runWithMediaFailover("render", providers, "job"))
      .rejects.toThrow("No free render provider");
    expect(called).toBe(false);
  });

  it("moves on when a free provider health check hangs", async () => {
    const providers: MediaProvider<string, string>[] = [
      { id: "health-hangs", capability: "render", freeOnly: true, healthTimeoutMs: 5,
        health: () => new Promise(() => undefined),
        run: async () => "must-not-run" },
      { id: "health-ok", capability: "render", freeOnly: true,
        health: async () => ({ available: true, free: true }),
        run: async () => "fallback-render" },
    ];
    const result = await runWithMediaFailover("render", providers, "job");
    expect(result.output).toBe("fallback-render");
    expect(result.selectedProvider).toBe("health-ok");
    expect(result.attempts[0]?.reason).toContain("timed out");
  });

  it("aborts and fails over when a free provider execution hangs", async () => {
    let aborted = false;
    const providers: MediaProvider<string, string>[] = [
      { id: "render-hangs", capability: "render", freeOnly: true, runTimeoutMs: 5,
        health: async () => ({ available: true, free: true }),
        run: async (_input, signal) => {
          if (!signal) throw new Error("AbortSignal is required by this test adapter");
          return new Promise<string>((_resolve, reject) => {
            signal.addEventListener("abort", () => { aborted = true; reject(signal.reason); }, { once: true });
          });
        } },
      { id: "render-backup", capability: "render", freeOnly: true,
        health: async () => ({ available: true, free: true }),
        run: async () => "backup-rendered" },
    ];
    const result = await runWithMediaFailover("render", providers, "job");
    expect(aborted).toBe(true);
    expect(result.output).toBe("backup-rendered");
    expect(result.selectedProvider).toBe("render-backup");
    expect(result.attempts[0]?.reason).toContain("timed out");
  });
});
