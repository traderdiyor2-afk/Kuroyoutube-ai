import type { TimedSegment } from "./videoResearch";

type TimedTranscript = { language: string; segments: TimedSegment[] };
type JsonRecord = Record<string, unknown>;
const record = (value: unknown): JsonRecord => typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonRecord : {};

const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function parseSegments(value: unknown, scale: number): TimedSegment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const row = record(item);
    const start = Number(row.start ?? row.offset);
    const duration = Number(row.duration ?? row.dur);
    const text = typeof row.text === "string" ? row.text.trim() : "";
    if (!text || !Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0) return [];
    return [{ start: start / scale, end: (start + duration) / scale, text }];
  });
}

async function supadata(videoId: string): Promise<TimedTranscript> {
  const key = process.env.SUPADATA_API_KEY?.trim();
  if (!key) throw new Error("SUPADATA_API_KEY is not configured");
  const url = new URL("https://api.supadata.ai/v1/transcript");
  url.searchParams.set("url", videoUrl(videoId));
  // Leave language unset so the provider returns the video's original caption language.
  url.searchParams.set("mode", "native"); // captions only; never trigger paid AI transcription automatically
  // text=false is the default and preserves timestamped chunks.
  let response = await fetch(url, { headers: { "x-api-key": key }, signal: AbortSignal.timeout(20_000) });
  let body = record(await response.json().catch(() => ({})));
  if (response.status === 202 && typeof body.jobId === "string") {
    const jobId = body.jobId;
    for (let attempt = 0; attempt < 5; attempt++) {
      await sleep(2_000);
      response = await fetch(`https://api.supadata.ai/v1/transcript/${encodeURIComponent(jobId)}`, {
        headers: { "x-api-key": key }, signal: AbortSignal.timeout(20_000),
      });
      body = record(await response.json().catch(() => ({})));
      if (response.status !== 202 && body.status !== "queued" && body.status !== "active") break;
    }
  }
  if (!response.ok) throw new Error(`Supadata transcript failed (${response.status}): ${String(record(body.error).title ?? body.message ?? "").slice(0, 180)}`);
  const segments = parseSegments(body?.content, 1000); // Supadata offsets/durations are milliseconds.
  if (!segments.length) throw new Error("Supadata returned no timestamped caption chunks");
  return { language: String(body.lang ?? "en"), segments };
}

async function getYouTubeTranscript(videoId: string): Promise<TimedTranscript> {
  const key = process.env.GETYOUTUBETRANSCRIPT_API_KEY?.trim();
  if (!key) throw new Error("GETYOUTUBETRANSCRIPT_API_KEY is not configured");
  const url = new URL("https://getyoutubetranscript.com/api/v1/transcript");
  url.searchParams.set("v", videoId);
  url.searchParams.set("timestamps", "true");
  let response = await fetch(url, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(20_000),
  });
  let body = record(await response.json().catch(() => ({})));
  const jobId = record(body.job).job_id;
  if (response.status === 202 && typeof jobId === "string") {
    for (let attempt = 0; attempt < 4; attempt++) {
      await sleep(5_000);
      const poll = new URL("https://getyoutubetranscript.com/api/v1/transcript/jobs");
      poll.searchParams.set("id", jobId);
      poll.searchParams.set("timestamps", "true");
      response = await fetch(poll, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) });
      body = record(await response.json().catch(() => ({})));
      if (response.status !== 202 && record(body.job).status !== "running") break;
    }
  }
  if (!response.ok || body.success === false) {
    throw new Error(`GetYouTubeTranscript failed (${response.status}): ${String(record(body.error).message ?? body.message ?? "").slice(0, 180)}`);
  }
  const data = record(body.data ?? body);
  const segments = parseSegments(data?.segments, 1); // start/duration are already seconds.
  if (!segments.length) throw new Error("GetYouTubeTranscript returned no timestamped caption segments");
  return { language: String(data.language_code ?? data.language ?? "en"), segments };
}

/**
 * Paid API fallbacks are opt-in through server-side keys. They request native captions only,
 * never AI-generated transcripts, so exhausted credits simply fail over to the next provider.
 */
export async function getExternalTimedTranscript(videoId: string): Promise<TimedTranscript | null> {
  const providers: Array<[string, () => Promise<TimedTranscript>]> = [
    ["Supadata", () => supadata(videoId)],
    ["GetYouTubeTranscript", () => getYouTubeTranscript(videoId)],
  ];
  const errors: string[] = [];
  for (const [name, run] of providers) {
    try {
      return await run();
    } catch (error) {
      errors.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (errors.length) console.warn("[clip-transcript] all external providers unavailable", errors);
  return null;
}
