# KURO adaptive English voice system

KURO uses [Kokoro-82M](https://github.com/hexgrad/Kokoro-82M) for local, open-weight English narration. Kokoro is Apache-2.0 licensed. The existing GitHub Actions CPU worker runs without a paid TTS API or API key. GitHub Actions usage is still subject to the account included runner-minute limits.

## Adaptive narration

The worker receives a per-video voice profile selected locally from the project title/topic and scene narration. All scenes in a video use a consistent style family:

- **Energetic** — gaming, esports, viral creators and fast-moving trends: Bella (`af_bella`), 1.07x.
- **Cinematic** — mysteries, investigations and dramatic reveals: Fenrir (`am_fenrir`), 0.96x.
- **Documentary** — explainers and factual stories: Heart (`af_heart`), 1.00x.

This selection is deterministic and does not call an external or paid classification API. The worker encodes MP3 at 160 kbps, validates it with FFprobe, uploads it through a short-lived signed URL and reports word timings to KURO.

## Worker and fallback

The existing `.github/workflows/kokoro-voice-worker.yml` runs every five minutes and can also be started manually. It installs Kokoro, PyTorch CPU, FFmpeg and dependencies, claims English narration jobs, generates audio and reports results. The legacy Edge neural voice path remains available; this change does not enable Groq, Azure, Gemini or ElevenLabs paid TTS fallbacks.

## Quality notes

Kokoro provides natural neural voices but does not provide unrestricted voice cloning or arbitrary acting-direction control. Adaptive profiles select voice identity and speaking pace; they do not guarantee human-level emotional acting. Listen to the finished channel output before changing profile defaults.