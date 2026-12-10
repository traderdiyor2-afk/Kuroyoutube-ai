# KURO Media Factory — Integration Roadmap

Status: reliability and media-quality work from PR #8 is merged and deployed. Shared provider cooldown persistence is under CI in PR #9.
Goal: reliable, low-cost, hands-off production for TrendKuro. This is not a promise of unlimited free compute.

## What already exists — do not duplicate it

The current repository already contains:
- Remotion 4 renderer and a GitHub Actions render worker (`cloud/src/worker/runRender.ts`, `.github/workflows/render-video.yml`).
- A multi-provider LLM layer and fallback routing (`cloud/src/services/gemini.ts`).
- Topic planning, script generation, scene planning and asset filling.
- Kokoro voice worker plus Edge TTS / Gemini / Groq / Azure / ElevenLabs adapters.
- AI visual generation adapters including Muapi, Agnes, Flow and Wan2GP.
- Autopilot polling every five minutes, retry/circuit-breaker behavior and scheduled publishing.
- YouTube upload/visibility verification and analytics learning loop.

Therefore, do not add another full video editor, another workflow orchestrator, or another LLM framework until a measured gap requires it.

## Recommended integrations, in priority order

### P0 — reliability before more generators

1. **Idempotent render dispatch**
   - Prevent duplicate render jobs for one project.
   - If a duplicate worker starts after the project is already published, report a successful no-op instead of a red failed run.
   - Preserve one active render per project and persist the GitHub run ID.
   - Add tests for duplicate dispatch, already-published projects, retries and stale jobs.

2. **Media asset quality gate**
   - Implemented: validate still-image dimensions and blank/black statistics before render.
   - Implemented: validate final MP4 dimensions, duration, FPS, H.264 codec, audio-track presence and storage size before upload.
   - Implemented: reject invalid/missing scene-video duration metadata.
   - Implemented: FFmpeg volumedetect checks scene narration for silence/very low peaks; near-clipping and unusually quiet averages are logged as warnings.
   - Implemented: FFmpeg blackdetect rejects sustained black intervals in scene video; freezedetect reports long possible freezes as warnings to avoid rejecting intentionally static B-roll.
   - Implemented: run the same audio-level and black/freeze diagnostics on the final assembled MP4 before storage upload; silent audio and sustained black gaps block upload.
   - Remaining: frame-by-frame visual similarity, audio clipping repair, selective scene regeneration and a full editorial review score.

3. **Queue and quota manager**
   - Implemented in PR #9: shared Postgres cooldown records across Vercel instances, atomic cooldown extension for concurrent failures, Retry-After support and success-based recovery clearing.
   - Implemented: bounded fallback order and in-memory fallback when the database is temporarily unavailable.
   - Remaining: per-provider concurrency caps, daily request/token budgets and actual cost/credit accounting. Do not invent provider prices or treat a free tier as unlimited.

### P1 — useful specialist repositories

| Repository | Role in KURO | Recommendation |
|---|---|---|
| https://github.com/Breakthrough/PySceneDetect | Detect scene cuts and choose clean in/out points in licensed stock or user-owned footage. BSD-3-Clause. | Optional worker, only when source footage needs scene analysis. |
| https://github.com/m-bain/whisperX | Word-level alignment and diarization for externally sourced speech or subtitle repair. BSD-2-Clause. | Optional; current TTS adapter already returns word timings, so do not run it on every generated narration. |
| https://github.com/openai/whisper | Speech recognition fallback for footage where captions/transcripts are unavailable. MIT. | Optional CPU fallback; benchmark runtime before enabling by default. |
| https://github.com/yt-dlp/yt-dlp | Downloading public media. | Do not make this a default asset source. Use only where rights and platform terms explicitly permit; prefer licensed stock and generated visuals. |

### P2 — deliberately do not add now

- **ComfyUI**: powerful graph-based image/video generation, but a self-hosted GPU is normally needed for practical throughput. It conflicts with the current low-cost GitHub Actions/Vercel architecture unless a separate GPU host is budgeted.
- **n8n**: the project already has a durable step-based autopilot in GitHub Actions. Adding a second orchestrator creates duplicate scheduling and state.
- **LangGraph / Temporal**: do not introduce a second agent/workflow runtime until current one-step jobs and database state are proven insufficient.
- **Another Remotion clone/editor**: Remotion is already installed and is the current rendering engine.

## Target architecture

1. **Research** — collect trend candidates from approved sources; store source URL, date, claims and evidence.
2. **Editorial decision** — LLM scores timeliness, audience fit, originality, evidence strength and production cost; reject weak or repetitive ideas.
3. **Script** — generate a hook, narrative beats, verified facts, source notes, title, description and tags.
4. **Assets** — choose between generated visuals and licensed stock; record asset source and usage rights per scene.
5. **Voice** — Kokoro primary where quality is acceptable; configured TTS fallbacks; retain word timings.
6. **Assembly** — Remotion render with consistent TrendKuro visual identity, subtitles, sound mix and format-specific framing.
7. **Quality gate** — automated technical checks plus LLM review for factual consistency, repetition, pacing and policy risks.
8. **Publish** — upload privately/unlisted first when configured; schedule only after checks pass; read back YouTube visibility.
9. **Learn** — refresh analytics and feed measured retention/engagement lessons into topic and script prompts.

## Operating targets and safeguards

- Keep the agreed launch cadence at **2 publish-ready videos per day**. The system may prepare a backlog, but should not publish 20/day by default.
- Scale only after quality and retention are stable and actual provider quotas, YouTube API quota, storage and runner minutes support the increase.
- Every factual explainer must retain source links and distinguish confirmed facts from speculation.
- Use original commentary and licensed/generated assets; no copied clips or mass reuploads.
- Never store API keys in code, logs, prompts, render payloads or public artifacts.
- Keep a kill switch for publishing and a per-channel maximum daily publish count.
- A failed provider should trigger a bounded fallback, not an endless loop.

## Acceptance checks before increasing volume

- 20 consecutive render jobs complete without duplicate publication or lost project state.
- Every published video has a valid YouTube ID and read-back visibility.
- No missing audio, silent tracks, black/frozen scenes or broken captions in the automated checks.
- Every factual video has source notes and no unsupported high-confidence claim.
- Daily provider, storage and runner usage remains within the configured budget.
- Analytics refresh feeds into the next planning cycle.

## License and operational notes

- Remotion is already in the dependency tree. Its current license says individuals and organizations with up to three people may use it under the Free License, including commercial video creation; larger organizations need to check the Company License terms: https://www.remotion.dev/docs/license/faq
- WhisperX is BSD-2-Clause and PySceneDetect is BSD-3-Clause; preserve their license notices if code is redistributed.
- OpenAI Whisper is MIT.
- Repository availability does not provide free hosted compute, GPU time, API quota, stock-media rights or unlimited publishing capacity.

## Implementation order

1. Add duplicate-dispatch/idempotency protection and tests.
2. Add scene-level media validation and selective regeneration.
3. Add provider quota/cooldown accounting (shared cooldowns are implemented in PR #9); next add measured daily request/token budgets and actual cost/credit accounting.
4. Add optional PySceneDetect worker behind a feature flag.
5. Add WhisperX only if measured caption alignment errors justify its runtime.
6. Add a research evidence ledger and originality/repetition gate.
7. Increase volume only after the acceptance checks pass.
