import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { LumenVideoProps } from "../../remotion/timeline";
import { FPS, SCENE_TAIL_SECONDS, dimensionsFor, paginateCaptions } from "../../remotion/timeline";
import { planEncoding } from "./encoding";

const execFileAsync = promisify(execFile);

export type FfmpegRunner = (args: string[], signal?: AbortSignal) => Promise<void>;

async function systemFfmpeg(args: string[], signal?: AbortSignal): Promise<void> {
  await execFileAsync("ffmpeg", args, {
    timeout: 30 * 60_000,
    maxBuffer: 8 * 1024 * 1024,
    ...(signal ? { signal } : {}),
  });
}

function srtTime(milliseconds: number): string {
  const ms = Math.max(0, Math.floor(milliseconds));
  const hours = Math.floor(ms / 3_600_000);
  const minutes = Math.floor((ms % 3_600_000) / 60_000);
  const seconds = Math.floor((ms % 60_000) / 1000);
  const remainder = ms % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(remainder).padStart(3, "0")}`;
}

function srtText(props: LumenVideoProps): string {
  const entries: string[] = [];
  let offsetMs = 0;
  let index = 1;
  for (const scene of props.scenes) {
    for (const page of paginateCaptions(scene.words, 5)) {
      const text = page.words.map((word) => word.word.replace(/[\r\n]/g, " ")).join(" ");
      if (text.trim()) {
        entries.push(`${index++}\n${srtTime(offsetMs + page.startMs)} --> ${srtTime(offsetMs + page.endMs)}\n${text}\n`);
      }
    }
    offsetMs += (scene.durationSeconds + SCENE_TAIL_SECONDS) * 1000;
  }
  return entries.join("\n");
}

function escapeFilterPath(value: string): string {
  return value.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

function quoteConcatPath(value: string): string {
  return value.replace(/'/g, "'\\''");
}

export interface FfmpegFallbackResult {
  durationSeconds: number;
  width: number;
  height: number;
  fps: number;
  notes: string[];
}

/**
 * Emergency free renderer. It preserves scene order, narration, source visuals and
 * timed captions, but intentionally omits Remotion-only transitions and branded intro/outro.
 * Its output must be reviewed before auto-publishing.
 */
export async function renderWithFfmpegFallback(
  props: LumenVideoProps,
  publicDir: string,
  outputPath: string,
  maxBytes: number,
  runner: FfmpegRunner = systemFfmpeg,
  signal?: AbortSignal,
): Promise<FfmpegFallbackResult> {
  if (!props.scenes.length) throw new Error("FFmpeg fallback cannot render an empty scene list.");
  const { width, height } = dimensionsFor(props.format);
  const durationSeconds = props.scenes.reduce((sum, scene) => sum + scene.durationSeconds + SCENE_TAIL_SECONDS, 0);
  const encoding = planEncoding(durationSeconds, maxBytes, props.format);
  const workDir = await import("node:fs/promises").then(({ mkdtemp }) => mkdtemp(path.join(os.tmpdir(), "kuro-ffmpeg-")));
  await mkdir(path.dirname(outputPath), { recursive: true });

  try {
    const segments: string[] = [];
    for (let index = 0; index < props.scenes.length; index++) {
      if (signal?.aborted) throw signal.reason ?? new Error("FFmpeg fallback was cancelled");
      const scene = props.scenes[index];
      const visualName = scene.videoSrc ?? scene.imageSrc;
      if (!visualName || !scene.audioSrc) throw new Error(`Scene ${index + 1} is missing a visual or narration file.`);
      const visualPath = path.join(publicDir, visualName);
      const audioPath = path.join(publicDir, scene.audioSrc);
      const segmentPath = path.join(workDir, `segment-${String(index).padStart(4, "0")}.mp4`);
      const segmentDuration = scene.durationSeconds + SCENE_TAIL_SECONDS;
      const args = ["-y", "-hide_banner", "-loglevel", "error"];
      if (scene.videoSrc) args.push("-stream_loop", "-1", "-i", visualPath);
      else args.push("-loop", "1", "-framerate", String(FPS), "-t", String(segmentDuration), "-i", visualPath);
      args.push("-i", audioPath,
        "-vf", `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=${FPS},format=yuv420p`,
        "-af", `aresample=48000,apad,atrim=duration=${segmentDuration}`,
        "-t", String(segmentDuration),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
        "-maxrate", encoding.encodingMaxRate, "-bufsize", encoding.encodingBufferSize,
        "-c:a", "aac", "-b:a", encoding.audioBitrate, "-ar", "48000",
        "-movflags", "+faststart", segmentPath);
      await runner(args, signal);
      segments.push(segmentPath);
    }

    const concatPath = path.join(workDir, "concat.txt");
    await writeFile(concatPath, segments.map((segment) => `file '${quoteConcatPath(segment)}'`).join("\n") + "\n");
    const joinedPath = path.join(workDir, "joined.mp4");
    await runner(["-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", concatPath, "-c", "copy", joinedPath], signal);

    if (props.captions) {
      const subtitlePath = path.join(workDir, "captions.srt");
      await writeFile(subtitlePath, srtText(props), "utf8");
      const subtitles = `subtitles='${escapeFilterPath(subtitlePath)}':force_style='FontName=Arial,FontSize=22,Outline=2,Shadow=1,Alignment=2,MarginV=100'`;
      await runner([
        "-y", "-hide_banner", "-loglevel", "error", "-i", joinedPath,
        "-vf", subtitles, "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-maxrate", encoding.encodingMaxRate, "-bufsize", encoding.encodingBufferSize,
        "-c:a", "copy", "-movflags", "+faststart", outputPath,
      ], signal);
    } else {
      await runner(["-y", "-hide_banner", "-loglevel", "error", "-i", joinedPath, "-c", "copy", outputPath], signal);
    }

    return {
      durationSeconds,
      width,
      height,
      fps: FPS,
      notes: ["FFmpeg emergency renderer used", "Remotion transitions and branded intro/outro were omitted", "Manual review required before YouTube publishing"],
    };
  } finally {
    await import("node:fs/promises").then(({ rm }) => rm(workDir, { recursive: true, force: true }));
  }
}
