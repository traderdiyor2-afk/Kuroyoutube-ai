# KURO / Lumen Creative Toolchain

**Status:** Integration contract and implementation target for the existing production pipeline.
**Control plane:** KURO orchestration service.
**Blender control transport:** Blender MCP where a compatible MCP server is installed; otherwise the local Blender Python bridge using Blender's background CLI and a validated job manifest.
**Composition system:** Existing Remotion + FFmpeg pipeline. Do not create another renderer, scheduler, uploader, or asset database.

## Product decision

KURO is the director. Lumen is the visual production system. A video project is converted into a shot list; each shot receives one primary engine, required assets, timing, output contract, and fallback. Engines are selected per shot, not all launched for every video.

## Engine responsibilities

| Engine / tool | Responsibility | Default |
|---|---|---|
| Remotion | Main 2D motion design, silhouette storytelling, captions, transitions, camera moves, final composition | Primary |
| FFmpeg | Audio mix, mux, encode, stream validation, thumbnails and final media checks | Required |
| Blender | Reusable 2.5D/3D environments, camera depth, lighting, props, occasional character scenes | Optional specialist |
| Blender MCP | Structured scene creation/editing from KURO agent commands when a compatible MCP server is reachable | Optional control adapter |
| Blender Python Bridge | Deterministic background scene generation, render invocation, status and artifact handoff | Blender fallback/control baseline |
| VRoid Studio | Human/ stylized character authoring and VRM export | Optional asset authoring |
| Mixamo | Rigging and reusable motion clips for compatible humanoid meshes | Optional motion source |
| Manim | Explanatory diagrams, timelines, equations and concept maps | Optional specialist |
| Three.js | WebGL scenes and data-driven 3D visuals; capture must yield actual frames | Optional specialist |
| ComfyUI | Optional original visual asset generation and supported video workflows | Optional; never required for baseline |
| Wan2GP / LTX-Video / Google Flow | Optional video generation only when configured, quota-safe and rights-checked | Disabled unless configured |
| SheepIt | Distributed Blender rendering only after user opt-in and project/privacy review | Off by default |
| DaVinci Resolve | Optional human finishing/color/audio workstation; not a cloud dependency | Manual finishing |

## Routing rules

1. Topic research and script remain in the existing research/script services.
2. Storyboard defines each shot's intent, subject, style, camera, motion, duration, narration interval and asset needs.
3. The existing visual planner routes explanatory data to Manim; clear spatial/physical 3D shots to Blender; suitable WebGL/data visuals to Three.js; and all ordinary editorial 2D scenes to Remotion.
4. VRoid and Mixamo are asset-authoring sources, not mandatory runtime dependencies. Exported, licensed assets are versioned and reused.
5. Every specialist output returns a standard shot artifact: source project, rendered video/image sequence, frame rate, dimensions, duration, audio policy, engine/version, logs and checksum.
6. Remotion assembles approved shots; FFmpeg validates and produces the final 9:16 or 16:9 file.
7. If a specialist is unavailable, use a topic-matched Remotion/Manim fallback. Never replace a failed shot with unrelated stock footage or a fake placeholder.
8. Autopilot keeps the existing one-unit-per-tick behavior, retry limits, provider circuit breaker, queue and approval controls.

## Blender bridge contract

The Blender bridge accepts a JSON job manifest with:
- job_id, project_id, shot_id
- blend_template or scene_recipe
- asset references and their license/source metadata
- output directory, resolution, fps, frame range
- camera and render settings
- timeout and cancellation token

It must:
- validate paths and reject arbitrary shell commands from model output;
- run Blender in background mode through a fixed allow-listed Python entry point;
- write progress/status and structured logs;
- render to a temporary path, validate the resulting frames/video, then atomically mark the artifact ready;
- support timeout, cancellation, retry and cleanup;
- never upload or publish directly.

MCP is the agent-facing command surface; the Python bridge is the deterministic execution surface. MCP must call allow-listed bridge operations, not unrestricted shell access.

## Lumen visual standard

Lumen follows the KURO visual direction: warm ivory/beige, charcoal silhouettes, restrained gold or muted red accents, symbolic props, clean negative space, purposeful parallax and restrained camera movement. No logo/avatar intro. Start with the hook. End with a meaningful takeaway, not a subscribe CTA. Visible dialogue requires mouth movement based on actual alignment data; narration over a silent silhouette does not.

Lumen may use Blender/Manim/Three.js shots, but Remotion remains the consistent final compositor. Preserve the same palette, typography, silhouette identity and pacing across Shorts and long-form.

## Acceptance gates

- Baseline Remotion-only project renders without GPU or paid services.
- Blender bridge smoke test creates a real scene and real frames in background mode.
- Blender MCP test executes only allow-listed scene operations and returns job status.
- VRM/FBX asset import and Mixamo motion retargeting are tested on a licensed sample asset before being marked supported.
- Manim and Three.js produce real frame sequences and pass 9:16 and 16:9 integration tests.
- Specialist failure falls back without corrupting the project or consuming unlimited quota.
- Final MP4 has expected dimensions, fps, duration, audio stream, readable captions and no placeholder media.
- YouTube publishing remains behind existing approval settings.

## Honest readiness labels

- **Specified:** documented contract exists.
- **Implemented:** code exists in this repository.
- **Smoke-tested:** real local/cloud execution passed.
- **Production-ready:** operational secrets, deployment, quotas, cancellation, artifact validation and end-to-end runs are verified.

Do not label VRoid, Mixamo, Blender MCP, SheepIt or Resolve as integrated merely because they appear in this document. Their runtime adapters and real execution tests must pass first.
