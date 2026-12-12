# KURO anime toolchain — free-first integration map

This document defines how the free tiers of the requested tools fit into KURO's Blender + Manim + Three.js production pipeline. It deliberately separates **usable now**, **asset hand-off**, and **optional local/cloud services**. A tool is not considered live merely because its setup is documented.

## Production flow

1. **Character and motion assets (artist/asset intake):** VRoid Studio exports an original character as .vrm. Convert/import the VRM into Blender with a compatible VRM add-on, then keep the rig and materials in a reusable .blend asset. Mixamo supplies FBX character animations; retarget them to the Blender rig and bake the action before rendering.
2. **Scene construction and AI assistance:** Blender remains the source of truth for 3D scenes. Blender MCP is an optional local MCP bridge for agent-driven scene edits; it must only listen on localhost/private network and use a restricted/safe configuration.
3. **Procedural motion and effects:** Blender Eevee handles real-time 3D shots; Manim handles typography, diagrams and stylized 2D effects; Three.js handles web-native 3D effects/portals/particles. Render each scene to a standard intermediate (H.264 MP4 or PNG sequence) and assemble in Remotion.
4. **Generative frames/video (optional GPU worker):** ComfyUI is an external local GPU service. AnimateDiff is an optional ComfyUI workflow/model family for short motion; it is not a guaranteed free cloud GPU. Use it for concept shots, backgrounds and controlled image-to-video where available. Keep Wan/LTX workflows as alternatives.
5. **Distributed rendering (optional):** SheepIt may be used for Blender frame jobs when the scene and Blender version are compatible. It is a community render farm, so queue time and available capacity are not guaranteed. Do not make the main CI pipeline depend on it.
6. **Finishing (optional desktop stage):** DaVinci Resolve Free is for final manual review, color, sound mix and delivery when a desktop editor is available. It is not a required headless GitHub Actions dependency.

## Tool status and integration boundary

| Tool | Free option | KURO integration role | Automation status |
|---|---|---|---|
| VRoid Studio | Free desktop app | Create original anime characters; export VRM | Asset creation/import hand-off; not headless |
| Mixamo | Free with Adobe ID | Character motion clips, FBX | Asset download/retarget hand-off; not a server API |
| Blender MCP | Community projects | AI control of Blender scene creation/editing | Optional local MCP bridge; not hosted in Vercel |
| Manim Community | Open source | Text, motion graphics, effects | Existing CI render stage |
| Three.js | MIT | Real-time 3D graphics/effects | Existing code/render stage |
| ComfyUI | Open source | Local GPU workflow runner | Existing separate-worker architecture; GPU availability external |
| AnimateDiff | Open-source code; checkpoint/model licenses vary | Optional motion-generation workflow inside ComfyUI | Not enabled by default; requires compatible GPU/models/nodes |
| Blender Eevee | Included with Blender | Fast raster 3D rendering | Existing CI render stage |
| SheepIt | Free community render farm | Optional distributed Blender frames | Manual/optional; no guaranteed slot or ETA |
| DaVinci Resolve Free | Free desktop edition | Final edit, color and audio review | Optional manual finishing; not CI renderer |

## Recommended defaults for speed and reliability

- Use Eevee for previews and most stylized anime shots; reserve heavier rendering for shots that visibly benefit.
- Reuse rigged character assets and Mixamo/hand-keyed actions rather than rebuilding the character each shot.
- Use Three.js for portal, particles, camera overlays and effects that are cheaper to generate procedurally.
- Use Manim only for typography/graphic sequences; avoid rendering full 3D scenes in Manim.
- Generate at 720x1280/24fps for drafts, then upscale/final-render only after timing and composition pass.
- Use ComfyUI/AnimateDiff only when a GPU worker is online and the chosen model checkpoint's license is acceptable for the intended publication.
- Use SheepIt only as an optional queue for compatible Blender jobs; keep local/CI Eevee render as fallback.
- Resolve is an optional finishing station; Remotion/FFmpeg remain the automatic final assembly path.

## Asset intake conventions

Place approved source assets under:
- `cloud/assets/characters/<character-id>/character.vrm`
- `cloud/assets/characters/<character-id>/character.blend`
- `cloud/assets/characters/<character-id>/motions/*.fbx`
- `cloud/assets/comfyui/workflows/*.json`
- `cloud/assets/comfyui/models/README.md` (model locations and license notes only; do not commit large weights)

Do not commit model weights, downloaded Mixamo FBX, or third-party VRM assets unless the license explicitly permits redistribution. Keep a small `LICENSES.md` beside each asset pack with source URL, author, license, commercial-use permission and attribution requirement.

## Security and licensing gates

- Blender MCP is third-party community software, not an official Blender product. Do not expose its socket publicly; arbitrary Python execution in Blender can read/write files and run commands.
- VRoid Studio is free, but third-party items and sample models may have special terms. Check each item's license and the model's commercial-use/redistribution flags.
- Mixamo is free with an Adobe ID; its FAQ permits use of characters/animations in personal and commercial projects, but downloaded assets must not be redistributed as a standalone asset library.
- AnimateDiff model weights/checkpoints and custom nodes can have licenses different from the code. Verify each model card before monetized use.
- SheepIt is free community rendering, not guaranteed compute capacity; do not upload confidential assets unless comfortable with the service's terms.
- DaVinci Resolve Free is optional; use only the free edition's supported features and codecs.

## Acceptance checks before calling an integration active

1. Import a test VRM into Blender and verify armature, materials, facial blendshapes and scale.
2. Import one Mixamo FBX and verify retargeting on the KURO rig.
3. Connect Blender MCP locally and complete a harmless test scene edit with safe permissions.
4. Run one Manim render and one Three.js scene render through the existing pipeline.
5. Submit a ComfyUI test workflow to an available GPU worker and verify a returned MP4.
6. Render a small Blender frame range through SheepIt only if the project is compatible.
7. Open the assembled MP4 in Resolve Free for an optional final QC pass.

Until each check passes, show the service as **configured/optional**, not **working/active**.
