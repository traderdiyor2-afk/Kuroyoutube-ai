# KURO AI Director — unified multi-engine production

## Goal
One script becomes a scene plan. KURO assigns each shot to the engine best suited to its visual requirements, then normalizes each result into a scene asset for the existing Remotion + FFmpeg editor.

## Production lanes
| Lane | Best use | Tools |
|---|---|---|
| Character-led 3D | Reusable anime characters, consistent costume/rig, choreographed action | VRoid → Mixamo → Blender/Eevee; local Blender MCP authoring |
| Procedural 3D effects | Portals, energy rings, particles, holograms | Three.js in Remotion; Blender for offline 3D |
| Explanatory graphics | Timelines, labels, charts, equations, precise typography | Manim; Remotion for titles/captions |
| Generative footage | Natural motion, complex environments, cinematic image-to-video | Wan2GP / ComfyUI on an available GPU; LTX/AnimateDiff where installed/licensed |
| Hosted generation | Optional shots when official free credits exist | Hailuo, Kling, Runway, Pika via official UI/account terms; not assumed API workers |
| Final edit | Narration sync, ordering, captions, transitions, music, encode | Remotion + FFmpeg; optional Resolve QC |
| Distributed render | Compatible Blender frame batches | SheepIt, optional |

## Director decision process
1. Parse the script into ordered shots with narration, visual prompt, duration, aspect ratio, style, continuity/character, text/data and motion requirements.
2. Probe actual worker availability. A documented tool is not considered online. Blender/Manim/Node/FFmpeg are probed by the existing local router; GPU providers require a real heartbeat or a successful operator-started notebook job.
3. Choose by shot requirements: exact text/data → Manim; reusable rigged character/action → Blender; portals/particles/WebGL → Three.js; naturalistic footage → available Wan2GP/ComfyUI.
4. Emit one engine decision per scene, with reason, status, and free-only fallback policy.
5. Queue eligible GPU scenes through the existing worker queue; render deterministic scenes through their workers.
6. Normalize all completed scenes into scene assets and feed the existing Remotion timeline; FFmpeg validates and encodes final H.264.
7. Validate duration, dimensions, audio sync, non-empty file and manifest before marking ready.

## Executable planner
Run:
    python cloud/visual-workers/scene_director.py --input scenes.json --output scene-plan.json

Input example:
    {
      "project": {"format": "SHORT", "style": "anime"},
      "capabilities": {"blender": true, "threejs": true, "manim": true, "wan2gp": false, "comfyui": false},
      "scenes": [
        {"id":"shot-01","description":"Kuro turns toward a glowing portal with particles","needsCharacterRig":true},
        {"id":"shot-02","description":"Timeline explaining three events","needsExactText":true},
        {"id":"shot-03","description":"A realistic storm rolls over the city","needsPhotorealMotion":true}
      ]
    }

The planner returns a decision and reason for every shot. It is deterministic and conservative; it does not claim to generate footage. Capabilities must come from real probes/heartbeats, not a catalogue.

## Existing Blender and character assistants
- VRoid exports original VRM characters; Blender VRM importer/add-on is separate.
- Mixamo FBX animations must be retargeted/baked onto the target rig; skeleton compatibility is not automatic.
- Blender MCP is a local authoring assistant only. Restrict it to localhost and a dedicated asset directory; never expose its arbitrary-code socket publicly.
- Blender Eevee is the offline 3D renderer.
- Manim and Three.js are specialist shot engines, not replacements for Blender.
- SheepIt and DaVinci Resolve are optional manual services.

## Hosted/free GPU guardrails
- Colab/Kaggle are finite, user-started notebook sessions, not always-on public workers.
- CogVideoX notebook remains a manual GPU job until its output is imported or a secure upload handoff is configured.
- Hailuo/Kling/Runway/Pika web free credits do not imply free API access. Never scrape, bypass watermarks/credits, or silently incur paid usage.
- Model weights, ComfyUI nodes, character assets and animations each have separate license terms.
- Never publish to YouTube without explicit account-owner authorization.

## Honest status
The planner is executable and testable. Blender and Manim have worker entry points; Three.js renders inside Remotion; VRoid/Mixamo intake and Blender MCP are documented/local optional workflows. GPU and hosted providers are not active until a real heartbeat or generated artifact is recorded.
