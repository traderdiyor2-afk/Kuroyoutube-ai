import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ scene: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/storage", () => ({ uploadObject: vi.fn() }));
vi.mock("./pipeline", () => ({ refreshAssetStatus: vi.fn() }));

import { agnesEnabled, pollAgnesClips, queueAgnesClip } from "./agnes";

beforeEach(() => {
  vi.stubEnv("AGNES_API_KEY", "a-configured-but-unused-key");
  for (const fn of Object.values(db.scene)) fn.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("free-only Agnes guard", () => {
  it("never enables the paid provider even when its key is configured", () => {
    expect(agnesEnabled()).toBe(false);
  });

  it("rejects a paid video-generation request before reading or changing the scene", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(queueAgnesClip("s1")).rejects.toThrow(/disabled in KURO free-only mode/);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(db.scene.findUnique).not.toHaveBeenCalled();
  });

  it("does not poll paid provider jobs", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(pollAgnesClips()).resolves.toEqual({ finished: 0, failed: 0, running: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(db.scene.findMany).not.toHaveBeenCalled();
  });
});
