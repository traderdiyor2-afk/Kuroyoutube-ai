import { createHash } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { Readable } from "node:stream";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import { dimensionsFor, type LumenVideoProps, type VideoScene } from "../../remotion/timeline";
import type { RenderJob } from "@/services/renderContract";
import { visualBriefQuality, visualQueryQuality } from "@/services/visualPlanner";
import { renderSpecialistScene } from "./visualWorker";
import { validateStillImageQuality } from "./qualityGate";
import { inspectAudioLevels, inspectVideoFrames, validateAudioLevels, validateVideoFrames } from "./mediaDiagnostics";

/**
 * Pull every scene asset onto the runner's disk before rendering. Local files make the render
 * deterministic (no mid-render network flakes) and let us measure clip lengths for looping.
 */

const EXTENSIONS: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "video/mp4": "mp4",
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function downloadFile(
  url: string,
  destWithoutExt: string,
  options: { attempts?: number; timeoutMs?: number; retryDelayMs?: number } = {},
): Promise<string> {
  const attempts = options.attempts ?? 3;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(options.timeoutMs ?? 180_000) });
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
      const ext = EXTENSIONS[type] ?? path.extname(new URL(url).pathname).slice(1) ?? "bin";
      const dest = `${destWithoutExt}.${ext || "bin"}`;
      await pipeline(Readable.fromWeb(res.body as WebReadableStream), createWriteStream(dest));
      if ((await stat(dest)).size === 0) throw new Error("empty file");
      return dest;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep((options.retryDelayMs ?? 1500) * attempt);
    }
  }
  throw new Error(`Download failed for ${url}: ${String(lastError)}`);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

export interface PrepareOptions {
  /** Seconds of a local video file (the worker passes Remotion's getVideoMetadata). */
  measureVideo: (filePath: string) => Promise<number | null>;
  concurrency?: number;
  downloadOptions?: Parameters<typeof downloadFile>[2];
  /** Injectable seams keep asset preparation tests independent of the system FFmpeg binary. */
  inspectAudio?: (filePath: string) => Promise<void>;
  inspectVideo?: (filePath: string) => Promise<void>;
}

