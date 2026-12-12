import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  videoProject: { findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  scene: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
}));
const dispatchRenderWorkflow = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("./renderDispatcher", () => ({ dispatchRenderWorkflow }));
const visuals = vi.hoisted(() => ({ generatePollinationsImage: vi.fn(), findStockVisual: vi.fn() }));
vi.mock("./visualFetcher", async (importOriginal) => ({ ...(await importOriginal<object>()), ...visuals }));

import { PipelineError } from "@/lib/errors";
import { assetStatusFor, dispatchCloudRender, generateProjectAssets, regenerateSceneAudio, regenerateSceneVisual, sceneNeedsFill, shouldQueueKokoroVoice, KOKORO_FALLBACK_AFTER_MS } from "./pipeline";

interface FakeScene {
  id: string;
  sceneIndex: number;
  locked: boolean;
  voiceAudioUrl: string | null;
  imageUrl: string | null;
  videoClipUrl: string | null;
  durationSeconds: number;
}

const complete = (sceneIndex: number): FakeScene => ({
  id: `scene_${sceneIndex}`,
  sceneIndex,
  locked: false,
  voiceAudioUrl: "https://cdn/voice.mp3",
  imageUrl: "https://cdn/img.jpg",
  videoClipUrl: null,
  durationSeconds: 4.2,
});

describe("shouldQueueKokoroVoice", () => {
  const now = new Date("2026-12-11T12:00:00.000Z");
  it("queues a fresh English scene for the free Kokoro worker", () => {
    expect(shouldQueueKokoroVoice({ voiceJobStatus: null, voiceJobUpdatedAt: null, voiceJobAttempts: 0 }, now)).toBe(true);
  });
  it("keeps a recent worker claim alive", () => {
    expect(shouldQueueKokoroVoice({ voiceJobStatus: "RUNNING", voiceJobUpdatedAt: new Date(now.getTime() - 60_000), voiceJobAttempts: 1 }, now)).toBe(true);
  });
  it("falls back to Edge TTS when the worker is stale or exhausted", () => {
    expect(shouldQueueKokoroVoice({ voiceJobStatus: "QUEUED", voiceJobUpdatedAt: new Date(now.getTime() - KOKORO_FALLBACK_AFTER_MS - 1), voiceJobAttempts: 0 }, now)).toBe(false);
    expect(shouldQueueKokoroVoice({ voiceJobStatus: "RUNNING", voiceJobUpdatedAt: null, voiceJobAttempts: 1 }, now)).toBe(false);
    expect(shouldQueueKokoroVoice({ voiceJobStatus: "FAILED", voiceJobUpdatedAt: now, voiceJobAttempts: 4 }, now)).toBe(false);
    expect(shouldQueueKokoroVoice({ voiceJobStatus: "DONE", voiceJobUpdatedAt: now, voiceJobAttempts: 1 }, now)).toBe(false);
  });
  it("allows a failed job to retry while attempts remain", () => {
    expect(shouldQueueKokoroVoice({ voiceJobStatus: "FAILED", voiceJobUpdatedAt: now, voiceJobAttempts: 2 }, now)).toBe(true);
  });
});

beforeEach(() => {
  for (const group of Object.values(db)) for (const fn of Object.values(group)) fn.mockReset();
  dispatchRenderWorkflow.mockReset();
});

describe("assetStatusFor", () => {
  it("is ASSETS_READY only when every scene has audio, a visual and a duration", () => {
    expect(assetStatusFor([complete(0), complete(1)])).toBe("ASSETS_READY");
    expect(assetStatusFor([complete(0), { ...complete(1), voiceAudioUrl: null }])).toBe("SCRIPTED");
    expect(assetStatusFor([{ ...complete(0), imageUrl: null, videoClipUrl: "https://cdn/clip.mp4" }])).toBe("ASSETS_READY");
    expect(assetStatusFor([{ ...complete(0), durationSeconds: 0 }])).toBe("SCRIPTED");
    expect(assetStatusFor([])).toBe("SCRIPTED");
  });

  it("accepts a topic-matched local motion visual when image and stock providers are unavailable", () => {
    const local = {
      ...complete(0),
      imageUrl: null,
      narrationText: "Sonic races through the city while Shadow appears behind him.",
      visualPrompt: "A cinematic Sonic chase through a neon city with Shadow in pursuit.",
    };
    expect(assetStatusFor([local])).toBe("ASSETS_READY");
  });

  it("rejects a local motion visual whose brief does not match the narration", () => {
    const unrelated = {
      ...complete(0),
      imageUrl: null,
      narrationText: "Sonic races through the city.",
      visualPrompt: "A quiet ocean sunset with sailboats.",
    };
    expect(assetStatusFor([unrelated])).toBe("SCRIPTED");
  });
});

