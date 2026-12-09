import { describe, expect, it } from "vitest";
import {
  FPS,
  SCENE_TAIL_SECONDS,
  TRANSITION_FRAMES,
  dimensionsFor,
  paginateCaptions,
  sceneFrames,
  sceneSlots,
  totalFrames,
} from "./timeline";

const w = (word: string, startMs: number, endMs: number) => ({ word, startMs, endMs });

describe("timeline", () => {
  it("adds a short tail to every narration and rounds up to whole frames", () => {
    expect(sceneFrames(2)).toBe(Math.ceil((2 + SCENE_TAIL_SECONDS) * FPS));
    expect(totalFrames([{ durationSeconds: 2 }, { durationSeconds: 1.01 }])).toBe(sceneFrames(2) + sceneFrames(1.01));
    expect(totalFrames([])).toBe(1);
  });

  it("overlaps visuals while keeping each narration on a gap-free timeline", () => {
    const scenes = [{ durationSeconds: 2 }, { durationSeconds: 1 }, { durationSeconds: 3 }];
    const slots = sceneSlots(scenes);
    const firstEnd = sceneFrames(2);
    const secondEnd = firstEnd + sceneFrames(1);

    expect(slots[0]).toEqual({ from: 0, durationInFrames: sceneFrames(2), transitionInFrames: 0 });
    const expectedTransition = Math.min(TRANSITION_FRAMES, Math.floor((sceneFrames(2) - 1) / 4), Math.floor((sceneFrames(1) - 1) / 4));
    expect(slots[1].transitionInFrames).toBe(expectedTransition);
    expect(slots[1].from).toBe(firstEnd - expectedTransition);
    expect(slots[1].durationInFrames).toBe(sceneFrames(1) + expectedTransition);
    // The second narration begins exactly when the first scene's narration slot ends.
    expect(slots[1].from + slots[1].transitionInFrames).toBe(firstEnd);
    expect(slots[2].from + slots[2].transitionInFrames).toBe(secondEnd);
    expect(slots.at(-1)!.from + slots.at(-1)!.durationInFrames).toBe(totalFrames(scenes));
    expect(totalFrames(scenes)).toBe(scenes.reduce((sum, scene) => sum + sceneFrames(scene.durationSeconds), 0));
  });

  it("caps transitions for very short scenes instead of consuming the whole scene", () => {
    const slots = sceneSlots([{ durationSeconds: 0.1 }, { durationSeconds: 0.1 }]);
    expect(slots[1].transitionInFrames).toBeLessThan(sceneFrames(0.1));
    expect(slots[1].from).toBeGreaterThanOrEqual(1);
  });

  it("maps formats to 1080p canvases", () => {
    expect(dimensionsFor("SHORT")).toEqual({ width: 1080, height: 1920 });
    expect(dimensionsFor("LONG_FORM")).toEqual({ width: 1920, height: 1080 });
  });
});

describe("paginateCaptions", () => {
  it("splits on word count, sentence ends and pauses", () => {
    const words = [
      w("One", 0, 200),
      w("two", 250, 400),
      w("three", 450, 600),
      w("four.", 650, 800),
      w("Five", 850, 1000),
      w("six", 2000, 2200),
    ];
    const pages = paginateCaptions(words, 3).map((p) => p.words.map((x) => x.word).join(" "));
    expect(pages).toEqual(["One two three", "four.", "Five", "six"]);
  });

  it("lingers briefly after a page but never overlaps the next one", () => {
    const pages = paginateCaptions([w("a", 0, 100), w("b.", 150, 300), w("c", 400, 500), w("d", 3000, 3100)], 2);
    expect(pages[0].endMs).toBe(400);
    expect(pages[1].endMs).toBe(900);
    expect(pages.at(-1)!.endMs).toBe(3500);
  });
});

describe("channel branding", () => {
  it("adds the intro and outro to the length only when the channel is branded", async () => {
    const { INTRO_FRAMES, OUTRO_FRAMES } = await import("./timeline");
    const scenes = [{ durationSeconds: 2 }];
    expect(totalFrames(scenes, { name: "K", color: "#fff", avatarSrc: null, cta: "x" }) - totalFrames(scenes)).toBe(INTRO_FRAMES + OUTRO_FRAMES);
  });
});
