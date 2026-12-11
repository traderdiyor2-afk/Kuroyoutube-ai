/**
 * Deterministic scene routing for the render worker.
 * This is a conservative planner, not a vision model: it chooses a specialist only when
 * the narration/prompt clearly calls for it, and records why. No paid provider is contacted.
 */
export type VisualEngine = "blender" | "manim" | "threejs" | "stock" | "remotion";
export type SceneIntent = "explanatory-data" | "spatial-3d" | "physical-object" | "live-action" | "motion-design";

export interface SceneBrief {
  narrationText: string;
  visualPrompt: string;
  stockQuery: string;
  hasMovingClip: boolean;
}

export interface VisualPlan {
  engine: VisualEngine;
  intent: SceneIntent;
  reason: string;
  fallbackOrder: VisualEngine[];
  requiresTopicMatch: true;
}

const GENERIC_QUERY = /^(laptop|computer|technology|business|people|gaming|screen|office|internet|abstract|background|dashboard|stock footage)$/i;
const DATA_TERMS = /\b(statistic|statistics|percentage|percent|chart|graph|timeline|ranking|ranked|comparison|versus|growth|decline|increase|decrease|data|numbers|trend line|steps|process|equation|formula)\b/i;
const SPATIAL_TERMS = /\b(orbit|planet|solar system|map|geography|cross.section|blueprint|mechanism|exploded view|3d model|spatial|architecture|building layout)\b/i;
const OBJECT_TERMS = /\b(product|device|machine|engine|vehicle|robot|object|model|prototype|architecture|sculpture|physical)\b/i;
const LIVE_TERMS = /\b(interview|crowd|stadium|street|concert|reaction|person|people|creator|streamer|event|gameplay|match|tournament|competition|audience)\b/i;

function normalise(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9% ]/g, " ").replace(/\s+/g, " ").trim();
}

export function visualQueryQuality(query: string, visualPrompt: string): { ok: boolean; reason: string; overlap: number } {
  const clean = normalise(query);
  if (!clean || GENERIC_QUERY.test(clean)) return { ok: false, reason: "generic stock query is not topic-specific", overlap: 0 };
  const queryTokens = clean.split(" ").filter((word) => word.length >= 4);
  const promptTokens = new Set(normalise(visualPrompt).split(" ").filter((word) => word.length >= 4));
  const matched = queryTokens.filter((word) => promptTokens.has(word));
  const overlap = queryTokens.length ? matched.length / queryTokens.length : 0;
  if (queryTokens.length >= 2 && overlap === 0) {
    return { ok: false, reason: "stock query shares no meaningful terms with the planned visual", overlap };
  }
  return { ok: true, reason: "query is specific and overlaps the visual brief", overlap };
}

export function planVisualEngine(scene: SceneBrief): VisualPlan {
  const combined = scene.narrationText + " " + scene.visualPrompt;
  if (DATA_TERMS.test(combined)) {
    return {
      engine: "manim",
      intent: "explanatory-data",
      reason: "The beat explains measurable data, a sequence, comparison or timeline.",
      fallbackOrder: ["remotion", "stock"],
      requiresTopicMatch: true,
    };
  }
  if (SPATIAL_TERMS.test(combined)) {
    return {
      engine: "threejs",
      intent: "spatial-3d",
      reason: "The beat needs spatial structure, rotation, mapping or a mechanism view.",
      fallbackOrder: ["blender", "remotion", "stock"],
      requiresTopicMatch: true,
    };
  }
  if (OBJECT_TERMS.test(combined)) {
    return {
      engine: "blender",
      intent: "physical-object",
      reason: "The beat focuses on a physical object suitable for a procedural 3D shot.",
      fallbackOrder: ["threejs", "remotion", "stock"],
      requiresTopicMatch: true,
    };
  }
  if (scene.hasMovingClip || LIVE_TERMS.test(combined)) {
    return {
      engine: "stock",
      intent: "live-action",
      reason: "The beat is best represented by real movement or live-action footage.",
      fallbackOrder: ["remotion", "blender"],
      requiresTopicMatch: true,
    };
  }
  return {
    engine: "remotion",
    intent: "motion-design",
    reason: "No specialist scene type was confidently identified; use the existing motion-design editor.",
    fallbackOrder: ["stock"],
    requiresTopicMatch: true,
  };
}

export function planVideoScenes(scenes: SceneBrief[]): VisualPlan[] {
  return scenes.map(planVisualEngine);
}
