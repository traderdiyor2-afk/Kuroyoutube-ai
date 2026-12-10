import { describe, expect, it } from "vitest";
import { validateRenderedMedia, type RenderedMediaMetadata } from "./qualityGate";

const valid: RenderedMediaMetadata = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationInSeconds: 57.1,
  codec: "h264",
  audioCodec: "aac",
};
const expected = { width: 1080, height: 1920, fps: 30, durationSeconds: 57.1 };

describe("validateRenderedMedia", () => {
  it("accepts a complete H.264 MP4 with narration", () => {
    expect(() => validateRenderedMedia(valid, expected)).not.toThrow();
  });

  it("rejects a wrong canvas", () => {
    expect(() => validateRenderedMedia({ ...valid, width: 1920 }, expected)).toThrow(/unexpected dimensions/);
  });

  it("rejects missing audio", () => {
    expect(() => validateRenderedMedia({ ...valid, audioCodec: null }, expected)).toThrow(/no audio track/);
  });

  it("rejects a truncated or incomplete duration", () => {
    expect(() => validateRenderedMedia({ ...valid, durationInSeconds: 4 }, expected)).toThrow(/differs from the timeline/);
    expect(() => validateRenderedMedia({ ...valid, durationInSeconds: null }, expected)).toThrow(/no valid duration/);
  });

  it("rejects unexpected encoding and frame rate", () => {
    expect(() => validateRenderedMedia({ ...valid, codec: "vp9" }, expected)).toThrow(/expected h264/);
    expect(() => validateRenderedMedia({ ...valid, fps: 25 }, expected)).toThrow(/frame rate/);
  });
});
