import { describe, expect, it } from "vitest";
import { buildTopicLockedImagePrompt, planVisualEngine, visualBriefQuality, visualQueryQuality } from "./visualPlanner";

describe("visual engine planning", () => {
  it("routes timeline and statistics explanations to Manim", () => {
    expect(planVisualEngine({
      narrationText: "The percentage increased every year.",
      visualPrompt: "Animated timeline with a rising percentage chart and data labels.",
      stockQuery: "percentage growth chart",
      hasMovingClip: false,
    })).toMatchObject({ engine: "manim", fallbackOrder: ["blender", "threejs", "manim", "remotion", "stock"] });
  });

  it("routes spatial maps and mechanisms to Three.js", () => {
    expect(planVisualEngine({
      narrationText: "The camera moves around the mechanism.",
      visualPrompt: "A cinematic 3D mechanism with interlocking gears and rotating parts.",
      stockQuery: "mechanism rotating gears",
      hasMovingClip: false,
    })).toMatchObject({ engine: "threejs", fallbackOrder: ["blender", "threejs", "remotion", "manim", "stock"] });
  });


  it("routes an explicitly supported planet scene to Three.js", () => {
    expect(planVisualEngine({
      narrationText: "The satellite enters Earth's orbit.",
      visualPrompt: "A cinematic 3D satellite orbiting Earth.",
      stockQuery: "satellite orbit Earth",
      hasMovingClip: false,
    }).engine).toBe("threejs");
  });

  it("does not send unsupported generic 3D prompts to Three.js", () => {
    expect(planVisualEngine({
      narrationText: "This abstract concept changed the discussion.",
      visualPrompt: "A dramatic abstract 3D scene with cinematic lighting.",
      stockQuery: "abstract cinematic concept",
      hasMovingClip: false,
    }).engine).toBe("remotion");
  });

  it("routes physical devices to Blender", () => {
    expect(planVisualEngine({
      narrationText: "The prototype uses a compact engine.",
      visualPrompt: "Cinematic close-up of a physical machine prototype.",
      stockQuery: "machine prototype closeup",
      hasMovingClip: false,
    }).engine).toBe("blender");
  });

  it("prefers moving footage for live-action beats", () => {
    expect(planVisualEngine({
      narrationText: "The crowd reacted as the creator entered the stadium.",
      visualPrompt: "Wide moving shot of a crowd inside a stadium.",
      stockQuery: "stadium crowd reaction",
      hasMovingClip: true,
    }).engine).toBe("stock");
  });

  it("does not invent a specialist when the brief is ambiguous", () => {
    expect(planVisualEngine({
      narrationText: "This changed everything.",
      visualPrompt: "A dramatic close-up in a dark environment.",
      stockQuery: "dramatic closeup",
      hasMovingClip: false,
    }).engine).toBe("remotion");
  });
});

describe("visual query quality gate", () => {
  it("rejects generic stock terms", () => {
    expect(visualQueryQuality("technology", "A Minecraft speedrun world")).toMatchObject({ ok: false });
  });

  it("rejects unrelated stock queries", () => {
    expect(visualQueryQuality("stadium crowd", "A detailed Minecraft speedrun world")).toMatchObject({ ok: false });
  });

  it("accepts topic-specific overlapping queries", () => {
    expect(visualQueryQuality("minecraft speedrun", "Cinematic Minecraft speedrun world with blocky terrain")).toMatchObject({ ok: true });
  });
});

describe("topic-locked image prompts", () => {
  it("anchors the image to the exact narration and bans unrelated generic filler", () => {
    const prompt = buildTopicLockedImagePrompt(
      "Dream's speedrun record was challenged after the latest analysis.",
      "A documentary close-up of the Minecraft speedrun timer and game footage.",
    );
    expect(prompt).toContain("Dream's speedrun record was challenged");
    expect(prompt).toContain("Minecraft speedrun timer");
    expect(prompt).toContain("Do not substitute generic analytics dashboards");
    expect(prompt).toContain("anime characters");
  });

  it("rejects empty narration or visual briefs", () => {
    expect(() => buildTopicLockedImagePrompt("", "Cinematic scene")).toThrow();
    expect(() => buildTopicLockedImagePrompt("Exact beat", " ")).toThrow();
  });
});

describe("narration-to-visual relevance gate", () => {
  it("accepts a visual brief that shares the story subject with narration", () => {
    expect(visualBriefQuality(
      "Dream's Minecraft speedrun record was challenged after the analysis.",
      "Minecraft speedrun gameplay with the record timer under review",
    )).toMatchObject({ ok: true });
  });

  it("rejects unrelated dashboard or streamer filler", () => {
    expect(visualBriefQuality(
      "Dream's Minecraft speedrun record was challenged.",
      "Generic analytics dashboard with random streamer at laptop",
    )).toMatchObject({ ok: false });
  });

  it("rejects explicit generic filler even when one token overlaps narration", () => {
    expect(visualBriefQuality(
      "The creator used a laptop during the Minecraft stream.",
      "Generic analytics dashboard showing a laptop beside the Minecraft stream",
    )).toMatchObject({ ok: false, reason: "visual brief contains unrelated generic filler" });
  });

  it("rejects a visually unrelated scene even when it sounds cinematic", () => {
    expect(visualBriefQuality(
      "A creator's Minecraft speedrun was disqualified.",
      "Cinematic close-up of a city skyline at sunset",
    )).toMatchObject({ ok: false });
  });
});
