# Clip Finder transcript failover

Clip Finder now tries timed-caption sources in this order:

1. **YouTube native captions** — free, using the existing YouTube player-client path.
2. **Supadata** — hosted caption fallback, native-caption mode only.
3. **GetYouTubeTranscript** — hosted caption fallback, native-caption mode only.

The two hosted providers are optional and are only called when their server-side key exists. A 401/402/429, missing transcript, timeout, or exhausted provider account is treated as a provider failure and the next configured source is tried. The integration does not automatically request AI-generated transcripts, because that can cost more credits than a normal caption fetch.

## Vercel environment variables

Add these as **encrypted server-only Production** environment variables for the `kuroyoutube-ai` Vercel project:

- `SUPADATA_API_KEY` — create a key at https://dash.supadata.ai. Supadata documents 100 free monthly credits on its free tier; a normal native transcript uses one credit.
- `GETYOUTUBETRANSCRIPT_API_KEY` — create a key at https://getyoutubetranscript.com. The provider documents 100 free starter credits; a normal transcript request uses one credit.

Do not expose either key with a `NEXT_PUBLIC_` prefix and do not commit real keys to GitHub. If one provider is out of credits, the next configured provider is tried. If both keys are absent or both providers fail, the existing native YouTube failure is returned and Clip Finder does not invent timestamps.

## About TubeAlfred

TubeAlfred remains available as a connected ChatGPT-side transcript tool and has been tested successfully in this conversation. Its connected MCP action is not a public REST credential that this Vercel backend can call, so the repository does not pretend that it has a TubeAlfred API key or hard-code an undocumented endpoint. The in-app automatic failover uses the two documented REST services above plus the existing free YouTube-native source.

## Provider references

- Supadata transcript API: https://docs.supadata.ai
- GetYouTubeTranscript API: https://getyoutubetranscript.com/docs
