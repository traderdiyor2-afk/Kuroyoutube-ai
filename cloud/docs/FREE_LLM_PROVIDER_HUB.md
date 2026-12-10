# KURO Free LLM Provider Hub

This module embeds an operational subset of the provider catalogue at https://github.com/mnfst/awesome-free-llm-apis.

## Runtime behaviour
- Script generation and topic-planning already call `generateGeminiJson`; that shared seam now routes across configured OpenAI-compatible free-tier providers.
- Groq stays first/default. Configure additional keys to enable fallback providers.
- Fallback occurs on provider outages, rate limits and transient errors. Invalid credentials/configuration skip that provider and continue.
- Paid APIs are not configured here and there is no paid fallback.
- `KILO_FREE_ENABLED`, `LLM7_FREE_ENABLED`, and `OVH_ANONYMOUS_ENABLED` default to false because keyless endpoints may change or have very low/undocumented limits.
- Cloudflare Workers AI uses a different REST shape and is intentionally not called through the OpenAI-compatible adapter. It needs a dedicated adapter before enablement.
- Multimodal entries in the catalogue are not automatically used for image/audio/video; this hub is text inference only.

## Embedded provider catalogue
| Provider | API base URL | Default model | Key / enablement |
|---|---|---|---|
| Groq | https://api.groq.com/openai/v1 | llama-3.3-70b-versatile | GROQ_API_KEY |
| OpenRouter | https://openrouter.ai/api/v1 | nvidia/nemotron-3.5-lightning:free | OPENROUTER_API_KEY |
| NVIDIA NIM | https://integrate.api.nvidia.com/v1 | nvidia/nemotron-3-ultra-550b-a55b | NVIDIA_NIM_API_KEY |
| Z AI | https://open.bigmodel.cn/api/paas/v4 | glm-4.7-flash | ZAI_API_KEY |
| Google Gemini OpenAI-compatible | https://generativelanguage.googleapis.com/v1beta/openai | gemini-2.5-flash-lite | GEMINI_API_KEY |
| ModelScope | https://api-inference.modelscope.cn/v1 | Qwen/Qwen3.5-27B | MODELSCOPE_API_KEY |
| AxForge | https://api.axforge.ai/v1 | qwen3.8-flash-next | AXFORGE_API_KEY |
| Gonka Broker | https://proxy.gonkabroker.com/v1 | MiniMaxAI/MiniMax-M2.7 | GONKA_API_KEY |
| Inpherio | https://inpherio.co.uk/v1 | qwen3.5:2b | INPHERIO_API_KEY |
| Kilo Code | https://api.kilo.ai/api/gateway | kilo-auto/free | KILO_FREE_ENABLED=true (keyless catalogue entry) |
| LLM7 | https://api.llm7.io/v1 | gpt-oss:20b | LLM7_FREE_ENABLED=true (unstable keyless access) |
| OVHcloud AI Endpoints | https://oai.endpoints.kepler.ai.cloud.ovh.net/v1 | gpt-oss-20b | OVH_ANONYMOUS_ENABLED=true (2 RPM/IP/model) |

The catalogue changes over time. Review upstream `data.json` before changing models or claiming current quotas. Free-tier availability, limits, regions, privacy and acceptable-use terms are controlled by each provider.

## KURO command contract
When the KURO YouTube AI operator asks to use free LLMs, the agent should:
1. Read this file and the current provider env configuration.
2. Select only enabled providers; never fabricate keys or silently use paid endpoints.
3. Prefer Groq, then configured providers in `LLM_PROVIDER_ORDER`.
4. Keep API keys server-side; never echo them into prompts, logs, UI or generated output.
5. For provider failure, continue to the next eligible provider and record provider/model/status without secrets.
6. If all providers fail, pause the task and report which provider IDs failed and why, with secrets redacted.
7. Do not treat this text-inference catalogue as a video-generation catalogue.
