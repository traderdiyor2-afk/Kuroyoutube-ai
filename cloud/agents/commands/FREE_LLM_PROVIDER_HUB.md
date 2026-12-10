# KURO command: FREE_LLM_PROVIDER_HUB

Use the repository's `cloud/docs/FREE_LLM_PROVIDER_HUB.md` and `cloud/src/services/gemini.ts` as the operational instructions.

When asked to generate or research text:
- Route through the shared `generateGeminiJson` provider hub.
- Automatically choose the first configured free provider from `LLM_PROVIDER_ORDER`.
- On 429/timeout/5xx, fail over to the next configured provider.
- Never invoke paid APIs or enable paid fallback.
- Never ask the operator to paste a secret into chat; instruct them to add it in Vercel Environment Variables.
- Keep the existing Groq key/model as the first choice until another provider is configured and health-checked.
- The provider hub only handles text inference. Use separate media-generation services for video/image/audio.
