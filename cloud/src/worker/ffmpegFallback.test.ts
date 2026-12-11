import { describe, expect, it, vi } from "vitest";
import type { LumenVideoProps } from "../../remotion/timeline";
import { renderWithFfmpegFallback, type FfmpegRunner } from "./ffmpegFallback";

const props: LumenVideoProps = {
  format: "SHORT",
  captions: true,
  brand: { name: "TrendKuro", color: "#111111", avatarSrc: "avatar.jpg", cta: "Follow for more" },
  scenes: [{
    audioSrc: "scene-001-voice.mp3",
    imageSrc: "scene-001-image.jpg",
    videoSrc: null,
    videoDurationSeconds: null,
    durationSeconds: 4,
    words: [
      { word: "TrendKuro", startMs: 0, endMs: 500 },
      { word: "test", startMs: 520, endMs: 900 },
    ],
  }],
};

describe("renderWithFfmpegFallback", () => {
  it("builds a portrait scene, joins it and burns timed captions", async () => {
    const calls: string[][] = [];
    const runner: FfmpegRunner = async (args) => { calls.push(args); };
    const result = await renderWithFfmpegFallback(props, "/tmp/kuro-public", "/tmp/kuro-out.mp4", 50_000_000, runner);

    expect(result).toMatchObject({
      width: 1080,
      height: 1920,
      fps: 30,
      durationSeconds: 4.25,
    });
    expect(result.notes.join(" ")).toMatch(/manual review/i);
    expect(calls).toHaveLength(3);
    expect(calls[0]).toContain("-loop");
    expect(calls[0].join(" ")).toContain("1080:1920");
    expect(calls[1]).toContain("concat");
    expect(calls[2].join(" ")).toContain("subtitles=");
    expect(calls[2]).toContain("/tmp/kuro-out.mp4");
  });

  it("refuses a scene without narration or a visual", async () => {
    const runner = vi.fn<FfmpegRunner>(async () => undefined);
    const broken = { ...props, scenes: [{ ...props.scenes[0], audioSrc: null, imageSrc: null }] } as unknown as LumenVideoProps;
    await expect(renderWithFfmpegFallback(broken, "/tmp/kuro-public", "/tmp/kuro-out.mp4", 50_000_000, runner))
      .rejects.toThrow(/missing a visual or narration/);
    expect(runner).not.toHaveBeenCalled();
  });
});
