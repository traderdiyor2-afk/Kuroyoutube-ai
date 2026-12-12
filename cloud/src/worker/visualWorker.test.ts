import { describe, expect, it } from "vitest";
import type { RenderJobScene } from "@/services/renderContract";
import { specialistCandidates } from "./visualWorker";

const plan = (engine: NonNullable<RenderJobScene["visualPlan"]>["engine"], fallbackOrder: NonNullable<RenderJobScene["visualPlan"]>["fallbackOrder"]): NonNullable<RenderJobScene["visualPlan"]> => ({
  engine,
  intent: "spatial-3d",
  reason: "test",
  fallbackOrder,
  requiresTopicMatch: true,
});

describe("specialist fallback candidates", () => {
  it("uses Blender when a Three.js scene cannot use the headless WebGL specialist", () => {
    expect(specialistCandidates(plan("threejs", ["blender", "remotion", "stock"]))).toEqual(["blender"]);
  });

  it("keeps the primary Manim engine first and then tries Blender", () => {
    expect(specialistCandidates(plan("manim", ["blender", "threejs", "remotion", "stock"]))).toEqual(["manim", "blender"]);
  });

  it("does not turn stock or Remotion scenes into unrelated 3D specialist scenes", () => {
    expect(specialistCandidates(plan("stock", ["remotion", "blender"]))).toEqual(["blender"]);
  });

  it("removes duplicate specialist engines while preserving their order", () => {
    expect(specialistCandidates(plan("blender", ["blender", "manim", "manim"]))).toEqual(["blender", "manim"]);
  });
});
