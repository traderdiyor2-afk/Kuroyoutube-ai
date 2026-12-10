import { describe, expect, it } from "vitest";
import { inspectAudioLevels, inspectVideoFrames, validateAudioLevels, validateVideoFrames } from "./mediaDiagnostics";

describe("mediaDiagnostics", () => {
  it("parses narration levels from FFmpeg volumedetect output", async () => {
    const report = await inspectAudioLevels("voice.mp3", async (args) => {
      expect(args).toContain("volumedetect");
      return "[Parsed_volumedetect] mean_volume: -18.4 dB\n[Parsed_volumedetect] max_volume: -1.2 dB";
    });
    expect(report).toEqual({ meanVolumeDb: -18.4, maxVolumeDb: -1.2 });
    expect(validateAudioLevels(report)).toEqual([]);
  });

  it("rejects silent narration and warns on clipping or very low average level", () => {
    expect(() => validateAudioLevels({ meanVolumeDb: Number.NEGATIVE_INFINITY, maxVolumeDb: Number.NEGATIVE_INFINITY })).toThrow(/silent/);
    expect(validateAudioLevels({ meanVolumeDb: -38, maxVolumeDb: -0.05 })).toHaveLength(2);
  });

  it("fails when FFmpeg cannot provide audio measurements", async () => {
    await expect(inspectAudioLevels("broken.mp3", async () => "no audio stream")).rejects.toThrow(/could not measure/);
  });

  it("parses sustained black and frozen intervals from FFmpeg filters", async () => {
    const report = await inspectVideoFrames("clip.mp4", async (args) => {
      expect(args.join(" ")).toContain("blackdetect=d=2");
      return "black_start:0 black_end:3.2 black_duration:3.2\nfreeze_start:4 freeze_duration:4.5";
    });
    expect(report).toEqual({ blackDurations: [3.2], freezeDurations: [4.5] });
    expect(() => validateVideoFrames(report)).toThrow(/black interval/);
  });

  it("reports possible freezes without rejecting intentional static B-roll", () => {
    expect(validateVideoFrames({ blackDurations: [], freezeDurations: [4.2] })).toHaveLength(1);
    expect(validateVideoFrames({ blackDurations: [], freezeDurations: [] })).toEqual([]);
  });
});
