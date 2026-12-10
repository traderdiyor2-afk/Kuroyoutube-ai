import { AiClipStatus, ProjectStatus } from "@/generated/prisma/enums";
import { optionalEnv, requireEnv } from "@/lib/env";
import { PipelineError, errorMessage } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { EDITABLE_STATUSES } from "@/lib/statuses";
import { uploadObject } from "@/lib/storage";
import { refreshAssetStatus } from "./pipeline";
import { clipPromptFor } from "./wan2gp";

/**
 * FreeLLMAPI is an optional OpenAI-compatible media gateway. Its /v1/videos/generations
 * endpoint returns MP4 bytes and can route to Pollinations or Hugging Face/Fal.
 * The gateway is self-hosted: configure its reachable URL and API key in Vercel.
 */
export function freeLlmApiEnabled(): boolean {
  return Boolean(optionalEnv("FREELLMAPI_BASE_URL") && optionalEnv("FREELLMAPI_API_KEY"));
}

export async function generateFreeLlmApiClip(sceneId: string, prompt?: string) {
  if (!freeLlmApiEnabled()) {
    throw new PipelineError("CONFIG", "Configure FREELLMAPI_BASE_URL and FREELLMAPI_API_KEY to enable FreeLLMAPI.");
  }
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

  const base = requireEnv("FREELLMAPI_BASE_URL").replace(/\/+$/, "");
  const parsed = new URL(base);
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost" && parsed.hostname !== "127.0.0.1") {
    throw new PipelineError("CONFIG", "FREELLMAPI_BASE_URL must use HTTPS outside localhost.");
  }
  const text = (prompt?.trim() || clipPromptFor(scene, scene.project.channel.defaultVisualPrompt)).slice(0, 4000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 300_000);
  let response: Response;
  try {
    response = await fetch(`${base}/v1/videos/generations`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${requireEnv("FREELLMAPI_API_KEY")}`,
        "Content-Type": "application/json",
        Accept: "video/mp4",
      },
      body: JSON.stringify({
        model: optionalEnv("FREELLMAPI_VIDEO_MODEL", "auto"),
        prompt: text,
        duration: Math.max(5, Math.min(10, Math.ceil(scene.durationSeconds))),
        aspect_ratio: scene.project.format === "SHORT" ? "9:16" : "16:9",
        ...(scene.imageUrl ? { image: scene.imageUrl } : {}),
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new PipelineError("PROVIDER", `FreeLLMAPI request failed: ${errorMessage(error)}`, { cause: error });
  } finally {
    clearTimeout(timeout);
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 240);
    throw new PipelineError("PROVIDER", `FreeLLMAPI returned ${response.status}: ${detail}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("video/") && !contentType.includes("application/octet-stream")) {
    throw new PipelineError("PROVIDER", `FreeLLMAPI returned unexpected content type: ${contentType || "missing"}.`);
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > 50 * 1024 * 1024) {
    throw new PipelineError("PROVIDER", "FreeLLMAPI returned an empty video or a file larger than the 50 MB storage limit.");
  }
  const stored = await uploadObject(
    `projects/${scene.projectId}/scenes/${scene.id}/freellmapi-${Date.now()}.mp4`,
    bytes,
    "video/mp4",
  );
  await prisma.scene.update({
    where: { id: scene.id },
    data: {
      videoClipUrl: stored,
      aiClipEngine: "FREELLMAPI",
      aiClipStatus: null,
      aiClipRequestId: null,
      aiClipError: null,
      aiClipPrompt: text,
      aiClipUpdatedAt: new Date(),
    },
  });
  await refreshAssetStatus(scene.projectId);
  return stored;
}
