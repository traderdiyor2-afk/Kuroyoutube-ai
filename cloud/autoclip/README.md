# KURO local AutoClip engine (API-key-free)

This is the API-key-free Clip Finder fallback for KURO. It runs the open-source
[AutoClip](https://github.com/artbyjazi/autoclip) engine locally, using Whisper
for transcription and Ollama for highlight selection. No Supadata,
GetYouTubeTranscript, Gemini, OpenAI or Anthropic key is needed by this engine.

## Start the local engine

Requirements: Docker with Compose, enough disk for the Whisper and Ollama models,
and a machine that can stay online while jobs run. CPU works; a supported NVIDIA
GPU can accelerate transcription.

From this directory:

```bash
docker compose -f compose.yaml up -d --build
```

The first start downloads the Ollama `llama3.1:8b` model and AutoClip image.
AutoClip is available locally at `http://127.0.0.1:8000`.

## Connect KURO

Set these server-side environment variables in the KURO deployment:

- `AUTOCLIP_BASE_URL`: HTTPS URL to the private AutoClip service.
- `AUTOCLIP_CF_ACCESS_CLIENT_ID` and `AUTOCLIP_CF_ACCESS_CLIENT_SECRET`: optional Cloudflare Access service-token credentials when the service is exposed through a Cloudflare Tunnel protected by Access.
- `AUTOCLIP_WHISPER_MODEL`: optional Whisper model; defaults to `small`.
- `AUTOCLIP_WAIT_MS`: optional wait budget; bounded to 55 seconds because the current Clip Finder request is serverless.

**Security:** AutoClip currently has no built-in authentication. Do not expose port 8000 directly to the public internet. Keep it on loopback/private networking or put it behind Cloudflare Access. The compose file intentionally binds it to 127.0.0.1.

## Important runtime limitation

KURO tries YouTube-native captions first, then its configured transcript fallbacks, then this local AutoClip engine. AutoClip uses local Whisper + Ollama and does not need transcript API keys. However, the current Clip Finder request runs on Vercel and has a bounded wait. Long videos may take longer than that; those jobs need the asynchronous AutoClip worker/heartbeat path rather than increasing a serverless timeout indefinitely.

AutoClip itself does not publish to YouTube. Once KURO has stored the selected moments, its existing FFmpeg/GitHub Actions clip renderer and normal YouTube publishing workflow remain responsible for rendering and scheduling.

## Upstream

- Project: https://github.com/artbyjazi/autoclip
- License: MIT
- AutoClip API endpoints used: `POST /api/sources/youtube`, `POST /api/jobs`, `GET /api/jobs/{id}`, `GET /api/jobs/{id}/clips`, and `GET /api/clips/{id}/words`.
