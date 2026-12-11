import type { TimedSegment } from "./videoResearch";

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as JsonRecord) : null;
}

function cleanSegments(rows: unknown[], toSeconds: (row: JsonRecord) => { start: number; end: number }, textKey = "text"): TimedSegment[] {
  return rows.flatMap((item) => {
    const row = record(item);
    if (!row || typeof row[textKey] !== "string") return [];
    const text = (row[textKey] as string).replace(/\\s+/g, " ").trim();
    if (!text) return [];
    const { start, end } = toSeconds(row);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];
    return [{ start, end, text }];
  });
}

/** Supadata returns offset and duration in milliseconds. */
export function parseSupadataSegments(payload: unknown): TimedSegment[] {
  const data = record(payload);
  const rows = Array.isArray(data?.content) ? data.content : [];
  return cleanSegments(rows, (row) => ({
    start: Number(row.offset) / 1000,
    end: (Number(row.offset) + Number(row.duration)) / 1000,
  }));
}

/** GetYouTubeTranscript returns segment start/duration in seconds. */
export function parseGetYouTubeTranscriptSegments(payload: unknown): TimedSegment[] {
  const root = record(payload);
  const data = record(root?.data);
  const rows = Array.isArray(data?.segments) ? data.segments : [];
  return cleanSegments(rows, (row) => ({
    start: Number(row.start),
    end: Number(row.start) + Number(row.duration),
  }));
}

async function requestJson(url: URL, headers: Record<string, string>): Promise<unknown> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    // A provider with an exhausted balance or rate limit is skipped; the next provider gets a turn.
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

/**
 * External timed-caption fallbacks for Clip Finder.
 * Priority: Supadata (100 free monthly requests on its basic tier), then GetYouTubeTranscript
 * (metered credits). Missing keys are skipped; 402/429/provider outages move to the next source.
 */
export async function getExternalTimedTranscript(
  videoId: string,
): Promise<{ provider: "supadata" | "getyoutubetranscript"; segments: TimedSegment[] } | null> {
  const failures: string[] = [];

  const supadataKey = process.env.SUPADATA_API_KEY?.trim();
  if (supadataKey) {
    try {
      const url = new URL("https://api.supadata.ai/v1/transcript");
      url.searchParams.set("url", `https://www.youtube.com/watch?v=${videoId}`);
      const payload = await requestJson(url, { "x-api-key": supadataKey });
      const segments = parseSupadataSegments(payload);
      if (segments.length) return { provider: "supadata", segments };
      failures.push("Supadata returned no timestamped segments");
    } catch (error) {
      failures.push(`Supadata: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const getTranscriptKey = process.env.GETYOUTUBETRANSCRIPT_API_KEY?.trim();
  if (getTranscriptKey) {
    try {
      const url = new URL("https://getyoutubetranscript.com/api/v1/transcript");
      url.searchParams.set("v", videoId);
      url.searchParams.set("timestamps", "true");
      url.searchParams.set("mode", "native");
      const payload = await requestJson(url, { Authorization: `Bearer ${getTranscriptKey}` });
      const segments = parseGetYouTubeTranscriptSegments(payload);
      if (segments.length) return { provider: "getyoutubetranscript", segments };
      failures.push("GetYouTubeTranscript returned no timestamped segments");
    } catch (error) {
      failures.push(`GetYouTubeTranscript: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (failures.length) console.warn("[clip-transcript-fallbacks]", failures.join("; "));
  return null;
}
