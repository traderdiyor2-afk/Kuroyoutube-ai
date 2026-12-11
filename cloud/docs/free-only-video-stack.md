# Free-only video and automation integrations

This catalogue records what KURO may use without adding paid APIs, subscriptions, or a new manual operating routine. It is intentionally conservative: a public repository is not proof that its model weights, compute, or hosted inference are free.

## Existing production system — keep as the core

KURO already has its own cloud pipeline (Gemini script generation, Edge TTS, Pollinations images, optional Pexels stock, Remotion/FFmpeg rendering on GitHub Actions, Supabase state/storage, and YouTube OAuth publishing). It is based on the AgentTube / YouTube Automation Agent project and is a better fit than importing another complete channel bot.

- Keep the existing scheduler, retry/resume state, render pipeline, upload reconciliation, and analytics feedback loop.
- Do not add a second scheduler or a second YouTube OAuth/upload implementation.
- No new third-party API key is required by this catalogue.
- The production path must keep working when no GPU worker is online.

## Video-model repositories evaluated

| Repository | Decision | Reason |
| --- | --- | --- |
| [AnimateDiff](https://github.com/guoyww/AnimateDiff) | **Keep as a future ComfyUI motion adapter** | Useful for animating still-image scenes; it is a plug-in module, not a standalone video service. It still needs a compatible base image model, motion weights, and a GPU worker. |
| [Allegro](https://github.com/rhymes-ai/Allegro) | **First optional T2V candidate** | Apache-2.0 model/code; the published model card reports about 9.3 GB VRAM with BF16 + CPU offload. Still requires a GPU and model download, so it must run only when an already-available free worker is healthy. |
| [Open-Sora](https://github.com/hpcaitech/Open-Sora) | **Do not add to the default worker** | Large research/training stack and checkpoint/runtime complexity; it does not solve the always-free GPU requirement. |
| [Mochi 1](https://github.com/genmoai/models) | **Reject for current free worker** | The reference implementation documents about 60 GB VRAM for single-GPU inference; ComfyUI optimizations do not make a guaranteed free hosted worker available. |
| [SkyReels V2](https://github.com/SkyworkAI/SkyReels-V2) | **Defer** | The 1.3B 540p model is documented at about 14.7 GB peak VRAM; larger variants require substantially more. |
| [VideoCrafter](https://github.com/AILab-CVC/VideoCrafter) | **Reject** | The repository says its code is for personal/research/non-commercial use. TrendKuro is intended to earn revenue, so this is not an acceptable production dependency. |

### Safe model-selection rule

1. Use the existing no-GPU path first: Pollinations stills + free stock footage + Remotion/FFmpeg.
2. If a free GPU worker is already online, try the configured open model adapter (Wan2GP first; AnimateDiff for motion-enhanced stills; Allegro only after a compatible workflow is validated).
3. If the worker is offline, out of memory, or fails its health check, return to the no-GPU path automatically.
4. Never rent a GPU, call a paid inference API, or enable a paid provider as a fallback.
5. Never download large model weights during a normal Vercel request or GitHub Actions render job.

## Full-automation repositories evaluated

| Repository / name | Decision | Reason |
| --- | --- | --- |
| [Mystery-CLI/faceless-video-engine](https://github.com/Mystery-CLI/faceless-video-engine) | **Study selected ideas; do not merge wholesale** | It overlaps with KURO's existing topic → script → voice → visuals → render → upload loop. A second full pipeline would duplicate state, secrets, and publishing logic. |
| [metiutek/tube-assistant](https://github.com/metiutek/tube-assistant) | **Do not merge wholesale** | A separate Python/Telegram agent with its own local runtime and setup. KURO already has cloud scheduling and a web studio. |
| [shorbh/yt-autopilot](https://github.com/shorbh/yt-autopilot) | **Study only** | Its weekly multi-format workflow is useful as a reference, but it requires its own setup, credentials, and scheduler. |
| [raunakpatil/youtube-agentic-ai-studio](https://github.com/raunakpatil/youtube-agentic-ai-studio) | **Study quality-control ideas only** | Separate local application and installation workflow; importing it would not reduce the user's setup work. |
| [RahamatAbdulsalam19/faceless-YouTube-Shorts-Automation-n8n-](https://github.com/RahamatAbdulsalam19/faceless-YouTube-Shorts-Automation-n8n-) | **Reject** | The documented workflow uses paid services such as Runway/PiAPI and GPT-4o; it conflicts with the zero-paid rule. |
| [calderbuild/agentcut](https://github.com/calderbuild/agentcut) | **Reject** | The documented quick start depends on a MiniMax API key and Hailuo video generation; not a zero-paid guarantee. |
| [mmagdyelsafty/faceless-video-pipeline](https://github.com/mmagdyelsafty/faceless-video-pipeline) | **Study rendering ideas only** | Useful slide/FFmpeg assembly patterns, but it is a separate command-line production pipeline, not a drop-in cloud service. |
| FacelessStudio / Tube Assistant / Multi-Agent Video Pipeline / YT Autopilot / YoutubeAutomation (generic names) | **Do not add by name alone** | These labels resolve to multiple unrelated repositories. Only a verified owner/repository URL and license can be evaluated safely. |

## Free-only provider policy

- Script generation: configured Gemini free-tier endpoint only; no Manus fallback.
- Still visuals: Pollinations first, then optional free Pexels stock; no Agnes paid-image fallback.
- Video generation: no paid API or rented GPU fallback. Existing workers are optional and must fail closed to the free still/stock path.
- Rendering: existing GitHub Actions / Remotion / FFmpeg path.
- Publishing: existing YouTube Data API OAuth flow and quota; never use a paid upload service.

A free GitHub repository does not make GPU time free. Account authorization and initial deployment credentials are also unavoidable one-time setup; this catalogue does not ask the user to install another app, clone another repo, or configure another paid account.
