import { describe, expect, it } from "vitest";
import { parseGetYouTubeTranscriptSegments, parseSupadataSegments } from "./clipTranscriptProviders";

describe("external transcript provider adapters", () => {
  it("converts Supadata millisecond offsets into timed seconds", () => {
    expect(parseSupadataSegments({
      lang: "en",
      content: [{ text: "A useful hook.", offset: 1250, duration: 1800, lang: "en" }],
    })).toEqual([{ start: 1.25, end: 3.05, text: "A useful hook." }]);
  });

  it("converts GetYouTubeTranscript second-based segments", () => {
    expect(parseGetYouTubeTranscriptSegments({
      success: true,
      data: { segments: [{ text: "The payoff.", start: 7.5, duration: 2.25 }] },
    })).toEqual([{ start: 7.5, end: 9.75, text: "The payoff." }]);
  });

  it("drops malformed or empty caption segments", () => {
    expect(parseSupadataSegments({ content: [
      { text: " ", offset: 0, duration: 1000 },
      { text: "missing timing", offset: "bad", duration: 1000 },
    ] })).toEqual([]);
  });
});