/** Download a job's assets into `publicDir` and return composition props that reference them. */
export async function prepareRenderProps(job: RenderJob, publicDir: string, options: PrepareOptions): Promise<LumenVideoProps> {
  await rm(publicDir, { recursive: true, force: true });
  await mkdir(publicDir, { recursive: true });
  const inspectAudio = options.inspectAudio ?? (async (filePath: string) => {
    const warnings = validateAudioLevels(await inspectAudioLevels(filePath));
    warnings.forEach((warning) => console.warn("[media-quality] " + warning + " (" + path.basename(filePath) + ")"));
  });
  const inspectVideo = options.inspectVideo ?? (async (filePath: string) => {
    const warnings = validateVideoFrames(await inspectVideoFrames(filePath));
    warnings.forEach((warning) => console.warn("[media-quality] " + warning + " (" + path.basename(filePath) + ")"));
  });

  const seenVisualHashes = new Map<string, number>();
  const assertVisualNotRepeated = async (filePath: string, sceneIndex: number) => {
    const digest = createHash("sha256").update(await readFile(filePath)).digest("hex");
    const previous = seenVisualHashes.get(digest);
    if (previous !== undefined) {
      throw new Error(`Scene ${sceneIndex + 1} repeats the exact same visual asset as scene ${previous + 1}; refusing a repetitive render.`);
    }
    seenVisualHashes.set(digest, sceneIndex);
  };

  const scenes = await mapLimit(job.scenes, options.concurrency ?? 4, async (scene): Promise<VideoScene> => {
    const plan = scene.visualPlan;
    if (plan) {
      console.info(`[visual-plan] Scene ${scene.sceneIndex + 1}: ${plan.engine} / ${plan.intent} — ${plan.reason}`);
    }
    const briefCheck = plan?.requiresTopicMatch && scene.narrationText && scene.visualPrompt
      ? visualBriefQuality(scene.narrationText, scene.visualPrompt)
      : { ok: true, reason: "no specialist visual brief to validate" };
    if (!briefCheck.ok && (scene.imageUrl || scene.videoClipUrl)) {
      throw new Error(`Scene ${scene.sceneIndex + 1} failed narration-to-visual QA: ${briefCheck.reason}`);
    }
    if (!briefCheck.ok) {
      console.warn(`[visual-plan] Scene ${scene.sceneIndex + 1} brief mismatch; using narration-only motion graphics.`);
    }
    if (plan?.engine === "stock" && (scene.imageUrl || scene.videoClipUrl) && scene.stockQuery && scene.visualPrompt) {
      const queryCheck = visualQueryQuality(scene.stockQuery, scene.visualPrompt);
      if (!queryCheck.ok) {
        throw new Error(`Scene ${scene.sceneIndex + 1} failed visual relevance QA: ${queryCheck.reason} (query: "${scene.stockQuery}")`);
      }
    }
    const prefix = path.join(publicDir, `scene-${String(scene.sceneIndex).padStart(3, "0")}`);
    const audio = await downloadFile(scene.audioUrl, `${prefix}-voice`, options.downloadOptions);
    await inspectAudio(audio);
    let video: string | null = null;
    let image: string | null = null;
    let videoDurationSeconds: number | null = null;
    let videoFailure: unknown = null;

    // Prefer a topic-matched specialist-generated moving scene when its free runtime is installed.
    if (plan && briefCheck.ok && (plan.engine === "blender" || plan.engine === "manim" || plan.engine === "threejs")) {
      const generated = await renderSpecialistScene(scene, publicDir, dimensionsFor(job.format));
      console.info(`[visual-worker] Scene ${scene.sceneIndex + 1}: ${generated.reason}`);
      if (generated.filePath) {
        try {
          video = path.basename(generated.filePath);
          videoDurationSeconds = await options.measureVideo(generated.filePath);
          if (!Number.isFinite(videoDurationSeconds) || videoDurationSeconds === null || videoDurationSeconds <= 0) {
            throw new Error("specialist worker output has no valid duration");
          }
          await inspectVideo(generated.filePath);
          await assertVisualNotRepeated(generated.filePath, scene.sceneIndex);
        } catch (error) {
          videoFailure = error;
          video = null;
          videoDurationSeconds = null;
          await rm(generated.filePath, { force: true });
        }
      }
    }

    // Prefer existing moving footage next; recover with a scene still only when no motion source survives.
    if (!video && scene.videoClipUrl) {
      try {
        video = await downloadFile(scene.videoClipUrl, `${prefix}-clip`, options.downloadOptions);
        videoDurationSeconds = await options.measureVideo(video);
        if (!Number.isFinite(videoDurationSeconds) || videoDurationSeconds === null || videoDurationSeconds <= 0) {
          throw new Error("video clip has no valid duration metadata");
        }
        await inspectVideo(video);
        await assertVisualNotRepeated(video, scene.sceneIndex);
      } catch (error) {
        videoFailure = error;
        video = null;
        videoDurationSeconds = null;
        await rm(`${prefix}-clip.mp4`, { force: true });
        console.warn(`[media-repair] Scene ${scene.sceneIndex + 1} clip rejected; trying still-image fallback: ${String(error)}`);
      }
    }

    if (!video && !image && scene.imageUrl) {
      try {
        image = await downloadFile(scene.imageUrl, `${prefix}-image`, options.downloadOptions);
        const [metadata, stats] = await Promise.all([sharp(image).metadata(), sharp(image).stats()]);
        const channels = stats.channels;
        const meanLuma = channels.length >= 3
          ? 0.2126 * channels[0].mean + 0.7152 * channels[1].mean + 0.0722 * channels[2].mean
          : channels[0]?.mean ?? Number.NaN;
        const luminanceDeviation = channels.length >= 3
          ? 0.2126 * channels[0].stdev + 0.7152 * channels[1].stdev + 0.0722 * channels[2].stdev
          : channels[0]?.stdev ?? Number.NaN;
        validateStillImageQuality({ width: metadata.width ?? 0, height: metadata.height ?? 0, meanLuma, luminanceDeviation });
        await assertVisualNotRepeated(image, scene.sceneIndex);
        if (videoFailure) console.warn(`[media-repair] Scene ${scene.sceneIndex + 1} recovered with its still-image fallback.`);
      } catch (imageError) {
        throw new Error(`Scene ${scene.sceneIndex + 1} failed both its preferred clip and still-image fallback. Clip: ${String(videoFailure ?? "not configured")}; image: ${String(imageError)}`);
      }
    }

    // The local fallback renders narration-led typography, not the unverified visual prompt.
    const localMotionFallback = Boolean(
      !video && !image && plan?.requiresTopicMatch && scene.narrationText?.trim() && scene.visualPrompt?.trim(),
    );
    if (!video && !image && !localMotionFallback) {
      throw new Error(`Scene ${scene.sceneIndex + 1} has no usable visual asset or validated local motion brief.${videoFailure ? ` Clip failure: ${String(videoFailure)}` : ""}`);
    }
    return {
      audioSrc: path.basename(audio),
      imageSrc: image ? path.basename(image) : null,
      videoSrc: video ? path.basename(video) : null,
      videoDurationSeconds,
      durationSeconds: scene.durationSeconds,
      ...(scene.narrationText ? { narrationText: scene.narrationText } : {}),
      ...(plan?.engine === "threejs" || scene.requireWebGL ? { requireWebGL: true } : {}),
      ...(localMotionFallback ? { localVisualFallback: true } : {}),
      words: scene.words,
      ...(plan?.engine ? { visualEngine: briefCheck.ok ? plan.engine : "remotion" } : {}),
      ...(scene.visualPrompt ? { visualPrompt: scene.visualPrompt } : {}),
    };
  });

  // TrendKuro's canonical avatar is the user-approved artwork committed with this renderer.
  // Never fall back to the legacy fox image from the channel's older brand-asset record.
  let avatar: string | null = null;
  if (job.brand?.name === "TrendKuro") {
    const encoded = await readFile(new URL("../../remotion/trendkuro-avatar.jpg.base64", import.meta.url), "utf8");
    avatar = path.join(publicDir, "trendkuro-avatar.jpg");
    await writeFile(avatar, Buffer.from(encoded.trim(), "base64"));
  } else if (job.brand?.avatarUrl) {
    avatar = await downloadFile(job.brand.avatarUrl, path.join(publicDir, "brand-avatar"), options.downloadOptions);
  }
  const brand = job.brand ? {
    name: job.brand.name,
    color: job.brand.color,
    avatarSrc: avatar ? path.basename(avatar) : null,
    cta: job.brand.cta,
  } : null;
  return { format: job.format, captions: job.captions, scenes, brand };
}
