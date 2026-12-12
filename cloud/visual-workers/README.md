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


## VRoid and Mixamo character intake

- Create an original character in VRoid Studio and export a VRM file. Keep the source project and its item/model license notes with the asset.
- Install a compatible VRM add-on in Blender (the add-on is not bundled into Blender itself), then import and save a reusable Blender character:
  `blender -b --python cloud/visual-workers/import_character_asset.py -- character.vrm cloud/assets/characters/kuro/kuro.blend`
- Download a Mixamo FBX animation under the applicable Adobe/Mixamo terms, then import it with the same helper:
  `blender -b --python cloud/visual-workers/import_character_asset.py -- run.fbx /tmp/mixamo-action.blend`
- Retarget/bake the imported action onto the target character rig in Blender before rendering. Mixamo skeletons and VRM humanoid rigs are not guaranteed to match automatically; validate bone mapping, root motion, scale and facial animation.
- Do not commit raw commercial assets or model weights unless redistribution is explicitly allowed.

## Optional local Blender MCP bridge

Blender MCP is a local development control plane, not a hosted render engine. Install a trusted Blender MCP implementation separately, connect it only to a local/private MCP client, and grant access only to the project asset directory. Never expose the MCP socket to the public internet or give it unrestricted access to personal files. CI renders remain deterministic through the Blender CLI worker; the MCP bridge is for interactive scene authoring, not a required CI dependency.

## Optional finishing and distributed compute

SheepIt and DaVinci Resolve Free are documented optional stages, not assumed services. Use SheepIt only for compatible Blender frame jobs after checking current project/version support and service terms; keep the local Eevee/CI render as fallback. Use Resolve Free on a desktop for human quality-control and final color/audio work; the automated pipeline continues to assemble with Remotion and FFmpeg.

## KURO AI Director — unified scene routing

The single-script scene planner selects Blender, Three.js, Manim, Wan2GP or ComfyUI per shot based on scene requirements and actual reported availability. It emits an explainable JSON plan and never silently falls back to paid providers.

See [the unified production pipeline](../docs/unified-ai-director-pipeline.md). Run `python cloud/visual-workers/scene_director.py --input scenes.json --output scene-plan.json` from the repository root. Tests run in Cloud CI.

## Character-aware shot rendering and live scene planning

- `blender_character_worker.py` opens a reusable, licensed character `.blend`, validates its mesh/armature, optionally applies a named retargeted/baked action, builds a deterministic stair environment and renders an MP4. It refuses to invent a missing character or missing action.
- `engine_router.py` automatically selects this worker when the Blender scene spec includes `characterBlend`; otherwise it uses the procedural `blender_scene.py` worker.
- `project_director.py` reads a project manifest, probes real local Blender/Manim/FFmpeg/Node/Three.js and optional ComfyUI/Wan2GP health endpoints, then writes an explainable scene plan.
- All helpers are registered in `cloud/config/creative-toolchain.json`; static registry checks run in Cloud CI.

Example: `python3 cloud/visual-workers/project_director.py --project cloud/projects/one-more-step/production.json --output cloud/projects/one-more-step/scene-plan.json`.
