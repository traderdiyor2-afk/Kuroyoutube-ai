import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ scene: { findUnique: vi.fn(), update: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/storage", () => ({ uploadObject: vi.fn(async (path: string) => "https://cdn/" + path) }));
vi.mock("./pipeline", () => ({ refreshAssetStatus: vi.fn() }));

import { freeLlmApiEnabled, generateFreeLlmApiClip } from "./freellmapi";

const SCENE = {
  id: "s1",
  projectId: "p1",
  sceneIndex: 0,
  locked: false,
  imageUrl: "https://cdn/still.jpg",
  visualPrompt: "A cinematic city skyline",
  narrationText: "The city changed overnight.",
  durationSeconds: 6,
  project: { status: "ASSETS_READY", format: "SHORT", channel: { defaultVisualPrompt: null, flowOnly: false } },
};

beforeEach(() => {
  vi.stubEnv("FREELLMAPI_BASE_URL", "https://gateway.example");
  vi.stubEnv("FREELLMAPI_API_KEY", "freellmapi-test");
  vi.stubEnv("FREELLMAPI_VIDEO_MODEL", "auto");
  db.scene.findUnique.mockReset().mockResolvedValue(SCENE);
  db.scene.update.mockReset().mockImplementation(async ({ data }) => ({ ...SCENE, ...data }));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("FreeLLMAPI video fallback", () => {
  it("is disabled until both gateway URL and key are configured", () => {
    expect(freeLlmApiEnabled()).toBe(true);
    vi.stubEnv("FREELLMAPI_API_KEY", "");
    expect(freeLlmApiEnabled()).toBe(false);
  });

  it("requests a vertical MP4, stores it, and clears the scene clip job", async () => {
    const fetchMock = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(async () => new Response(new Uint8Array([0, 0, 0, 24]), {
      status: 200,
      headers: { "content-type": "video/mp4" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    await generateFreeLlmApiClip("s1");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("https://gateway.example/v1/videos/generations");
    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(init.headers).toMatchObject({ Authorization: "Bearer freellmapi-test" });
    expect(JSON.parse(String(init.body))).toMatchObject({
      model: "auto",
      prompt: "A cinematic city skyline. Smooth cinematic camera motion, natural movement, high detail.",
      duration: 6,
      aspect_ratio: "9:16",
      image: "https://cdn/still.jpg",
    });
    const saved = db.scene.update.mock.calls[0][0].data;
    expect(saved).toMatchObject({ aiClipEngine: "FREELLMAPI", aiClipStatus: null });
    expect(String(saved.videoClipUrl)).toContain("freellmapi-");
    expect(String(saved.videoClipUrl).endsWith(".mp4")).toBe(true);
  });

  it("rejects missing configuration and non-video responses", async () => {
    vi.stubEnv("FREELLMAPI_API_KEY", "");
    await expect(generateFreeLlmApiClip("s1")).rejects.toThrow(/Configure FREELLMAPI/);
    vi.stubEnv("FREELLMAPI_API_KEY", "freellmapi-test");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "bad gateway" })));
    await expect(generateFreeLlmApiClip("s1")).rejects.toThrow(/unexpected content type/);
  });
});
