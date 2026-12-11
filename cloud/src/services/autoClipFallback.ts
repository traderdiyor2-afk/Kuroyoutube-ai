import { randomUUID } from "node:crypto";
import { PipelineError } from "@/lib/errors";
import type { Moment } from "./clipContract";
import type { TimedSegment } from "./videoResearch";

type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonRecord : {};
const text = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const number = (value: unknown, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const id = process.env.AUTOCLIP_CF_ACCESS_CLIENT_ID?.trim();
  const secret = process.env.AUTOCLIP_CF_ACCESS_CLIENT_SECRET?.trim();
  if (id && secret) {
    headers["CF-Access-Client-Id"] = id;
    headers["CF-Access-Client-Secret"] = secret;
  }
  return headers;
}

async function request(base: string, path: string, init: RequestInit = {}): Promise<unknown> {
  const headers = new Headers(authHeaders());
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = record(body).detail;
    throw new Error(`AutoClip ${path} returned ${response.status}: ${String(detail ?? response.statusText).slice(0, 220)}`);
  }
  return body;
}

function wordsToSegments(words: unknown[]): TimedSegment[] {
  return words.flatMap((item) => {
    const word = record(item);
    const start = number(word.start, Number.NaN);
    const end = number(word.end, Number.NaN);
    const value = text(word.text).trim();
    return value && Number.isFinite(start) && Number.isFinite(end) && end > start
      ? [{ start, end, text: value }]
      : [];
  });
}

/**
 * Last-resort, self-hosted clip discovery. AutoClip runs Whisper locally and uses Ollama
 * for highlight selection; no transcript-provider API key is required. The endpoint must
 * be private or protected by Cloudflare Access because upstream AutoClip has no auth.
 */
export async function findMomentsWithAutoClip(input: {
  videoId: string;
  title: string;
  count: number;
  minSeconds: number;
  maxSeconds: number;
  durationSeconds: number | null;
}): Promise<Moment[] | null> {
  const base = process.env.AUTOCLIP_BASE_URL?.trim().replace(/\/+$/, "");
  if (!base) return null;

  // Configure the local Ollama provider on every run so the container-to-container
  // address is correct even when AutoClip was first installed with localhost defaults.
  await request(base, "/api/settings", {
    method: "PUT",
    body: JSON.stringify({
      active_provider: "ollama",
      providers: { ollama: { model: process.env.AUTOCLIP_OLLAMA_MODEL?.trim() || "llama3.2:3b", base_url: process.env.AUTOCLIP_OLLAMA_BASE_URL?.trim() || "http://ollama:11434" } },
    }),
  });
  const url = `https://www.youtube.com/watch?v=${input.videoId}`;
  const source = record(await request(base, "/api/sources/youtube", {
    method: "POST",
    body: JSON.stringify({ url }),
  }));
  const sourceId = text(source.id);
  if (!sourceId) throw new PipelineError("PROVIDER", "AutoClip did not return a source id.");

  const settings = {
    provider: "ollama",
    whisper_model: process.env.AUTOCLIP_WHISPER_MODEL?.trim() || "small",
    min_duration_s: input.minSeconds,
    max_duration_s: input.maxSeconds,
    max_clips: input.count,
    ratio: "9:16",
    caption_style: "bold_pop",
  };
  const job = record(await request(base, "/api/jobs", {
    method: "POST",
    body: JSON.stringify({ source_id: sourceId, settings }),
  }));
  const jobId = text(job.id);
  if (!jobId) throw new PipelineError("PROVIDER", "AutoClip did not return a job id.");

  // Vercel request handlers are time-limited. Keep this fallback bounded; a slow local
  // worker reports a clear timeout rather than holding a serverless invocation indefinitely.
  // Async GitHub worker can wait for full Whisper/Ollama analysis; Vercel callers remain bounded by env.
  const timeoutMs = Math.min(4_200_000, Math.max(10_000, number(process.env.AUTOCLIP_WAIT_MS, 50_000)));
  const deadline = Date.now() + timeoutMs;
  let status = text(job.status, "queued");
  while (Date.now() < deadline && !["done", "failed", "cancelled"].includes(status)) {
    await new Promise((resolve) => setTimeout(resolve, 2_500));
    const current = record(await request(base, `/api/jobs/${encodeURIComponent(jobId)}`));
    status = text(current.status, status);
    if (status === "failed") throw new Error(`AutoClip job failed: ${text(current.error, "unknown error")}`);
  }
  if (status !== "done") throw new Error(`AutoClip job ${jobId} is still ${status}; increase the serverless wait limit or run AutoClip as an asynchronous worker.`);

  const clips = await request(base, `/api/jobs/${encodeURIComponent(jobId)}/clips`);
  if (!Array.isArray(clips)) throw new PipelineError("PROVIDER", "AutoClip returned an invalid clips response.");
  const output: Moment[] = [];
  for (const item of clips) {
    const clip = record(item);
    const start = number(clip.start_s, Number.NaN);
    const end = number(clip.end_s, Number.NaN);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    const words = await request(base, `/api/clips/${encodeURIComponent(text(clip.id))}/words`);
    const segments = wordsToSegments(Array.isArray(words) ? words : []);
    const captions = segments.flatMap((segment) => {
      const parts = segment.text.split(/\s+/).filter(Boolean);
      return parts.length ? [{ start: segment.start, end: segment.end, text: parts.join(" ") }] : [];
    });
    output.push({
      id: randomUUID(),
      start,
      end,
      title: text(clip.title, `Clip at ${Math.floor(start / 60)}:${String(Math.floor(start % 60)).padStart(2, "0")}`).slice(0, 100),
      hook: text(clip.hook),
      reason: text(clip.reason, "Selected by local AutoClip highlight detection."),
      score: Math.max(0, Math.min(100, Math.round(number(clip.score, 70)))),
      focusX: 0.5,
      selected: true,
      status: "pending",
      captions,
      videoUrl: null,
      projectId: null,
      error: null,
    });
  }
  if (!output.length) throw new PipelineError("PROVIDER", "AutoClip finished but returned no usable moments.");
  return output.sort((a, b) => a.start - b.start).slice(0, input.count);
}
