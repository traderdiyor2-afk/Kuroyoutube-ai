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

## Per-video process
1. Create a cue sheet from the storyboard: cue ID, shot, timecode, target frame, event, intended texture, duration, level priority, source tool, asset ID.
2. Search Openverse once per sound family needed (wind, birds, water, footsteps, fabric, rain, paper, wood, etc.). Keep a shortlist and avoid unnecessary repeat searches.
3. Verify every source page/license and download the selected files. Prefer CC0/PDM; capture attribution for CC BY.
4. Use earshot only for discrete effects that its catalogue can genuinely represent (e.g. subtle paper movement, soft wooden tap, a restrained accent), not as a replacement for recorded natural ambience or music.
5. Use Real SFX (once installed and verified) to align cues to exact frames. Preserve dialogue and music; duck effects under narration.
6. Mix narration first, music second, SFX third. Keep narration intelligible on phone speakers; avoid hard clipping and distracting transients.
7. Export final MP4 and a separate audio stem package. Include credits and the asset manifest with the project.
8. Run technical checks on the EXPORTED MP4, not only source WAVs: duration, sample rate, channels, integrated loudness/true peak, clipping, silence, and audio/video sync.
9. Provide a short listening checklist with timestamps for the user to review on headphones and phone speakers. Automated measurements do not replace human listening.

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
