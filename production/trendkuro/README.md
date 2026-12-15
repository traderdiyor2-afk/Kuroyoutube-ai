# TrendKuro 2D production orchestration

This folder is the production source of truth for the first 25-second Short, “What You Cannot Control”.

## Pipeline contract

1. Story manifest defines shot timing, visual action, camera intent, audio, and QA.
2. Approved 2D hero artwork is supplied as named transparent PNG layers.
3. Blender owns camera/layout, 2.5D depth placement, deterministic layer motion, lighting accents, compositing, and render orchestration. It must not replace the illustrated hero with primitive geometry.
4. Character animation uses an authored 2D rig with separate face, hair, ponytail, body, costume, and hand controls. Use frame-by-frame drawings for close-up acting where the rig is not expressive enough.
5. FFmpeg assembles narration, music, foley, captions, and final vertical encode. ffprobe verifies dimensions, frame rate, duration, and audio streams.
6. Full-resolution and phone visual QA are separate approval gates.
7. YouTube publishing stays disabled until the user approves the exact video.

## Current render blocker

The repository does not yet contain approved model-sheet or layered 2D hero assets. Existing Blender animatic is a procedural 3D proxy, not the approved anime character. The orchestrator fails closed when artwork is missing instead of silently rendering another low-quality proxy.

## First episode

See short-01.json. Five shots align to the existing English narration: bridge establishing, river insert, medium turn, expressive close-up, and closing wide.

## Validate

Run: python3 visual-workers/kuro_2d_orchestrator.py --manifest production/trendkuro/short-01.json

Exit code 2 is expected until the approved hero/environment/prop artwork exists. This is an intentional production gate, not a script crash.
