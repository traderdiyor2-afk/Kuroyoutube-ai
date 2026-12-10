# KURO Free LLM Provider Hub

This module embeds a reviewed subset of the provider catalogue at https://github.com/mnfst/awesome-free-llm-apis (catalog snapshot checked 2026-12-10). It is not a live sync of every catalogue entry; provider models and quotas change.

## Runtime behaviour
- Script generation and topic-planning already call `generateGeminiJson`; that shared seam now routes across configured OpenAI-compatible free-tier providers.
- Groq stays first/default, using the catalogue-listed `openai/gpt-oss-120b` model (fallback `openai/gpt-oss-20b`). Configure additional keys to enable fallback providers.
- Fallback occurs on provider outages, rate limits and transient errors. Invalid credentials/configuration skip that provider and continue.
- Paid APIs are not configured here and there is no paid fallback.
- `KILO_FREE_ENABLED`, `LLM7_FREE_ENABLED`, and `OVH_ANONYMOUS_ENABLED` default to false because keyless endpoints may change or have very low/undocumented limits.
- AxForge and Inpherio additionally require `AXFORGE_FREE_ENABLED=true` / `INPHERIO_FREE_ENABLED=true`. Their accounts can bill after free allowances if prepaid credit exists, so they are disabled by default to avoid surprise charges.
- Cloudflare Workers AI uses a different REST shape and is intentionally not called through the OpenAI-compatible adapter. It needs a dedicated adapter before enablement.
- Multimodal entries in the catalogue are not automatically used for image/audio/video; this hub is text inference only.

## Embedded provider catalogue
| Provider | API base URL | Default model | Key / enablement |
|---|---|---|---|
| Groq | https://api.groq.com/openai/v1 | llama-3.3-70b-versatile | GROQ_API_KEY |
| OpenRouter | https://openrouter.ai/api/v1 | nvidia/nemotron-3.5-lightning:free | OPENROUTER_API_KEY |
| NVIDIA NIM | https://integrate.api.nvidia.com/v1 | nvidia/nemotron-3-ultra-550b-a55b | NVIDIA_NIM_API_KEY |
| Z AI | https://api.z.ai/api/paas/v4 | glm-4.7-flash | ZAI_API_KEY |
| Google Gemini OpenAI-compatible | https://generativelanguage.googleapis.com/v1beta/openai | gemini-2.5-flash-lite | GEMINI_API_KEY |
| ModelScope | https://api-inference.modelscope.cn/v1 | Qwen/Qwen3.5-27B | MODELSCOPE_API_KEY |
| AxForge | https://api.axforge.ai/v1 | qwen3.8-flash-next | AXFORGE_API_KEY + AXFORGE_FREE_ENABLED=true (opt-in) |
| Gonka Broker | https://proxy.gonkabroker.com/v1 | MiniMaxAI/MiniMax-M2.7 | GONKA_API_KEY |
| Inpherio | https://inpherio.co.uk/v1 | qwen3.5:2b | INPHERIO_API_KEY + INPHERIO_FREE_ENABLED=true (opt-in) |
| Kilo Code | https://api.kilo.ai/api/gateway | kilo-auto/free | KILO_FREE_ENABLED=true (keyless catalogue entry) |
| LLM7 | https://api.llm7.io/v1 | gpt-oss:20b | LLM7_FREE_ENABLED=true (unstable keyless access) |
| OVHcloud AI Endpoints | https://oai.endpoints.kepler.ai.cloud.ovh.net/v1 | gpt-oss-20b | OVH_ANONYMOUS_ENABLED=true (2 RPM/IP/model) |

The catalogue changes over time. Review upstream `data.json` before changing models or claiming current quotas. Free-tier availability, limits, regions, privacy and acceptable-use terms are controlled by each provider.

## KURO command contract
The command file at `cloud/agents/commands/FREE_LLM_PROVIDER_HUB.md` is an operator/agent instruction document. Repository inspection found no runtime command loader or chat-agent endpoint in this Cloud app, so that Markdown file is **not automatically discovered or executable as an in-app slash command**.

The provider hub itself is already wired into the existing script-generation and topic-planning services through `generateGeminiJson`. Those application workflows automatically select enabled providers and fail over. To turn the Markdown command into a user-invokable KURO chat command, a separate authenticated agent/chat interface and command registry must be implemented; do not claim that part is complete.