describe("dispatchCloudRender", () => {
  const project = (status: string, scenes = [complete(0), complete(1)]) => ({ id: "p1", status, scenes });

  it("claims the project atomically, then dispatches the workflow", async () => {
    db.videoProject.findUnique.mockResolvedValue(project("ASSETS_READY"));
    db.videoProject.updateMany.mockResolvedValue({ count: 1 });
    dispatchRenderWorkflow.mockResolvedValue({ workflowUrl: "https://github.com/x" });

    await expect(dispatchCloudRender("p1")).resolves.toEqual({ workflowUrl: "https://github.com/x" });
    const claim = db.videoProject.updateMany.mock.calls[0][0];
    expect(claim.where).toEqual({ id: "p1", status: { in: ["ASSETS_READY", "RENDERED", "FAILED"] } });
    expect(claim.data).toMatchObject({ status: "QUEUED_FOR_RENDER", lastError: null, renderRunId: null });
    expect(dispatchRenderWorkflow).toHaveBeenCalledWith("p1");
  });

  it("names the scenes that still need assets", async () => {
    db.videoProject.findUnique.mockResolvedValue(
      project("ASSETS_READY", [complete(0), { ...complete(1), voiceAudioUrl: null }, { ...complete(2), imageUrl: null }]),
    );
    await expect(dispatchCloudRender("p1")).rejects.toThrow(/Scenes 2, 3 still need/);
    expect(db.videoProject.updateMany).not.toHaveBeenCalled();
  });

  it("refuses projects that are already rendering", async () => {
    db.videoProject.findUnique.mockResolvedValue(project("RENDERING"));
    await expect(dispatchCloudRender("p1")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("does not dispatch twice when another request won the claim", async () => {
    db.videoProject.findUnique.mockResolvedValue(project("ASSETS_READY"));
    db.videoProject.updateMany.mockResolvedValue({ count: 0 });
    await expect(dispatchCloudRender("p1")).rejects.toThrow(/already queued/);
    expect(dispatchRenderWorkflow).not.toHaveBeenCalled();
  });

  it("restores the previous status and records the error when GitHub refuses", async () => {
    db.videoProject.findUnique.mockResolvedValue(project("RENDERED"));
    db.videoProject.updateMany.mockResolvedValue({ count: 1 });
    dispatchRenderWorkflow.mockRejectedValue(new Error("GitHub dispatch failed with 401"));

    await expect(dispatchCloudRender("p1")).rejects.toThrow(/401/);
    expect(db.videoProject.update).toHaveBeenCalledWith({
      where: { id: "p1" },
      data: { status: "RENDERED", lastError: "Render dispatch failed: GitHub dispatch failed with 401" },
    });
  });
});

describe("generateProjectAssets", () => {
  it("leaves a fully rendered project untouched when nothing is missing", async () => {
    db.videoProject.findUnique.mockResolvedValue({ id: "p1", status: "RENDERED", scenes: [complete(0), complete(1)] });
    await expect(generateProjectAssets("p1")).resolves.toMatchObject({ generated: 0, failed: [], status: "RENDERED" });
    expect(db.videoProject.update).not.toHaveBeenCalled();
    expect(db.videoProject.updateMany).not.toHaveBeenCalled();
  });

  it("reports locked scenes that are missing assets instead of regenerating them", async () => {
    db.videoProject.findUnique.mockResolvedValue({
      id: "p1",
      status: "SCRIPTED",
      scenes: [complete(0), { ...complete(1), locked: true, voiceAudioUrl: null }],
    });
    await expect(generateProjectAssets("p1")).resolves.toMatchObject({ generated: 0, skippedLocked: [1] });
    expect(db.scene.findUnique).not.toHaveBeenCalled();
  });
});

describe("scene regeneration guards", () => {
  const scene = (overrides: object, status = "SCRIPTED") => ({
    ...complete(0),
    projectId: "p1",
    narrationText: "Hello",
    project: { id: "p1", status, voice: null, channel: { defaultVoice: "en-US-AriaNeural" } },
    ...overrides,
  });

  it("refuses to touch a locked scene", async () => {
    db.scene.findUnique.mockResolvedValue(scene({ locked: true }));
    await expect(regenerateSceneAudio("scene_0")).rejects.toMatchObject({ code: "LOCKED" });
  });

  it("refuses edits while the project is rendering", async () => {
    db.scene.findUnique.mockResolvedValue(scene({}, "RENDERING"));
    await expect(regenerateSceneAudio("scene_0")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("reports a missing scene", async () => {
    db.scene.findUnique.mockResolvedValue(null);
    await expect(regenerateSceneAudio("nope")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("Pinterest visuals", () => {
  it("queues a search for the worker and drops a still image (videos only)", async () => {
    db.scene.findUnique.mockResolvedValue({
      ...complete(0),
      projectId: "p1",
      narrationText: "Hello",
      stockQuery: "rainy street",
      visualSource: "POLLINATIONS",
      project: { id: "p1", status: "ASSETS_READY", format: "SHORT", channel: {} },
    });
    db.scene.update.mockResolvedValue({});
    db.scene.findMany.mockResolvedValue([]);
    db.videoProject.updateMany.mockResolvedValue({ count: 1 });
    await regenerateSceneVisual("scene_0", { source: "PINTEREST", stockQuery: "neon city" });
    const { data } = db.scene.update.mock.calls[0][0];
    expect(data).toMatchObject({ stockQuery: "neon city", aiClipEngine: "PINTEREST", aiClipStatus: "QUEUED", aiClipPrompt: "neon city" });
    expect(data).toMatchObject({ imageUrl: null });
  });

  it("keeps an existing video while a new search runs", async () => {
    db.scene.findUnique.mockResolvedValue({
      ...complete(0),
      videoClipUrl: "https://cdn/pin.mp4",
      projectId: "p1",
      narrationText: "Hello",
      project: { id: "p1", status: "ASSETS_READY", format: "SHORT", channel: {} },
    });
    db.scene.update.mockResolvedValue({});
    db.scene.findMany.mockResolvedValue([]);
    db.videoProject.updateMany.mockResolvedValue({ count: 1 });
    await regenerateSceneVisual("scene_0", { source: "PINTEREST", stockQuery: "neon city" });
    expect(db.scene.update.mock.calls[0][0].data).not.toHaveProperty("imageUrl");
  });

  it("does not re-run a failed search automatically", async () => {
    db.scene.findUnique.mockResolvedValue({
      ...complete(0),
      imageUrl: null,
      projectId: "p1",
      narrationText: "Hello",
      stockQuery: "rainy street",
      aiClipEngine: "PINTEREST",
      aiClipStatus: "FAILED",
      aiClipError: "No downloadable video Pin found",
      project: { id: "p1", status: "SCRIPTED", format: "SHORT", channel: {} },
    });
    await expect(regenerateSceneVisual("scene_0", { source: "PINTEREST" })).rejects.toThrow(/Pinterest found no video for "rainy street"/);
    expect(db.scene.update).not.toHaveBeenCalled();
  });

  it("treats a scene waiting on Pinterest as needing no visual work", () => {
    const waiting = { ...complete(0), imageUrl: null, aiClipEngine: "PINTEREST", aiClipStatus: "QUEUED" as const };
    expect(sceneNeedsFill(waiting)).toBe(false);
    expect(sceneNeedsFill({ ...waiting, voiceAudioUrl: null })).toBe(true);
    expect(sceneNeedsFill({ ...waiting, aiClipStatus: "FAILED" as const })).toBe(true);
  });
});

describe("Pollinations fallback", () => {
  const scene = {
    ...complete(0),
    imageUrl: null,
    projectId: "p1",
    narrationText: "Hello",
    visualPrompt: "a fox at dawn",
    stockQuery: "fox dawn",
    visualSource: "POLLINATIONS",
    project: { id: "p1", status: "SCRIPTED", format: "SHORT", channel: {} },
  };

  beforeEach(() => {
    db.scene.findUnique.mockResolvedValue(scene);
    db.scene.update.mockResolvedValue({});
    db.scene.findMany.mockResolvedValue([]);
    db.videoProject.updateMany.mockResolvedValue({ count: 1 });
    visuals.generatePollinationsImage.mockRejectedValue(new PipelineError("PROVIDER", "Pollinations returned 402"));
    visuals.findStockVisual.mockResolvedValue({ kind: "photo", url: "https://pexels/p.jpg", previewUrl: "https://pexels/p.jpg" });
  });

  it("prefers real moving Pexels footage over a generated still when available", async () => {
    vi.stubEnv("PEXELS_API_KEY", "key");
    visuals.findStockVisual.mockResolvedValue({
      kind: "video",
      url: "https://pexels/fox-running.mp4",
      previewUrl: "https://pexels/fox-running.jpg",
      width: 1080,
      height: 1920,
      durationSeconds: 8,
      pexelsId: 42,
      pageUrl: "https://pexels.com/video/42",
      credit: "Pexels",
    });
    await regenerateSceneVisual("scene_0");
    expect(visuals.generatePollinationsImage).not.toHaveBeenCalled();
    expect(db.scene.update.mock.calls[0][0].data).toMatchObject({
      visualSource: "PEXELS",
      videoClipUrl: "https://pexels/fox-running.mp4",
      imageUrl: "https://pexels/fox-running.jpg",
      stockQuery: "fox dawn",
    });
    vi.unstubAllEnvs();
  });

  it("uses a Pexels visual when Pollinations refuses an automatic fill", async () => {
    vi.stubEnv("PEXELS_API_KEY", "key");
    await regenerateSceneVisual("scene_0");
    expect(db.scene.update.mock.calls[0][0].data).toMatchObject({ visualSource: "PEXELS", imageUrl: "https://pexels/p.jpg", stockQuery: "fox dawn" });
    vi.unstubAllEnvs();
  });

  it("keeps the Pollinations error without a Pexels key, or when the operator typed a prompt", async () => {
    vi.stubEnv("PEXELS_API_KEY", "");
    await expect(regenerateSceneVisual("scene_0")).rejects.toThrow(/402/);
    vi.stubEnv("PEXELS_API_KEY", "key");
    await expect(regenerateSceneVisual("scene_0", { source: "POLLINATIONS", visualPrompt: "a fox" })).rejects.toThrow(/402/);
    vi.unstubAllEnvs();
  });
});
