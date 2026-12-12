import { optionalEnv } from "@/lib/env";
import { PipelineError, errorMessage } from "@/lib/errors";
import { clearSharedProviderFailure, sharedProviderCooldownRemaining, recordSharedProviderFailure } from "./providerResilience";
import { releaseProviderUsage, reserveProviderUsage, settleProviderUsage } from "./providerUsage";

/** Compatibility seam retained for existing tests and callers. */
export type GeminiClient = {
  models: {
    generateContent: (request: {
      model: string;
      contents: string | Array<{ role: string; parts: Array<Record<string, unknown>> }>;
      config?: Record<string, unknown>;
    }) => Promise<{ text?: string }>;
  };
};

export function geminiApiKeys(env: Record<string, string | undefined> = process.env): string[] {
  return [...new Set([env.GEMINI_API_KEY, env.GEMINI_API_KEY_2, env.GEMINI_API_KEY_3, env.GEMINI_API_KEY_4, env.GEMINI_API_KEY_5]
    .map((key) => key?.trim()).filter((key): key is string => Boolean(key)) )];
}

export function groqModels(): string[] {
  return [...new Set([optionalEnv("GROQ_MODEL", "openai/gpt-oss-120b"), optionalEnv("GROQ_FALLBACK_MODEL", "openai/gpt-oss-20b")])];
}

export function geminiModels(): string[] {
  return [...new Set([optionalEnv("GEMINI_MODEL", "gemini-2.5-flash"), optionalEnv("GEMINI_FALLBACK_MODEL", "gemini-2.0-flash-lite")])];
}

const UNSUPPORTED_SCHEMA_KEYS = new Set(["$schema", "minLength", "maxLength", "pattern"]);
export function sanitizeSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitizeSchema);
  if (node && typeof node === "object") return Object.fromEntries(Object.entries(node)
    .filter(([key]) => !UNSUPPORTED_SCHEMA_KEYS.has(key)).map(([key, value]) => [key, sanitizeSchema(value)]));
  return node;
}

export function parseJsonText(text: string | undefined): unknown {
  if (!text?.trim()) throw new Error("LLM provider returned an empty response");
  const json = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(json); }
  catch { throw new Error(`LLM provider returned invalid JSON: ${json.slice(0, 120)}...`); }
}

export interface GeminiJsonRequest<T> {
  task: string;
  systemInstruction: string;
  prompt: string;
  parts?: unknown[];
  config?: Record<string, unknown>;
  responseJsonSchema: unknown;
  parse: (text: string | undefined) => T;
  client?: GeminiClient;
  models?: string[];
  retryDelayMs?: number;
}

type Provider = { id: string; baseUrl: string; key?: string; model: string; enabled: boolean };
const env = (name: string, fallback = "") => process.env[name]?.trim() || fallback;

/**
 * Free-tier OpenAI-compatible providers from mnfst/awesome-free-llm-apis.
 * A provider is eligible only when its key exists, except explicitly opted-in
 * anonymous endpoints and Kilo's documented keyless free router.
 */
