import { planVisualEngine, type SceneBrief, type VisualEngine, type VisualPlan } from "./visualPlanner";

export type CreativeTool =
  | "blender" | "blender-mcp" | "blender-python-bridge"
  | "vroid-studio" | "mixamo" | "manim" | "threejs"
  | "remotion" | "ffmpeg" | "comfyui" | "wan2gp" | "ltx-video"
  | "google-flow" | "sheepit" | "davinci-resolve";

export interface CreativeCapabilities {
  blender: boolean;
  blenderMcp: boolean;
  blenderPythonBridge: boolean;
  manim: boolean;
  threejs: boolean;
  stock: boolean;
}

export interface CreativeShotPlan {
  primary: VisualEngine;
  fallback: VisualEngine[];
  intent: VisualPlan["intent"];
  reason: string;
  controlPath: "mcp" | "python-bridge" | "unavailable" | "native";
  characterWorkflow: {
    authoring: "vroid-studio" | "existing-character-assets" | "none";
    motion: "mixamo" | "existing-animation" | "none";
    required: false;
  };
  finalComposer: "remotion";
  finalizer: "ffmpeg";
  requiresTopicMatch: true;
}

const enabled = (value: string | undefined) => value === "1" || value?.toLowerCase() === "true";

/** Runtime capabilities are opt-in: never assume Blender, MCP, or a paid GPU exists. */
export function readCreativeCapabilities(env: Record<string, string | undefined> = process.env): CreativeCapabilities {
  const blenderMcp = enabled(env.KURO_BLENDER_MCP_ENABLED);
  const blenderPythonBridge = enabled(env.KURO_BLENDER_BRIDGE_ENABLED);
  return {
    blender: blenderMcp || blenderPythonBridge,
    blenderMcp,
    blenderPythonBridge,
    manim: enabled(env.KURO_MANIM_ENABLED),
    threejs: true,
    stock: true,
  };
}

/**
 * KURO's director plan for one shot. Lumen remains the visual director/compositor.
 * VRoid and Mixamo are optional offline asset-authoring tools, never runtime blockers.
 */
export function planCreativeShot(
  scene: SceneBrief,
  capabilities: CreativeCapabilities = readCreativeCapabilities(),
): CreativeShotPlan {
  const initial = planVisualEngine(scene);
  let primary = initial.engine;
  let reason = initial.reason;
  let controlPath: CreativeShotPlan["controlPath"] = "native";

  if (primary === "blender") {
    if (capabilities.blenderMcp) controlPath = "mcp";
    else if (capabilities.blenderPythonBridge) controlPath = "python-bridge";
    else {
      primary = "remotion";
      reason += " Blender is not configured; use the local Lumen composition fallback.";
      controlPath = "unavailable";
    }
  } else if (primary === "manim" && !capabilities.manim) {
    primary = "remotion";
    reason += " Manim worker is not configured; use Lumen's native explanatory motion graphics.";
  } else if (primary === "threejs" && !capabilities.threejs) {
    primary = "remotion";
    reason += " Three.js is unavailable; use Lumen's native 2D spatial fallback.";
  } else if (primary === "stock" && !capabilities.stock) {
    primary = "remotion";
    reason += " Stock media is unavailable; use topic-locked Lumen motion design.";
  }

  const fallback = [...new Set([...(primary === initial.engine ? [] : [initial.engine]), ...initial.fallbackOrder, "remotion" as const])]
    .filter((engine) => engine !== primary);

  return {
    primary,
    fallback,
    intent: initial.intent,
    reason,
    controlPath,
    characterWorkflow: {
      authoring: /\b(character|person|hero|sage|wanderer|thinker)\b/i.test(scene.visualPrompt)
        ? "vroid-studio"
        : "none",
      motion: /\b(walk(?:s|ing|ed)?|run(?:s|ning)?|gesture(?:s|d|ing)?|dance(?:s|d|ing)?|fight(?:s|ing)?|animat(?:e|es|ed|ing)|movement)\b/i.test(scene.visualPrompt)
        ? "mixamo"
        : "none",
      required: false,
    },
    finalComposer: "remotion",
    finalizer: "ffmpeg",
    requiresTopicMatch: true,
  };
}
