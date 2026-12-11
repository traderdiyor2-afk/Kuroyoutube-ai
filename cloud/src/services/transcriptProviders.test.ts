import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchTimedTranscriptFallback, parseSupadataTimedTranscript, parseTranscriptApiTimedTranscript } from "./transcriptProviders";

describe("timed transcript provider adapters", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("parses Supadata millisecond offsets into seconds", () => {
    expect(parseSupadataTimedTranscript({ lang: "en", content: [{ text: "Hello", offset: 1250, duration: 2000 }] }))
      .toEqual({ language: "en", segments: [{ start: 1.25, end: 3.25, text: "Hello" }] });
  });

  it("parses TranscriptAPI second-based segments", () => {
    expect(parseTranscriptApiTimedTranscript({ language: "en", transcript: [{ text: "Hello", start: 1.5, duration: 2 }] }))
      .toEqual({ language: "en", segments: [{ start: 1.5, end: 3.5, text: "Hello" }] });
  });

  it("skips an exhausted Supadata account and uses TranscriptAPI", async () => {
    vi.stubEnv("SUPADATA_API_KEY", "supadata-test");
    vi.stubEnv("TRANSCRIPTAPI_API_KEY", "transcriptapi-test");
    vi.stubEnv("TRANSCRIPT_PROVIDER_ORDER", "supadata,transcriptapi");
    const fetch = vi.fn()
      .mockResolvedValueOnce(new Response("", { status: 402 }))
      .mockResolvedValueOnce(Response.json({ language: "en", transcript: [{ text: "Fallback", start: 0, duration: 2 }] }));
    vi.stubGlobal("fetch", fetch);
    await expect(fetchTimedTranscriptFallback("dQw4w9WgXcQ")).resolves.toEqual({
      language: "en", segments: [{ start: 0, end: 2, text: "Fallback" }],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("returns null when no provider key is configured", async () => {
    vi.stubEnv("SUPADATA_API_KEY", "");
    vi.stubEnv("TRANSCRIPTAPI_API_KEY", "");
    await expect(fetchTimedTranscriptFallback("dQw4w9WgXcQ")).resolves.toBeNull();
  });
});
