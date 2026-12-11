# KURO media generation and rendering failover

## Goal
Keep video generation and rendering resilient without silently using paid APIs.
The router in `cloud/src/services/media-failover.ts` provides a shared adapter
contract for both capabilities:

- `video-generation`: ComfyUI/Wan2GP and any other locally/self-hosted generator.
- `render`: Remotion and FFmpeg render workers.

## Selection policy
1. Only adapters explicitly marked `freeOnly: true` are eligible.
2. Health checks remove offline providers and providers whose free quota is exhausted.
3. The current ranking uses observed reliability (45%), measured QA quality (40%),
   and latency (15%). Unknown quality is neutral, not treated as proven quality.
4. A provider failure immediately advances to the next eligible provider.
5. Quota/rate-limit failures are blocked until the adapter reports a reset time,
   or for a one-hour recheck window when the reset is unknown.
6. Transient failures receive a 60-second cooldown.
7. Health checks time out after 10 seconds by default; provider execution times out
   after 15 minutes by default. Long-running render adapters must explicitly set a
   suitable `runTimeoutMs` (the existing GitHub render workflow allows up to 120m).
   Adapters should honor the supplied AbortSignal to stop abandoned work.
8. Paid providers are never a fallback in this free-only policy.

## Adapter requirements
Each provider adapter must:
- expose `health()` with availability, free eligibility and quota state;
- implement `run()` and throw a typed/error message on quota or service failure;
- honor the supplied AbortSignal and set a realistic per-provider timeout;
- return the generated file/object URL plus metadata needed by the render contract;
- persist quota and metrics in Supabase for cross-instance consistency before
  claiming durable/global ranking. The current router's metrics are process-local.

## Recommended fallback order (not hard-coded)
- Video: best measured free self-hosted worker (ComfyUI/Wan2GP) -> another
  available self-hosted model/worker -> existing stock/animated-scene pipeline.
- Render: Remotion worker -> FFmpeg-only renderer -> retry on a separate worker.
- Voice: Kokoro -> Edge-TTS -> Piper (offline worker), subject to voice quality
  and language support.
- Captions: local Whisper -> existing word-timing captions -> deterministic
  transcript-based SRT fallback.

## Production integration status
- Remotion remains the primary production renderer.
- The render worker now has an emergency FFmpeg path: if Remotion bundling,
  composition selection or rendering throws, FFmpeg assembles a recovery MP4
  from the already-downloaded scene visuals, narration audio and word timings.
- The FFmpeg path runs through the same metadata/audio/video quality gates.
  Because it omits Remotion transitions and branded intro/outro, it is treated
  as degraded recovery output and is **not auto-published**; it is returned to
  the studio for manual review.
- The shared provider router is a tested adapter contract; production video
  generation providers are not yet registered through it.
- ComfyUI/Wan2GP adapters, model weights and a continuously available free GPU
  worker have **not** been provisioned. Pexels remains a free stock-footage
  fallback, not an AI video-generation model.

## Production gates
Do not register a provider until its adapter, health check, license review,
timeout, output validation and integration tests pass. Do not mark a provider
primary based on stars or download counts. Record QA scores only after validating
output (audio/video decode, duration, aspect ratio, black-frame/audio checks,
subtitle alignment and content match).

## No false guarantees
Free Colab/GPU capacity is not guaranteed 24/7. If all free GPU workers are
offline or quota-limited, KURO should fall back to stock/Remotion/FFmpeg rendering
rather than attempt a paid endpoint. If no safe fallback can finish the job,
mark it retryable and report the exact blocked stage.