export function configuredFreeProviders(): Provider[] {
  const providers: Provider[] = [
    { id: "groq", baseUrl: env("GROQ_BASE_URL", "https://api.groq.com/openai/v1"), key: env("GROQ_API_KEY"), model: env("GROQ_MODEL", "openai/gpt-oss-120b"), enabled: Boolean(env("GROQ_API_KEY")) },
    { id: "openrouter", baseUrl: env("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"), key: env("OPENROUTER_API_KEY"), model: env("OPENROUTER_MODEL", "nvidia/nemotron-3.5-lightning:free"), enabled: Boolean(env("OPENROUTER_API_KEY")) },
    { id: "nvidia", baseUrl: env("NVIDIA_NIM_BASE_URL", "https://integrate.api.nvidia.com/v1"), key: env("NVIDIA_NIM_API_KEY"), model: env("NVIDIA_NIM_MODEL", "nvidia/nemotron-3-ultra-550b-a55b"), enabled: Boolean(env("NVIDIA_NIM_API_KEY")) },
    { id: "zai", baseUrl: env("ZAI_BASE_URL", "https://api.z.ai/api/paas/v4"), key: env("ZAI_API_KEY"), model: env("ZAI_MODEL", "glm-4.7-flash"), enabled: Boolean(env("ZAI_API_KEY")) },
    { id: "gemini", baseUrl: env("GEMINI_OPENAI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta/openai"), key: env("GEMINI_API_KEY"), model: env("GEMINI_OPENAI_MODEL", "gemini-2.5-flash-lite"), enabled: Boolean(env("GEMINI_API_KEY")) },
    { id: "modelscope", baseUrl: env("MODELSCOPE_BASE_URL", "https://api-inference.modelscope.cn/v1"), key: env("MODELSCOPE_API_KEY"), model: env("MODELSCOPE_MODEL", "Qwen/Qwen3.5-27B"), enabled: Boolean(env("MODELSCOPE_API_KEY")) },
    { id: "axforge", baseUrl: env("AXFORGE_BASE_URL", "https://api.axforge.ai/v1"), key: env("AXFORGE_API_KEY"), model: env("AXFORGE_MODEL", "qwen3.8-flash-next"), enabled: Boolean(env("AXFORGE_API_KEY")) && env("AXFORGE_FREE_ENABLED") === "true" },
    { id: "gonka", baseUrl: env("GONKA_BASE_URL", "https://proxy.gonkabroker.com/v1"), key: env("GONKA_API_KEY"), model: env("GONKA_MODEL", "MiniMaxAI/MiniMax-M2.7"), enabled: Boolean(env("GONKA_API_KEY")) },
    { id: "inpherio", baseUrl: env("INPHERIO_BASE_URL", "https://inpherio.co.uk/v1"), key: env("INPHERIO_API_KEY"), model: env("INPHERIO_MODEL", "qwen3.5:2b"), enabled: Boolean(env("INPHERIO_API_KEY")) && env("INPHERIO_FREE_ENABLED") === "true" },
    { id: "kilo", baseUrl: env("KILO_BASE_URL", "https://ai-gateway.kilo.ai/api/v1"), key: env("KILO_API_KEY"), model: env("KILO_MODEL", "kilo-auto/free"), enabled: env("KILO_FREE_ENABLED", "true") === "true" },
    { id: "ovh", baseUrl: env("OVH_BASE_URL", "https://oai.endpoints.kepler.ai.cloud.ovh.net/v1"), model: env("OVH_MODEL", "gpt-oss-20b"), enabled: env("OVH_ANONYMOUS_ENABLED", "true") === "true" },
  ];
  const order = env("LLM_PROVIDER_ORDER", "groq,openrouter,nvidia,zai,gemini,modelscope,axforge,gonka,inpherio,kilo,ovh").split(",").map((x) => x.trim().toLowerCase());
  return order.flatMap((id) => providers.filter((p) => p.id === id && p.enabled));
}

