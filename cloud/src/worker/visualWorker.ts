import { spawn } from "node:child_process";
import { writeFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { RenderJobScene } from "@/services/renderContract";

export interface SpecialistWorkerResult {
  filePath: string | null;
  engine: "blender" | "manim" | "threejs" | null;
  reason: string;
}

function sentences(value: string): string[] {
  return value.split(/(?<=[.!?])\s+|;\s+/).map((part) => part.trim()).filter(Boolean).slice(0, 6);
}

function blenderSpec(scene: RenderJobScene, width: number, height: number) {
  const text = `${scene.visualPrompt ?? ""} ${scene.narrationText ?? ""}`.toLowerCase();
  const objects: Array<Record<string, unknown>> = [];
  if (/planet|earth|moon|orb|sphere/.test(text)) {
    objects.push({ name: "Primary celestial body", shape: "sphere", color: "#2878D0", location: [0, 0, 0], scale: [1.5, 1.5, 1.5], motion: { from: [0, 0, 0], to: [0.35, 0, 0.3], rotationDegrees: 90 } });
    if (/orbit|ring|satellite/.test(text)) objects.push({ name: "Orbital path", shape: "torus", color: "#E9B44C", location: [0, 0, 0], scale: [2.4, 2.4, 0.08], motion: { from: [0, 0, 0], to: [0, 0, 0.25], rotationDegrees: 35 } });
  } else if (/vehicle|car|truck|bus/.test(text)) {
    objects.push({ name: "Vehicle body", shape: "cube", color: "#2878D0", location: [0, 0, 0], scale: [2.0, 0.65, 0.55], motion: { from: [-0.5, 0, 0], to: [0.8, 0, 0.1], rotationDegrees: 0 } });
    for (const x of [-1.25, 1.25]) objects.push({ name: "Vehicle wheel", shape: "cylinder", color: "#252A34", location: [x, 0, -0.65], scale: [0.48, 0.48, 0.22], rotation: [Math.PI / 2, 0, 0], motion: { from: [x, 0, -0.65], to: [x, 0, -0.65], rotationDegrees: 180 } });
  } else if (/building|architecture|tower|skyscraper/.test(text)) {
    objects.push({ name: "Main structure", shape: "cube", color: "#2878D0", location: [0, 0, 0], scale: [0.9, 0.9, 2.2], motion: { from: [0, 0, 0], to: [0, 0, 0.25], rotationDegrees: 8 } });
    objects.push({ name: "Side structure", shape: "cube", color: "#E9B44C", location: [1.5, 0.4, -0.3], scale: [0.55, 0.55, 1.4], motion: { from: [1.5, 0.4, -0.3], to: [1.5, 0.4, 0], rotationDegrees: 4 } });
  } else if (/machine|engine|motor|gear|mechanism/.test(text)) {
    objects.push({ name: "Machine housing", shape: "cube", color: "#2878D0", location: [0, 0, 0], scale: [1.35, 0.8, 0.8], motion: { from: [0, 0, 0], to: [0.15, 0, 0.1], rotationDegrees: 12 } });
    objects.push({ name: "Rotating mechanism", shape: "torus", color: "#E9B44C", location: [0, -0.85, 0.1], scale: [0.72, 0.72, 0.16], motion: { from: [0, -0.85, 0.1], to: [0, -0.85, 0.1], rotationDegrees: 300 } });
  }
  if (!objects.length) return null;
  return {
    width, height, fps: 30, frames: Math.max(48, Math.min(180, Math.ceil(scene.durationSeconds * 30))),
    environmentColor: "#101827", objects,
    camera: { location: [7, -11, 6], rotationDegrees: [62, 0, 32], dolly: 1.8 },
  };
}

function run(command: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "ignore" });
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`Worker timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`Worker exited with code ${code}`));
    });
  });
}

/** Blender and Manim are subprocess specialists; Three.js renders directly in the Remotion Chromium composition. */
export function specialistCandidates(plan: NonNullable<RenderJobScene["visualPlan"]>): Array<"blender" | "manim"> {
  if (plan.engine !== "blender" && plan.engine !== "manim") return [];
  return [...new Set([plan.engine, ...plan.fallbackOrder])]
    .filter((engine): engine is "blender" | "manim" => engine === "blender" || engine === "manim");
}

/**
 * Try the selected specialist and its declared free specialist fallbacks in order.
 * Three.js is deliberately not routed through Blender: it draws in Remotion/Chromium so CI can verify real WebGL.
 * A failed specialist never blocks the existing stock/Remotion scene path.
 */
export async function renderSpecialistScene(
  scene: RenderJobScene,
  publicDir: string,
  dimensions: { width: number; height: number },
): Promise<SpecialistWorkerResult> {
  const plan = scene.visualPlan;
  if (!plan) return { filePath: null, engine: null, reason: "No visual plan was attached to this scene." };
  const candidates = specialistCandidates(plan);
  if (!candidates.length) {
    return { filePath: null, engine: null, reason: `No executable specialist in plan (primary: ${plan.engine}); Remotion/stock remains available.` };
  }

  const router = path.resolve(process.cwd(), "visual-workers/engine_router.py");
  const failures: string[] = [];
  for (const engine of candidates) {
    const suffix = `scene-${String(scene.sceneIndex).padStart(3, "0")}-${engine}`;
    const output = path.join(publicDir, `${suffix}.mp4`);
    const specPath = path.join(publicDir, `${suffix}.json`);
    const spec = engine === "blender"
      ? blenderSpec(scene, dimensions.width, dimensions.height)
      : {
          title: (scene.visualPrompt || scene.narrationText || "Explainer").slice(0, 72),
          steps: sentences(scene.narrationText || scene.visualPrompt || "").map((line) => line.slice(0, 88)),
          width: dimensions.width,
          height: dimensions.height,
        };

    if (!spec || (engine === "manim" && !("steps" in spec)) || ("objects" in spec && !spec.objects.length)) {
      failures.push(`${engine}: scene brief is not structured for this worker`);
      continue;
    }

    try {
      await writeFile(specPath, JSON.stringify(spec), "utf8");
      await run("python3", [router, "--engine", engine, "--spec", specPath, "--output", output], 8 * 60 * 1000);
      const info = await stat(output);
      if (!info.size) throw new Error("Worker output is empty.");
      return { filePath: output, engine, reason: `${engine} specialist produced a non-empty MP4.` };
    } catch (error) {
      failures.push(`${engine}: ${String(error)}`);
      await rm(output, { force: true });
    } finally {
      await rm(specPath, { force: true });
    }
  }

  return {
    filePath: null,
    engine: null,
    reason: `All executable specialists failed; free Remotion/stock lane remains available. ${failures.join(" | ").slice(0, 1200)}`,
  };
}
