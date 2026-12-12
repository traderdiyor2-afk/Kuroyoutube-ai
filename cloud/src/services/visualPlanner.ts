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
const SPATIAL_TERMS = /\b(orbit|planet|earth|moon|solar system|satellite|mechanism|interlocking gears|architecture|building layout|skyscraper|geographic map|world map|country map)\b/i;
const OBJECT_TERMS = /\b(machine|engine|vehicle|car|truck|bus|motor|gear|mechanism|prototype)\b/i;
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

/** Build a topic-locked image prompt so generators cannot default to unrelated generic filler. */
export function buildTopicLockedImagePrompt(narrationText: string, visualPrompt: string): string {
  const narration = narrationText.replace(/\s+/g, " ").trim().slice(0, 420);
  const visual = visualPrompt.replace(/\s+/g, " ").trim().slice(0, 520);
  if (!narration || !visual) throw new Error("A topic-specific narration and visual brief are required.");
  return [
    visual,
    `The exact story beat to depict is: "${narration}".`,
    "Make the named game, creator, event, place, object, or action the unmistakable main subject.",
    "Do not substitute generic analytics dashboards, random streamers, unrelated people, laptops, abstract technology, anime characters, or stock-looking filler unless the narration explicitly names them.",
    "No invented logos, fake headlines, UI text, or watermarks. One coherent cinematic documentary frame, directly relevant to this exact beat.",
  ].join(" ");
}


const STOP_WORDS = new Set(["about","after","again","also","been","before","being","between","could","from","have","into","just","more","most","other","over","said","same","some","than","that","their","there","these","they","this","through","today","very","were","what","when","where","which","while","with","would","your","scene","shot","cinematic","documentary","closeup","close","wide","frame","footage","visual"]);
const GENERIC_VISUAL = /\b(analytics dashboard|generic dashboard|random streamer|unrelated people|abstract technology|anime character|stock footage|office laptop)\b/i;

function meaningfulTokens(value: string): Set<string> {
  return new Set(normalise(value).split(" ").filter((word) => word.length >= 4 && !STOP_WORDS.has(word)));
}

/**
 * Text-only fail-closed relevance guard. It does NOT inspect image pixels or understand
 * image semantics; it prevents empty/generic briefs and obvious narration/brief mismatches.
 */
export function visualBriefQuality(narrationText: string, visualPrompt: string): { ok: boolean; reason: string; overlap: number } {
  const narration = meaningfulTokens(narrationText);
  const visual = meaningfulTokens(visualPrompt);
  if (!narrationText.trim() || !visualPrompt.trim() || visual.size === 0) {
    return { ok: false, reason: "narration or visual brief is empty/generic", overlap: 0 };
  }
  if (GENERIC_VISUAL.test(visualPrompt) && !GENERIC_VISUAL.test(narrationText)) {
    return { ok: false, reason: "visual brief contains unrelated generic filler", overlap: 0 };
  }
  const shared = [...visual].filter((token) => narration.has(token));
  const overlap = shared.length / Math.max(1, Math.min(narration.size, 6));
  if (shared.length === 0) {
    return { ok: false, reason: "visual brief shares no meaningful subject terms with narration", overlap };
  }
  return { ok: true, reason: "visual brief shares meaningful topic terms with narration", overlap };
}

export function planVisualEngine(scene: SceneBrief): VisualPlan {
  const combined = scene.narrationText + " " + scene.visualPrompt;
  if (DATA_TERMS.test(combined)) {
    return {
      engine: "manim",
      intent: "explanatory-data",
      reason: "The beat explains measurable data, a sequence, comparison or timeline.",
      fallbackOrder: ["blender", "threejs", "remotion", "stock"],
      requiresTopicMatch: true,
    };
  }
  if (SPATIAL_TERMS.test(combined)) {
    return {
      engine: "threejs",
      intent: "spatial-3d",
      reason: "The beat needs spatial structure, rotation, mapping or a mechanism view.",
      fallbackOrder: ["blender", "threejs", "manim", "remotion", "stock"],
      requiresTopicMatch: true,
    };
  }
  if (OBJECT_TERMS.test(combined)) {
    return {
      engine: "blender",
      intent: "physical-object",
      reason: "The beat focuses on a physical object suitable for a procedural 3D shot.",
      fallbackOrder: ["blender", "threejs", "remotion", "manim", "stock"],
      requiresTopicMatch: true,
    };
  }
  if (scene.hasMovingClip || LIVE_TERMS.test(combined)) {
    return {
      engine: "stock",
      intent: "live-action",
      reason: "The beat is best represented by real movement or live-action footage.",
      fallbackOrder: ["remotion", "blender", "threejs", "manim", "stock"],
      requiresTopicMatch: true,
    };
  }
  return {
    engine: "remotion",
    intent: "motion-design",
    reason: "No specialist scene type was confidently identified; use the existing motion-design editor.",
    fallbackOrder: ["blender", "manim", "threejs", "stock"],
    requiresTopicMatch: true,
  };
}

export function planVideoScenes(scenes: SceneBrief[]): VisualPlan[] {
  return scenes.map(planVisualEngine);
}
