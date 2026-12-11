# KURO procedural animation stack

This document defines the optional, zero-paid-cost procedural animation lane for TrendKuro. It extends the existing Remotion/FFmpeg renderer; it does not replace the existing render queue, scheduler, Supabase project state, or YouTube OAuth publisher.

## What each engine owns

| Engine | Best use | Output / integration |
| --- | --- | --- |
| Blender (Python API) | 3D environments, characters, product/technology scenes, camera moves, lighting, simulations | Render image sequence or MP4; feed scene clips into the existing scene asset contract |
| Manim Community | Explanatory mathematics, charts, timelines, diagrams, maps and data-driven motion graphics | Render scene clips; use as a scene visual/video asset |
| Three.js | Browser/WebGL 3D scenes, interactive visualizations, animated objects and camera paths | Render through a controlled browser capture or Remotion composition; do not treat a web canvas as an MP4 until captured |
| Remotion | Branded compositions, kinetic typography, captions, transitions, overlays and assembling heterogeneous clips | Primary final composition |
| FFmpeg | Encoding, muxing, normalization, diagnostics and emergency render recovery | Final MP4 and quality checks |
| ComfyUI / Wan2GP | Generative moving footage when a genuinely free GPU worker is online | Scene video clips; optional, never required for the baseline render |

## Production rules

1. **Keep the baseline GPU-free.** Remotion + FFmpeg on the existing GitHub Actions runner remains the dependable baseline. Blender/Manim/Three.js are optional visual producers, not prerequisites for every render.
2. **No paid APIs, subscriptions, credits, or rented GPUs.** A provider/worker must declare `freeOnly: true`. If its free quota is exhausted or its worker is offline, skip it and use the next eligible lane.
3. **No hidden cloud spend.** Do not enable paid hosted rendering, paid model endpoints, or paid fallback services. Do not create a cloud GPU instance automatically.
4. **Do not add another scheduler or YouTube uploader.** These engines only produce scene visuals. The existing pipeline owns project state, dispatch, final quality gates and publishing.
5. **No slideshow as the default.** Prefer actual licensed stock footage, generated moving footage, or procedural animation where suitable. Still artwork with camera motion is a last-resort fallback or a deliberate editorial choice, not a substitute for every scene.
6. **License check every asset.** Verify software, model, font, texture, HDRI, character, motion-capture and stock-media licenses for the intended commercial YouTube use. A free download is not automatically commercially reusable.
7. **Never auto-publish a degraded recovery render.** Existing manual-review behavior for FFmpeg emergency fallback remains in force.

## Worker contract

Each optional producer should be an isolated worker/adapter with the following responsibilities:
- Accept a project/scene ID, validated scene prompt or deterministic scene specification, target aspect ratio, duration, output dimensions and a signed upload destination.
- Check that the local executable and required assets exist before claiming work. Do not claim a scene if the worker cannot complete it.
- Generate into a temporary directory, enforce a per-job time limit, validate the resulting MP4 with FFprobe, and upload only a successful artifact using the existing signed-storage mechanism.
- Return a structured result: engine ID, engine version, duration, dimensions, codec, file size, license/source metadata, render time, and QA outcome.
- Honor cancellation/timeouts and clean temporary files. A worker that cannot honor cancellation must not be registered as a failover adapter.
- Never receive YouTube OAuth credentials and never publish.

Suggested adapter IDs: `blender-python`, `manim-community`, `threejs-capture`, `remotion-render`, `ffmpeg-recovery`, `wan2gp-colab`.

## Execution details

### Blender

Use the official Blender executable in background mode and a Python scene script, for example:

```bash
blender -b --python scene.py -- --input scene.json --output /tmp/scene.mp4
```

The Python script should build the scene from a constrained JSON schema, set camera/lighting/materials, animate objects with keyframes, and render to a temporary output. Pin the Blender version and use only commercially cleared assets. Blender is not installed in the Vercel web runtime. A dedicated free worker or explicitly invoked GitHub Actions job is required; GitHub-hosted runner availability and render time must be tested before making it a production default.

### Manim Community

Use a version-pinned Manim Community environment and a Python scene file:

```bash
manim -ql --format=mp4 scene.py SceneName
```

Use Manim for explanatory sequences, not as the main photorealistic footage generator. Render quality can be raised only when runner time permits. The worker must report its actual quality preset and duration.

### Three.js

Use a deterministic scene specification and pinned Three.js dependencies. Render through a headless browser with fixed viewport, frame rate, seed and camera path, then capture frames and encode them with FFmpeg or compose them in Remotion. A single screenshot or static WebGL canvas is not a video render.

### Remotion and FFmpeg

Remotion remains the primary composition engine for animated captions, kinetic typography, transitions, branded graphics and combining scene clips. FFmpeg remains the encoding/diagnostic and emergency recovery tool. Procedural clips should enter the same scene asset contract as other video clips so the final renderer does not need to know how they were made.

## Rollout gates

Do not mark an engine production-ready until all of these are true:
- Open-source license and commercial asset-license review recorded.
- Reproducible, pinned installation and version check.
- No paid API key or paid compute requirement.
- A real moving-scene sample rendered (not just a still frame).
- 9:16 and 16:9 output tests pass.
- Audio/caption synchronization and FFprobe/quality-gate tests pass.
- Timeout, cancellation, quota/offline and failover tests pass.
- The adapter is registered in the production media pipeline and observed in a real test job.

**Current status:** This document records the integration design. Blender, Manim and Three.js are not yet registered production workers. The existing Remotion/FFmpeg path remains the only verified code-render baseline; Wan2GP/ComfyUI requires an online, configured free GPU worker. Do not describe the optional engines as active until the rollout gates above pass.