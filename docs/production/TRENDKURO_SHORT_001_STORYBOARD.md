# TrendKuro Short 001 — What You Cannot Control

## Production status
Pre-production package. This is not a rendered or approved final video. Blender execution, asset availability, voice generation, music/SFX generation, and final playback QC must be verified separately.

## Delivery target
- Runtime: 25 seconds
- Aspect ratio: 9:16
- Working master: 1080x1920, 24 fps
- Audio: stereo, 48 kHz; narration centered/clear
- Style: cinematic 3D, restrained anime-inspired realism
- No combat, weapons in use, supernatural abilities, or fantasy spectacle.

## Core message
You cannot command every event. You can choose your response.

## Narration (English — global channel master)
0.0–5.0s: “Life will not always go your way.”
5.0–10.0s: “Some things are beyond your control.”
10.0–15.0s: “But how you respond is always your choice.”
15.0–20.0s: “Stop wasting energy on what you cannot control.”
20.0–25.0s: “Master yourself. Let the rest go.”

## Shot plan

### Shot 01 — 0:00–0:05 — Establishing stillness
- Environment: quiet Japanese-inspired garden at dawn; wooden engawa veranda; shallow pond; soft mist; natural trees.
- Character: recurring samurai seated in three-quarter rear profile, no headwear, long black ponytail with a few white/silver-grey strands, charcoal robe.
- Camera: 35mm equivalent, medium-wide, eye-level; very slow 20–30 cm dolly-in; stable horizon.
- Motion: subtle breathing, a few leaves moving in a light breeze, thin mist drifting slowly.
- Lighting: cool dawn ambient with warm low-angle sun rim; no harsh bloom.
- Narration starts immediately, calm and intimate.
- Sound: soft wind, distant birds, restrained original music begins low.

### Shot 02 — 0:05–0:10 — The uncontrollable
- Match cut to pond surface; one leaf lands and creates physically plausible ripples.
- Camera: 50mm close shot, slow lateral drift; focus on leaf and ripples.
- No impossible water behavior or exaggerated splash.
- Narration: “Some things are beyond your control.”
- Sound: leaf contact, gentle water ripple; music remains below voice.

### Shot 03 — 0:10–0:15 — Choice of response
- Return to character in medium close profile; he observes the water reflection and breathes out.
- Camera: 65mm equivalent, slow subtle push-in; shallow but readable depth of field.
- Hair strands move naturally; expression restrained, no exaggerated acting.
- Narration: “But how you respond is always your choice.”
- Sound: breath and fabric micro-movement, barely audible.

### Shot 04 — 0:15–0:20 — Deliberate action
- Character rises calmly and begins walking along the garden path toward the sunrise.
- Camera: rear tracking shot, 35mm equivalent, slow stabilized follow; maintain character framing and foot contact.
- Animation: grounded walk cycle, natural cloth secondary motion, no sliding feet.
- Narration: “Stop wasting energy on what you cannot control.”
- Sound: measured wooden footsteps, cloth movement, soft garden ambience.

### Shot 05 — 0:20–0:25 — Release and resolution
- Wide rear silhouette as the path opens into warm morning light.
- Camera: slow crane-up/pull-back; hold final composition long enough to read.
- Final title appears only in the last 2 seconds: “TRUE STRENGTH IS SELF-MASTERY.”
- Typography: clean, restrained, high contrast, inside vertical safe area.
- Narration: “Master yourself. Let the rest go.”
- Music resolves gently; no trailer hit, no abrupt cutoff.

## Audio design requirements
- Narrator: English, warm low-mid register, calm, mature, natural articulation; no imitation of a real person.
- Delivery: reflective, not shouting; pauses between sentences; target speech loudness consistent throughout.
- Music: original instrumental underscore, minimal Japanese-inspired timbre, soft plucked strings/flute-like texture and warm sustained pad; avoid recognizable melodies or copyrighted compositions.
- Foley: wind, distant birds, water ripple, breath, fabric, footsteps on wood/gravel.
- Mix: narration intelligible on phone speakers; music ducked under dialogue; effects subtle and synchronized; avoid clipping and harsh high frequencies.
- Captions: English, exact narration, maximum two lines, timed to speech, no auto-generated wording errors.
- Source real ambience/foley/music candidates through Openverse and verify the original page/license; prefer CC0/PDM and record attribution for CC BY.
- Use earshot only for suitable catalogue-based designed effects; it does not generate narration or full music.
- Use Real SFX for frame-accurate placement from a configured library once setup is verified; retain voice/music and export an SFX stem/cue report.
- Follow `docs/production/TRENDKURO_AUDIO_ASSET_WORKFLOW.md`; include an asset/license manifest. Never use an asset whose rights are unclear.

## Blender scene breakdown
- Scene A: garden environment, character seated, camera A.
- Scene B: pond close-up, leaf and ripple simulation/material.
- Scene C: character close-up, breathing and hair/cloth secondary motion.
- Scene D: walk cycle and rear tracking camera.
- Scene E: sunrise wide shot and title-safe composition.
- Reuse the same character rig/materials and environment assets across shots where possible.
- Use Blender Python for repeatable scene setup/render settings; use the VRM add-on only if present and health-checked; use Mixamo retargeting only after confirming armature mapping and foot contact.
- Render low-resolution previews first. Approve framing and motion before full-resolution rendering.
- Keep render settings scalable for a free GitHub Actions runner; do not assume a dedicated GPU.

## QC checklist
- [ ] All five shots exist and match their time windows.
- [ ] Character design is consistent in every shot.
- [ ] No hat, no combat, no sword action, no superpowers.
- [ ] Hair/cloth motion is subtle and physically plausible.
- [ ] Walk cycle has foot contact without sliding.
- [ ] Water ripple and leaf motion look natural.
- [ ] Narration matches approved script and is understandable on phone speakers.
- [ ] Music/SFX are original or properly licensed.
- [ ] Captions are accurate and inside safe margins.
- [ ] No black frames, frozen frames, flicker, render corruption, or accidental overlays.
- [ ] Final MP4 has been played back and inspected before marking complete.
