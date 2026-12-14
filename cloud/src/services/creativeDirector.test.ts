import { describe, expect, it } from "vitest";
import { planCreativeShot, readCreativeCapabilities } from "./creativeDirector";
import type { SceneBrief } from "./visualPlanner";

const objectScene: SceneBrief = {
  narrationText: "The prototype uses a compact engine.",
  visualPrompt: "Cinematic close-up of a physical machine prototype.",
  stockQuery: "machine prototype closeup",
  hasMovingClip: false,
};

describe("KURO creative director", () => {
  it("uses Blender only when an actual control path is configured", () => {
    const plan = planCreativeShot(objectScene, {
      blender: false, blenderMcp: false, blenderPythonBridge: false,
      manim: false, threejs: true, stock: true,
    });
    expect(plan.primary).toBe("remotion");
    expect(plan.controlPath).toBe("unavailable");
    expect(plan.finalComposer).toBe("remotion");
    expect(plan.finalizer).toBe("ffmpeg");
  });

  it("prefers Blender MCP when configured", () => {
    const plan = planCreativeShot(objectScene, {
      blender: true, blenderMcp: true, blenderPythonBridge: true,
      manim: false, threejs: true, stock: true,
    });
    expect(plan.primary).toBe("blender");
    expect(plan.controlPath).toBe("mcp");
  });

  it("uses Python bridge when MCP is not configured", () => {
    const plan = planCreativeShot(objectScene, {
      blender: true, blenderMcp: false, blenderPythonBridge: true,
      manim: false, threejs: true, stock: true,
    });
    expect(plan.primary).toBe("blender");
    expect(plan.controlPath).toBe("python-bridge");
  });

  it("falls back to Lumen when Manim is unavailable", () => {
    const plan = planCreativeShot({
      narrationText: "The percentage increased every year.",
      visualPrompt: "Animated timeline with a rising percentage chart and data labels.",
      stockQuery: "percentage growth chart",
      hasMovingClip: false,
    }, {
      blender: false, blenderMcp: false, blenderPythonBridge: false,
      manim: false, threejs: true, stock: true,
    });
    expect(plan.primary).toBe("remotion");
    expect(plan.finalComposer).toBe("remotion");
  });

  it("keeps VRoid and Mixamo as optional authoring tools, not render blockers", () => {
    const plan = planCreativeShot({
      ...objectScene,
      visualPrompt: "A sage character walks forward and gestures while speaking.",
    }, {
      blender: false, blenderMcp: false, blenderPythonBridge: false,
      manim: false, threejs: true, stock: true,
    });
    expect(plan.characterWorkflow).toEqual({
      authoring: "vroid-studio", motion: "mixamo", required: false,
    });
    expect(plan.primary).toBe("remotion");
  });

  it("keeps all optional integrations disabled unless explicitly enabled", () => {
    expect(readCreativeCapabilities({})).toMatchObject({
      blender: false, blenderMcp: false, blenderPythonBridge: false, manim: false,
    });
  });
});
