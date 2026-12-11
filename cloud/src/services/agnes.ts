import { AiClipStatus, ProjectStatus, VisualSource } from "@/generated/prisma/enums";
import { requireEnv } from "@/lib/env";
import { PipelineError, errorMessage } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { EDITABLE_STATUSES } from "@/lib/statuses";
import { uploadObject } from "@/lib/storage";
import { refreshAssetStatus } from "./pipeline";
import { clipPromptFor } from "./wan2gp";

const API = "https://apihub.agnes-ai.com";
export const AGNES_TIMEOUT_MS = 30 * 60 * 1000;

/** Agnes is a paid hosted API; it is disabled in KURO free-only mode, even if a key exists. */
export function agnesEnabled(): boolean {
  return false;
}

async function agnesFetch(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${requireEnv("AGNES_API_KEY")}`,
        "Content-Type": "application/json",
        ...init.headers,
      },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (error instanceof PipelineError) throw error;
    throw new PipelineError("PROVIDER", `Agnes request failed: ${errorMessage(error)}`, { cause: error });
  }
  const body = await response.text();
  if (!response.ok) {
    const hint = response.status === 401 || response.status === 403 ? " (check AGNES_API_KEY)" : response.status === 429 ? " (Agnes rate limit reached)" : "";
    throw new PipelineError("PROVIDER", `Agnes returned ${response.status}${hint}: ${body.slice(0, 240)}`);
  }
  try {
    return JSON.parse(body) as Record<string, unknown>;
  } catch {
    throw new PipelineError("PROVIDER", `Agnes returned non-JSON: ${body.slice(0, 160)}`);
  }
}

export async function queueAgnesClip(sceneId: string, prompt?: string) {
  if (!agnesEnabled()) throw new PipelineError("CONFIG", "Agnes paid video generation is disabled in KURO free-only mode.");
  const scene = await prisma.scene.findUnique({
    where: { id: sceneId },
    include: { project: { include: { channel: true } } },
  });
  if (!scene) throw new PipelineError("NOT_FOUND", "Scene not found.");
  if (!EDITABLE_STATUSES.includes(scene.project.status)) {
    throw new PipelineError("CONFLICT", `The project is ${scene.project.status}; scenes can't change now.`);
  }
  if (scene.locked) throw new PipelineError("LOCKED", `Scene ${scene.sceneIndex + 1} is locked.`);
  if (scene.project.channel.flowOnly) throw new PipelineError("CONFLICT", "This channel is Google Flow only.");
  // Agnes supports both image-to-video and text-to-video. Omitting the image field lets
  // autopilot keep working when a separate image provider is unavailable.
  const text = (prompt?.trim() || clipPromptFor(scene, scene.project.channel.defaultVisualPrompt)).slice(0, 1500);
  const isShort = scene.project.format === "SHORT";
  const payload: Record<string, unknown> = {
    model: "agnes-video-2.5-flash",
    prompt: text,
    mode: scene.imageUrl ? "keyframe" : "text",
    seconds: "5",
    size: "720P",
    n: 1,
  };
  // Keyframe mode inherits the input image ratio; Agnes rejects aspect_ratio in that mode.
  // Text mode needs an explicit ratio for the requested video format.
  if (scene.imageUrl) payload.first_frame = scene.imageUrl;
  else payload.aspect_ratio = isShort ? "9:16" : "16:9";
  const data = await agnesFetch("/v1/videos", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const videoId = [data.video_id, data.id, data.task_id].find((value): value is string => typeof value === "string") ?? null;
  if (!videoId) throw new PipelineError("PROVIDER", "Agnes accepted no video task id; the clip was not queued.");
  return prisma.scene.update({
    where: { id: sceneId },
    data: {
      aiClipEngine: "AGNES",
      aiClipRequestId: videoId,
      aiClipStatus: AiClipStatus.RUNNING,
      aiClipPrompt: text,
      aiClipError: null,
      aiClipUpdatedAt: new Date(),
      // The schema's existing hosted-video source is reused; aiClipEngine keeps the exact provider.
      visualSource: VisualSource.MUAPI,
    },
  });
}

async function finishAgnesClip(sceneId: string, projectId: string, url: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new PipelineError("PROVIDER", "Agnes returned a non-HTTPS video URL.");
  const response = await fetch(parsed.toString(), { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new PipelineError("PROVIDER", `Couldn't download the Agnes clip (${response.status}).`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > 50 * 1024 * 1024) {
    throw new PipelineError("PROVIDER", "Agnes video was empty or exceeded the 50 MB storage limit.");
  }
  const stored = await uploadObject(`projects/${projectId}/scenes/${sceneId}/agnes-${Date.now()}.mp4`, bytes, "video/mp4");
  await prisma.scene.update({
    where: { id: sceneId },
    data: {
      videoClipUrl: stored,
      visualSource: VisualSource.MUAPI,
      aiClipEngine: "AGNES",
      aiClipStatus: null,
      aiClipRequestId: null,
      aiClipError: null,
      aiClipUpdatedAt: new Date(),
    },
  });
  await refreshAssetStatus(projectId);
}

export async function pollAgnesClips(projectId?: string, now = new Date()): Promise<{ finished: number; failed: number; running: number }> {
  if (!agnesEnabled()) return { finished: 0, failed: 0, running: 0 };
  const scenes = await prisma.scene.findMany({
    where: {
      aiClipEngine: "AGNES",
      aiClipStatus: AiClipStatus.RUNNING,
      aiClipRequestId: { not: null },
      ...(projectId ? { projectId } : {}),
    },
    select: { id: true, projectId: true, aiClipRequestId: true, aiClipUpdatedAt: true, project: { select: { status: true } } },
    take: 20,
  });
  const tally = { finished: 0, failed: 0, running: 0 };
  for (const scene of scenes) {
    if (scene.project.status === ProjectStatus.PUBLISHED) continue;
    const fail = async (message: string) => {
      tally.failed++;
      await prisma.scene.update({
        where: { id: scene.id },
        data: { aiClipStatus: AiClipStatus.FAILED, aiClipError: message.slice(0, 2000), aiClipUpdatedAt: now },
      });
    };
    try {
      const result = await agnesFetch(`/agnesapi?video_id=${encodeURIComponent(scene.aiClipRequestId!)}&model_name=agnes-video-2.5-flash`);
      const status = String(result.status ?? "").toLowerCase();
      const metadata = result.metadata as Record<string, unknown> | undefined;
      const url =
        (typeof metadata?.url === "string" ? metadata.url : null) ??
        (typeof result.video_url === "string" ? result.video_url : null) ??
        (typeof result.url === "string" ? result.url : null);
      if (["completed", "succeeded", "success", "done"].includes(status)) {
        if (!url) {
          await fail("Agnes completed the task but returned no metadata.url.");
          continue;
        }
        await finishAgnesClip(scene.id, scene.projectId, url);
        tally.finished++;
      } else if (["failed", "error", "canceled", "cancelled"].includes(status)) {
        const error = result.error as Record<string, unknown> | undefined;
        await fail(`Agnes: ${String(error?.message ?? "video generation failed")}`);
      } else if (scene.aiClipUpdatedAt && now.getTime() - scene.aiClipUpdatedAt.getTime() > AGNES_TIMEOUT_MS) {
        await fail("Agnes video generation exceeded 30 minutes.");
      } else {
        tally.running++;
      }
    } catch (error) {
      tally.running++;
      console.error("Agnes poll failed", scene.id, errorMessage(error));
    }
  }
  return tally;
}
