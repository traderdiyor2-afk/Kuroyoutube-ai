# ONE MORE STEP — BIR QADAM

This is the first story-specific project manifest for KURO AI Director.

## Locked creative specification
- 25.00 seconds, 600 frames, 24 FPS
- 1080 × 1920, vertical 9:16
- MP4 H.264, AAC 48 kHz, Rec.709 SDR
- Six shots at 00:00–00:05, 00:05–00:10, 00:10–00:14, 00:14–00:17, 00:17–00:22, 00:22–00:25
- Character identity locked across shots; cold rainy blue-grey opening gradually becomes warm golden sunrise
- Uzbek dialogue: “Men buni uddalay olmayman...”
- Exact final message:
  - “SENING ENG KATTA RAQIBING — KECHAGI O‘ZING.”
  - “Bugun faqat bitta qadam tashla. Ertaga yana bittasini.”
- Private preview only; no YouTube publish.

## Engine choices for this particular story
| Shot | Main engine | Reason |
|---|---|---|
| 01 Summit distance / climb | Blender | Shared 3D mountain, stairs, rain, camera and hero continuity |
| 02 Slip and fall | Blender | Contact points, body weight, matching hero rig and wet stone |
| 03 Child falls and rises | Blender | Two consistent characters and readable physical action |
| 04 Resolve close-up | Blender | Same face, eye line, expression and hand pose |
| 05 Continued climb | Blender | Continuous geography, same rig and controlled weather/light transition |
| 06 Summit ending | Blender | Character continuity, environment reveal and camera crane |
| Final typography overlay | Manim | Exact Uzbek lettering and safe-area layout |

Three.js is not forced into the final cinematic render: the supplied script says it is optional for web preview/realtime presentation. It remains available for an interactive shot preview or procedural WebGL effect if a later shot specifically benefits from it. AI video generation is not forced into hero shots because identity continuity and exact physical contact are central to this script. Wan2GP/ComfyUI may be used for optional background concept/atmosphere plates only when a GPU worker is actually available and the plate can be used without breaking continuity. Hosted generators are not presumed free API workers.

## Files
- production.json: story, exact timing, camera, action, sound, character lock, dialogue and final text.
- scene-plan.json: explainable per-shot engine plan, generated from the manifest and live capability probe.
- assets/: approved VRM/FBX character assets, textures and license notes (not yet supplied).
- renders/: private scene previews and final MP4 (not committed).

## Current production gates (must be resolved before a truthful final render)
1. Supply or create the approved young-man and child character assets. VRoid can create VRM characters; Blender needs the VRM import add-on. The current generic Blender worker does not magically create production-quality anime rigs from text.
2. Retarget and validate separate walk, slip/fall, recover/stand, breathing and climb motions. Mixamo FBX is only a starting point; rig mapping, root motion and foot contacts need checking. Cascadeur is optional for polishing falls and balance.
3. Build the actual mountain staircase, weather, water splash, cloud and sunrise scene assets in Blender; preserve camera coordinates between shots.
4. Render dialogue and original/licensed music/SFX, then mix and check clipping.
5. Render six scene outputs, compose exact 600-frame timeline, apply Manim typography, encode H.264/AAC and run full QC.

A planner decision is not a rendered video. The project is not marked complete until scene files, audio, final MP4 metadata and QC report exist.
