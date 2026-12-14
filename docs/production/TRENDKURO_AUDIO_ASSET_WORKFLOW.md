# TrendKuro — Audio Asset Workflow

## Purpose
This is the default audio sourcing and sound-design workflow for EVERY future TrendKuro Short and long-form video. It supplements the channel strategy; it does not change the visual/editorial direction.

## Tool roles (use together, not as interchangeable products)

### 1. Openverse — primary real-recording and music discovery
- Search Openverse audio for environmental recordings, foley, ambience, and music candidates.
- Prefer CC0 and Public Domain Mark (PDM) assets. CC BY is allowed only when the exact creator/title/source/license/version and required attribution are saved and the final credits are included.
- Avoid CC BY-NC for monetized/commercial channel use. Avoid CC BY-ND if the planned edit/remix would create an adaptation; when uncertain, reject it.
- Open the original source page for EVERY selected item and independently verify the exact license, creator, source URL, download permission, and any restrictions. Openverse itself says it does not verify each item's license/attribution.
- Save source metadata and a local copy with a stable asset ID. Never rely on a search result snippet alone.
- Music search: look for restrained instrumental beds, sparse strings/flute/organic textures and calm ambient pieces. Reject tracks that sound like trailer music, contain vocals, or compete with narration.

### 2. earshot — designed/assembled sound effects
- Repository: https://github.com/Leonxlnx/earshot
- Use for suitable discrete effects and layered sound recipes from its public-domain recording catalogue; it is CPU-only and does not require an audio-generation API.
- It is NOT a voice generator or a full music composer. It does not generate speech or singing; its catalogue includes only a few short music loops, which are not the default score for TrendKuro. Use it primarily for effects.
- It can only produce sounds represented by its catalogue/recipes. If no suitable sound exists, do not pretend it generated a realistic sound; use a verified Openverse recording or leave the moment quiet.
- Record earshot version, recipe/query, and generated asset path in the per-video asset manifest.

### 3. Real SFX — frame-accurate placement and mix workflow
- Repository/skill: https://github.com/Clipwing/skills/tree/main/skills/real-sfx
- Use to inspect the rendered video/cue list, select real recordings from a configured sound library, align SFX to exact frames, retain voice/music, and export a separate SFX WAV plus a cue/report.
- It is a placement and sound-design workflow, not a sound library and not a music/voice generator. It needs a configured library. Its bundled 78 CC0 UI sounds are only for interface-style moments; do not use them as a substitute for nature/foley recordings.
- Do not claim Real SFX is installed or operational until setup/check and a test render pass in the actual worker environment.

## Default source order
1. Openverse CC0/PDM verified real recording for natural ambience and foley.
2. earshot catalogue/recipes for designed accents where its actual sound is appropriate.
3. Real SFX to place and mix chosen real recordings against the video cue sheet.
4. If none is suitable and rights cannot be verified, keep the moment quiet. Never substitute an unlicensed or misleading asset.

## Selection rule — relevance over quantity
- Do NOT use all three tools on every video just because they are available. Choose only the source/tool that solves a real audible need in that specific scene.
- Every cue must have a storyboard reason: it reinforces the action, location, mood, or transition. If removing it makes the scene clearer or more natural, leave it out.
- Silence and natural room tone are valid. Do not fill every gap, add a sound to every cut, or stack near-duplicate ambience layers.
- Reject sounds that are technically available but contextually wrong, too loud, repetitive, artificial-sounding, distracting, or legally unclear.
- Use the minimum effective number of cues. Prefer one well-matched recording over several generic layers.
- Music is optional per video and per scene. Use it only when it supports the emotional arc without competing with narration; no music is better than unsuitable music.
- Do not use earshot, Openverse, or Real SFX merely to show that a tool was used. Tool choice follows the scene, not the other way around.

## Per-video process
1. Read the storyboard and create a cue sheet only for audible events that genuinely matter: cue ID, shot, timecode, target frame, event, intended texture, duration, level priority, source tool, asset ID. Mark optional cues as optional.
2. For each required cue, choose the most appropriate route: Openverse for suitable verified real recordings/music; earshot for a suitable catalogue-generated effect; Real SFX for frame-accurate placement from a configured real-sound library. A tool may be skipped entirely.
3. Search only for the sound families actually needed in that video. Keep a small shortlist; do not download a large generic sound pack.
4. Verify every selected Openverse source page/license before download. Prefer CC0/PDM; capture attribution for CC BY. Reject unclear or incompatible licenses.
5. Use earshot only when its catalogue can genuinely produce the intended effect; do not force a poor match.
6. Use Real SFX only when installed/configured and when precise cue placement is useful. Preserve dialogue/music; duck effects under narration.
7. Mix narration first, then optional music, then only necessary SFX. Keep narration intelligible on phone speakers; avoid hard clipping and distracting transients.
8. Export final MP4 and only the necessary stems. Include credits and the asset manifest with the project.
9. Run technical checks on the EXPORTED MP4: duration, sample rate, channels, loudness/true peak, clipping, silence, and audio/video sync.
10. Provide a short listening checklist with timestamps for review on headphones and phone speakers. Automated measurements do not replace human listening.

## Licence and provenance manifest
For every used asset, store:
- asset_id and local filename
- title and creator/uploader
- original source page URL and direct download URL
- source platform/tool
- exact license name/version and license URL
- attribution text (verbatim where required)
- date accessed/downloaded
- edits made (trim, EQ, pitch, time-stretch, layering)
- video(s) in which it appears

No asset enters a monetized upload unless its rights and attribution obligations are clear. A search result is not proof of a license.

## TrendKuro sound identity
- Calm, natural, cinematic, understated; silence is valid when the scene calls for it.
- Prioritize wind, rain, water, leaves, footsteps, fabric, room tone, birds, wood, paper and other believable scene-specific foley.
- Avoid constant sound on every cut, generic whooshes, trailer booms, combat sounds, loud impacts, synthetic UI noises, and repetitive stock loops.
- Music is a subtle emotional bed, not a lead. Keep space around English narration.
- Never use unlicensed commercial music or imitate a known artist/composer.

## Current implementation status
This document defines the required workflow. It does NOT mean Openverse search/download, earshot, or Real SFX is already installed, connected, or executed in the production worker. Each integration must be tested and evidenced before a video is marked audio-complete. Voice generation remains a separate dependency; none of these three tools creates the required English narration.
