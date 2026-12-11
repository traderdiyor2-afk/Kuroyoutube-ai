import type { TimedSegment } from "./videoResearch";

type ProviderTranscript = { language: string; segments: TimedSegment[] };

const videoUrl = (videoId: string) => `https://www.youtube.com/watch?v=${videoId}`;
const timeout = (ms: number) => AbortSignal.timeout(ms);

function asSegments(items: unknown, units: "seconds" | "milliseconds"): TimedSegment[] {
  if (!Array.isArray(items)) return [];
  const out: TimedSegment[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const text = typeof item.text === "string" ? item.text.trim() : "";
    const startRaw = item.start ?? item.offset;
    const durationRaw = item.duration ?? item.dur;
    const start = Number(startRaw);
    const duration = Number(durationRaw);
    if (!text || !Number.isFinite(start) || !Number.isFinite(duration) || duration <= 0) continue;
    const divisor = units === "milliseconds" ? 1000 : 1;
    out.push({ start: start / divisor, end: (start + duration) / divisor, text });
  }
  return out.sort((a, b) => a.start - b.start);
}

export function parseSupadataTimedTranscript(payload: unknown): ProviderTranscript | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as Record<string, unknown>;
  const segments = asSegments(data.content, "milliseconds");
  if (!segments.length) return null;
  return { language: typeof data.lang === "string" ? data.lang : "auto", segments };
}

export function parseTranscriptApiTimedTranscript(payload: unknown): ProviderTranscript | null {
  if (!payload || typeof payload !== "object") return null;
  const data = payload as Record<string, unknown>;
  const segments = asSegments(data.transcript ?? data.content, "seconds");
  if (!segments.length) return null;
  return { language: typeof data.language === "string" ? data.language : "auto", segments };
}

async function supadata(videoId: string, apiKey: string): Promise<ProviderTranscript | null> {
  const params = new URLSearchParams({ url: videoUrl(videoId), mode: "native", text: "false" });
  const headers = { "x-api-key": apiKey };
  let response = await fetch(`https://api.supadata.ai/v1/transcript?${params}`, { headers, signal: timeout(20_000) });
  if (response.status === 202) {
    const job = (await response.json()) as { jobId?: string };
    if (!job.jobId) return null;
    // The provider can hand off longer videos to a job. Poll briefly; another provider is
    // still attempted if this job is slow, unavailable, or the account has run out of credits.
    for (let attempt = 0; attempt < 12; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      response = await fetch(`https://api.supadata.ai/v1/transcript/${encodeURIComponent(job.jobId)}`, { headers, signal: timeout(10_000) });
      if (response.status === 202) continue;
      if (!response.ok) return null;
      const result = await response.json();
      const parsed = parseSupadataTimedTranscript(result);
      if (parsed) return parsed;
      const status = (result as { status?: string })?.status;
      if (status === "failed") return null;
    }
    return null;
  }
  if (!response.ok) return null; // Includes 401, 402 (credits), 403 and 429; try next provider.
  return parseSupadataTimedTranscript(await response.json());
}

async function transcriptApi(videoId: string, apiKey: string): Promise<ProviderTranscript | null> {
  const params = new URLSearchParams({ video_url: videoUrl(videoId) });
  const response = await fetch(`https://transcriptapi.com/api/v2/youtube/transcript?${params}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
    signal: timeout(20_000),
  });
  if (!response.ok) return null; // Includes 402 (credits) and 429; try next provider.
  return parseTranscriptApiTimedTranscript(await response.json());
}

/** Try configured transcript services in order. Never requests AI generation from Supadata. */
export async function fetchTimedTranscriptFallback(videoId: string): Promise<ProviderTranscript | null> {
  const providers = (process.env.TRANSCRIPT_PROVIDER_ORDER || "supadata,transcriptapi")
    .split(",").map((name) => name.trim().toLowerCase()).filter(Boolean);
  for (const provider of providers) {
    try {
      if (provider === "supadata" && process.env.SUPADATA_API_KEY) {
        const result = await supadata(videoId, process.env.SUPADATA_API_KEY);
        if (result?.segments.length) return result;
      } else if (provider === "transcriptapi" && process.env.TRANSCRIPTAPI_API_KEY) {
        const result = await transcriptApi(videoId, process.env.TRANSCRIPTAPI_API_KEY);
        if (result?.segments.length) return result;
      }
    } catch (error) {
      // Quota exhaustion, provider outages and network errors must not block later providers.
      console.warn(`[clip-transcript] ${provider} failed; trying the next source:`, error);
    }
  }
  return null;
}
