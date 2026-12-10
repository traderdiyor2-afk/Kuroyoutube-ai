# KURO video generation providers

KURO does not vendor entire upstream applications into the Next.js/Vercel project. It integrates provider APIs and worker protocols, while keeping each upstream project independently maintained.

## Connected to the cloud production pipeline

| Provider / project | Role | Integration path | Cost behavior |
|---|---|---|---|
| Agnes AI | Primary hosted scene animation | `AGNES_API_KEY`, `agnes.ts` | Account quota/rate limits; currently primary |
| Open Generative AI / Muapi | Multi-model image/video studio and hosted model API | `MUAPI_API_KEY`, `muapi.ts` | Paid per generation; fallback is separately opt-in |
| FreeLLMAPI | Self-hosted OpenAI-compatible media gateway | `FREELLMAPI_BASE_URL`, `FREELLMAPI_API_KEY`, `freellmapi.ts` | Depends on the gateway's enabled providers; configured as a fallback after Agnes |
| Wan2GP | Local/open-weight video models on a GPU worker | `WAN2GP_WORKER_SECRET`, `cloud/colab/`, `wan2gp.ts` | Local GPU/Colab resources; not executed on Vercel |
| Google Flow | Browser-driven scene generation using the operator's worker | `FLOW_WORKER_SECRET`, `cloud/flow/` | Uses the account's Flow allowance |
| Pexels | Stock-footage recovery when generation fails | `PEXELS_API_KEY` | Free API quota |

## Additional provider adapters in the legacy Node agent

The root `utils/video-providers.js` registry contains adapters for Replicate Seedance, MiniMax H3, Google Gemini video, Kling, Alibaba Wan and local FFmpeg slideshow. That registry is separate from the Cloud autopilot path; credentials in the root app do not automatically configure the Vercel Cloud pipeline.

## Upstream repositories

- [Open Generative AI](https://github.com/Anil-matcha/Open-Generative-AI) — self-hosted multi-model creative studio. Its hosted generation path is backed by Muapi; KURO's `muapi.ts` adapter integrates the provider API without embedding the full desktop/web studio.
- [FreeLLMAPI](https://github.com/emmgmm/FreeLLMAPI) — self-hosted API gateway. KURO calls its `POST /v1/videos/generations` endpoint and stores the returned MP4 in project storage.
- [Wan2GP](https://github.com/DeepBeepMeep/WanGP) — local GPU model runner used through KURO's claim/upload worker protocol.

## Fallback order and safety

1. Agnes is attempted first for an eligible scene.
2. If Agnes cannot start, configured FreeLLMAPI is attempted.
3. Muapi is attempted only when `MUAPI_API_KEY` exists **and** `AUTOPILOT_ALLOW_PAID_VIDEO_FALLBACK=true`.
4. Pexels can replace a failed animation with stock footage when its key is configured.
5. If no provider is configured or every provider fails, KURO must keep the still/failed state and must not pretend an animation was created.

FreeLLMAPI is not inherently free: it is a gateway. Its own configured video platforms/models and their credentials determine whether a request is free, quota-limited, or billable. Do not enable it until the gateway's backend policy and limits are understood.

## Required FreeLLMAPI configuration

Add these to Vercel Production (and Preview if testing there):

- `FREELLMAPI_BASE_URL`: public HTTPS origin of the self-hosted FreeLLMAPI server.
- `FREELLMAPI_API_KEY`: gateway bearer key.
- Optional `FREELLMAPI_VIDEO_MODEL`: defaults to `auto`.

The feature remains disabled until both required values are present. No credentials are committed to this repository.
