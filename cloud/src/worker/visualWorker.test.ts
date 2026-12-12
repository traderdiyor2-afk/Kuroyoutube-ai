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
  it("keeps Three.js in the Remotion renderer instead of silently substituting Blender", () => {
    expect(specialistCandidates(plan("threejs", ["blender", "remotion", "stock"]))).toEqual([]);
  });

  it("keeps the primary Manim engine first and then tries Blender", () => {
    expect(specialistCandidates(plan("manim", ["blender", "threejs", "remotion", "stock"]))).toEqual(["manim", "blender"]);
  });

  it("does not turn stock scenes into unrelated 3D specialist scenes", () => {
    expect(specialistCandidates(plan("stock", ["remotion", "blender"]))).toEqual([]);
  });

  it("removes duplicate specialist engines while preserving their order", () => {
    expect(specialistCandidates(plan("blender", ["blender", "manim", "manim"]))).toEqual(["blender", "manim"]);
  });
});
