/**
 * Timeline maths shared by the Remotion composition, the render worker and the studio preview.
 * Keep this file free of React, Node and app imports.
 */
export const COMPOSITION_ID = "LumenVideo";
export const FPS = 30;
export const SCENE_TAIL_SECONDS = 0.25;
/** 12 frames = 400ms of overlapping visual transition between scenes. */
export const TRANSITION_FRAMES = 12;

export type VideoFormat = "SHORT" | "LONG_FORM";
export type CaptionWord = { word: string; startMs: number; endMs: number };
export type VideoScene = {
  audioSrc: string | null;
  imageSrc: string | null;
  videoSrc: string | null;
  videoDurationSeconds: number | null;
  durationSeconds: number;
  words: CaptionWord[];
  visualEngine?: "blender" | "manim" | "threejs" | "stock" | "remotion";
  visualPrompt?: string;
  requireWebGL?: boolean;
  narrationText?: string;
  localVisualFallback?: boolean;
};
export type VideoBrand = {
  name: string;
  color: string;
  avatarSrc: string | null;
  cta: string;
};
export type LumenVideoProps = {
  format: VideoFormat;
  scenes: VideoScene[];
  captions: boolean;
  brand?: VideoBrand | null;
};

export const INTRO_FRAMES = 45;
export const OUTRO_FRAMES = 90;

export function dimensionsFor(format: VideoFormat): { width: number; height: number } {
  return format === "SHORT" ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
}

export function sceneFrames(durationSeconds: number): number {
  return Math.max(1, Math.ceil((durationSeconds + SCENE_TAIL_SECONDS) * FPS));
}

export type SceneSlot = {
  from: number;
  durationInFrames: number;
  /** How long this scene visually overlaps the previous scene. Zero for the first scene. */
  transitionInFrames: number;
};

/** Lay scenes out with a short overlap, while preserving a non-overlapping narration timeline. */
export function sceneSlots(scenes: Pick<VideoScene, "durationSeconds">[]): SceneSlot[] {
  const slots: SceneSlot[] = [];
  for (const scene of scenes) {
    const sceneDurationInFrames = sceneFrames(scene.durationSeconds);
    const previous = slots.at(-1);
    const transitionInFrames = previous
      ? Math.min(TRANSITION_FRAMES, Math.max(0, Math.floor((previous.durationInFrames - 1) / 4)), Math.max(0, Math.floor((sceneDurationInFrames - 1) / 4)))
      : 0;
    slots.push({
      from: previous ? previous.from + previous.durationInFrames - transitionInFrames : 0,
      durationInFrames: sceneDurationInFrames + transitionInFrames,
      transitionInFrames,
    });
  }
  return slots;
}

export function totalFrames(scenes: Pick<VideoScene, "durationSeconds">[], brand?: VideoBrand | null): number {
  const slots = sceneSlots(scenes);
  const body = slots.length ? slots[slots.length - 1].from + slots[slots.length - 1].durationInFrames : 0;
  return Math.max(1, body + (brand ? INTRO_FRAMES + OUTRO_FRAMES : 0));
}

export type CaptionPage = { startMs: number; endMs: number; words: CaptionWord[] };

/** Group word timings into short pages, breaking at pauses and sentence ends. */
export function paginateCaptions(words: CaptionWord[], maxWords: number): CaptionPage[] {
  const pages: CaptionPage[] = [];
  let current: CaptionWord[] = [];
  const flush = () => {
    if (!current.length) return;
    pages.push({ startMs: current[0].startMs, endMs: current[current.length - 1].endMs, words: current });
    current = [];
  };
  words.forEach((word, i) => {
    const previous = words[i - 1];
    if (previous && word.startMs - previous.endMs > 600) flush();
    current.push(word);
    if (current.length >= maxWords || /[.!?।]$/.test(word.word)) flush();
  });
  flush();
  return pages.map((page, i) => ({
    ...page,
    endMs: Math.max(page.endMs, Math.min(pages[i + 1]?.startMs ?? page.endMs + 400, page.endMs + 400)),
  }));
}
