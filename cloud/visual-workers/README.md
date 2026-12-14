# KURO multi-engine visual workers

These are real, executable, free-software worker entry points, not merely a catalogue.
They are intentionally specialist tools: choose the engine that fits the visual beat.

| Engine | Best use | Worker | Runtime requirement |
|---|---|---|---|
| Blender | Topic-specific 3D environments, objects, camera moves, lighting and animated action | `blender_scene.py` | Blender CLI; CPU works, GPU accelerates |
| Manim Community | Timelines, data explanations, diagrams, equations and chart animation | `manim_scene.py` | Python + Manim Community |
| Remotion | Branded motion design, kinetic typography, transitions and final composition | Existing Remotion worker | Node + Chromium |
| FFmpeg | Encoding, audio, captions and emergency render recovery | Existing FFmpeg fallback | FFmpeg |
| Three.js | Procedural real-time 3D scenes for supported spatial beats | `cloud/remotion/ThreeScene.tsx` in the final Remotion composition | Three.js package + WebGL-capable Chromium (SwiftShader fallback may be used) |
| ComfyUI / Wan / LTX | Generative moving footage | Existing optional GPU lane | A reachable free GPU worker and model weights |

## Blender scene specification

A scene JSON contains a descriptive list of objects. Every object has a shape, color, transform and optional motion:

```json
{
  "width": 1080,
  "height": 1920,
  "frames": 180,
  "environmentColor": "#101827",
  "objects": [
    {
      "name": "Topic-specific subject",
      "shape": "sphere",
      "color": "#36A3FF",
      "location": [0, 0, 0],
      "scale": [1.4, 1.4, 1.4],
      "motion": {"from": [0, 0, 0], "to": [1.5, 0, 0.8], "rotationDegrees": 120}
    }
  ],
  "camera": {"location": [7, -11, 6], "rotationDegrees": [62, 0, 32], "dolly": 1.8}
}
```

Run on a worker with Blender installed:

```bash
blender -b --python cloud/visual-workers/blender_scene.py -- scene.json scene.mp4
```

## Manim scene specification

Set `KURO_SCENE_SPEC` to JSON with a specific title and ordered steps, then run:

```bash
KURO_SCENE_SPEC='{"title":"How the event unfolded","steps":["The first signal","The turning point","The final result"]}' manim -ql --format mp4 cloud/visual-workers/manim_scene.py ExplainerScene
```

## Safety and cost policy

- These workers use open-source software and local/runner compute; no paid API is called.
- CPU execution is supported where the engine supports it. A free GPU is an optional accelerator, never a hidden requirement.
- A missing engine must be reported as unavailable; the router must not silently switch to a paid service.
- Do not use a generic procedural object as a fake representation of a real person, game, screenshot or event.
- A worker output is only a scene asset. The existing Remotion timeline remains the final editor and existing FFmpeg path remains the recovery renderer.
- Three.js is active inside the final Remotion/Chromium render, not as a separate Python subprocess. Spatial scenes use real WebGL draw calls; strict CI smoke mode sets `requireWebGL: true` and fails if the browser silently falls back to CSS. The render worker installs EGL/OpenGL/GBM runtime libraries and Chromium can use its software WebGL path when no GPU is exposed.


## Hosted diagnostic endpoint

The Vercel Python project serves `app.py` as a small health/capability API (`/health` and `/engines`). It is not the render machine. Actual Blender, Manim and FFmpeg rendering runs on the GitHub Actions runner; `.github/workflows/render-video.yml` installs those native runtimes before calling the production render worker. Do not expect Blender to be installed in Vercel's Python serverless runtime.