function statusOf(error: unknown): number | undefined {
  const status = (error as { status?: unknown })?.status;
  return typeof status === "number" ? status : undefined;
}
function retryAfterOf(error: unknown): string | undefined {
  const value = (error as { retryAfter?: unknown })?.retryAfter;
  return typeof value === "string" ? value : undefined;
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Some free gateways signal a daily quota in a 4xx body (sometimes HTTP 400).
 * Treat explicit quota/budget exhaustion as provider-local and continue failover.
 * Do not turn generic bad requests into retryable failures.
 */
export function isDailyBudgetExhaustion(error: unknown): boolean {
  const message = errorMessage(error).toLowerCase();
  return /daily (?:llm )?budget (?:has been )?reached|daily limit (?:has been )?reached|quota (?:has been )?exhausted|insufficient (?:daily )?quota|exceeded (?:the )?daily (?:request|token|budget) limit/.test(message);
}

async function requestProvider(provider: Provider, model: string, systemInstruction: string, prompt: string, schema: unknown): Promise<{ text?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } }> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (provider.key) headers.Authorization = `Bearer ${provider.key}`;
  if (provider.id === "openrouter") {
    headers["HTTP-Referer"] = env("OPENROUTER_SITE_URL", "https://kuroyoutube-ai.vercel.app");
    headers["X-Title"] = "KURO YouTube AI";
  }
  const reservation = await reserveProviderUsage(provider.id, `${systemInstruction}\n${prompt}\n${JSON.stringify(schema)}`);
  let settled = false;
  try {
    const response = await fetch(`${provider.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.6,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `${systemInstruction}\n\nReturn a single valid JSON object matching this schema:\n${JSON.stringify(schema)}` },
          { role: "user", content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
    });
    const payload = await response.json().catch(() => null) as
      | { choices?: Array<{ message?: { content?: string | null } }>; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string } }
      | null;
    if (!response.ok) throw Object.assign(new Error(payload?.error?.message || `${provider.id} API returned HTTP ${response.status}`), { status: response.status, retryAfter: response.headers.get("retry-after") ?? undefined });
    await settleProviderUsage(reservation, { inputTokens: payload?.usage?.prompt_tokens, outputTokens: payload?.usage?.completion_tokens });
    settled = true;
    return { text: payload?.choices?.[0]?.message?.content ?? undefined, usage: payload?.usage };
  } catch (error) {
    if (!settled) await releaseProviderUsage(reservation).catch(() => undefined);
    throw error;
  }
}

export async function generateGeminiJson<T>(request: GeminiJsonRequest<T>): Promise<{ model: string; value: T }> {
  if (request.parts?.length) throw new PipelineError("PROVIDER", "The configured text LLM providers accept text prompts only. Convert media to a transcript or use a dedicated multimodal provider.");
  const retryDelayMs = request.retryDelayMs ?? 1200;
  const failures: string[] = [];

  // Preserve the injectable Gemini-shaped client for unit tests and legacy callers.
  if (request.client) {
    // Preserve legacy model-by-model retry behavior for injected Gemini clients.
    // Parse/schema failures retry the same model; quota errors advance to the next model.
    for (const model of request.models ?? geminiModels()) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const response = await request.client.models.generateContent({ model, contents: request.prompt, config: {
            ...request.config, systemInstruction: request.systemInstruction, responseMimeType: "application/json", responseJsonSchema: request.responseJsonSchema,
          } });
          try {
            return { model, value: request.parse(response.text) };
          } catch (error) {
            failures.push(`${model} (attempt ${attempt}): ${errorMessage(error)}`);
            if (attempt === 2) break;
            await sleep(retryDelayMs);
          }
        } catch (error) {
          const status = statusOf(error);
          failures.push(status
            ? `${model} (attempt ${attempt}): ${errorMessage(error)}`
            : `${model} (attempt ${attempt}): ${errorMessage(error)}`);
          if (status === 400 || status === 401 || status === 403) {
            throw new PipelineError("PROVIDER", `${model} rejected the request (${status}): ${errorMessage(error)}`, { cause: error });
          }
          if (status === 429 || status === 408 || (status && status >= 500)) break;
          if (attempt === 2) break;
          await sleep(retryDelayMs);
        }
      }
    }
  } else {
    const providers = configuredFreeProviders();
    if (!providers.length) throw new PipelineError("CONFIG", "No free LLM provider is configured. Add GROQ_API_KEY or another provider key in Vercel Environment Variables.");
    for (const provider of providers) {
      const remaining = await sharedProviderCooldownRemaining(provider.id);
      if (remaining > 0) {
        failures.push(`${provider.id}: cooling down for ${Math.ceil(remaining / 1000)}s after a transient failure`);
        continue;
      }
      // Legacy request.models overrides applied to Groq only; other providers must use their own model IDs.
      const models = provider.id === "groq" && request.models?.length ? request.models : [provider.model];
      for (const model of models) {
        try {
          const response = await requestProvider(provider, model, request.systemInstruction, request.prompt, request.responseJsonSchema);
          await clearSharedProviderFailure(provider.id);
          return { model: `${provider.id}/${model}`, value: request.parse(response.text) };
        } catch (error) {
          const status = statusOf(error);
          failures.push(`${provider.id}/${model}: ${errorMessage(error)}`);
          // Explicit daily-budget exhaustion is provider-local even when a gateway returns HTTP 400.
          // Move on to the next eligible free provider; never enable a paid fallback.
          if (isDailyBudgetExhaustion(error)) break;
          // Credentials/configuration or unsupported endpoint: skip this provider, never expose secrets.
          if (status === 400 || status === 401 || status === 403 || status === 404) break;
          // Respect provider quota windows and move immediately to the next provider rather than
          // hammering another model on the same exhausted account.
          if (status === 429 || status === 408 || (status !== undefined && status >= 500 && status <= 599)) {
            const cooldown = await recordSharedProviderFailure(provider.id, status, retryAfterOf(error));
            failures.push(`${provider.id}: cooling down for ${Math.ceil(cooldown / 1000)}s`);
            break;
          }
          break;
        }
      }
    }
  }
  throw new PipelineError("PROVIDER", `${request.task} failed on every configured free LLM provider:\n${failures.join("\n")}`);
}
