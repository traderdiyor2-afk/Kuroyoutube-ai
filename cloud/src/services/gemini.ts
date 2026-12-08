import { optionalEnv, requireEnv } from "@/lib/env";
import { PipelineError, errorMessage } from "@/lib/errors";

/**
 * Groq's OpenAI-compatible chat-completions API, shared by script writing and topic planning.
 * The legacy GeminiClient injection shape is kept for the existing unit-test seam.
 */

export type GeminiClient = {
  models: {
    generateContent: (request: {
      model: string;
      contents: string | Array<{ role: string; parts: Array<Record<string, unknown>> }>;
      config?: Record<string, unknown>;
    }) => Promise<{ text?: string }>;
  };
};

/** Gemini keys are retained only for the optional Gemini TTS voice provider. */
export function geminiApiKeys(env: Record<string, string | undefined> = process.env): string[] {
  const keys = [env.GEMINI_API_KEY, env.GEMINI_API_KEY_2, env.GEMINI_API_KEY_3, env.GEMINI_API_KEY_4, env.GEMINI_API_KEY_5]
    .map((key) => key?.trim())
    .filter((key): key is string => Boolean(key));
  return [...new Set(keys)];
}

export function groqModels(): string[] {
  return [...new Set([
    optionalEnv("GROQ_MODEL", "llama-3.3-70b-versatile"),
    optionalEnv("GROQ_FALLBACK_MODEL", "llama-3.1-8b-instant"),
  ])];
}

/** Models used only by the optional Gemini video-transcription fallback. */
export function geminiModels(): string[] {
  return [...new Set([
    optionalEnv("GEMINI_MODEL", "gemini-2.5-flash"),
    optionalEnv("GEMINI_FALLBACK_MODEL", "gemini-2.0-flash-lite"),
  ])];
}

const UNSUPPORTED_SCHEMA_KEYS = new Set(["$schema", "minLength", "maxLength", "pattern"]);

export function sanitizeSchema(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(sanitizeSchema);
  if (node && typeof node === "object") {
    return Object.fromEntries(
      Object.entries(node)
        .filter(([key]) => !UNSUPPORTED_SCHEMA_KEYS.has(key))
        .map(([key, value]) => [key, sanitizeSchema(value)]),
    );
  }
  return node;
}

export function parseJsonText(text: string | undefined): unknown {
  if (!text?.trim()) throw new Error("Groq returned an empty response");
  const json = text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/, "");
  try {
    return JSON.parse(json);
  } catch {
    throw new Error(`Groq returned invalid JSON: ${json.slice(0, 120)}...`);
  }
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

function httpStatusOf(error: unknown): number | undefined {
  const status = (error as { status?: unknown })?.status;
  return typeof status === "number" ? status : undefined;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function getGroqApiKey(): string {
  return requireEnv("GROQ_API_KEY");
}

async function requestGroq(model: string, systemInstruction: string, prompt: string, schema: unknown): Promise<string | undefined> {
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getGroqApiKey()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${systemInstruction}\n\nReturn a single valid JSON object matching this schema:\n${JSON.stringify(schema)}`,
        },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });

  const payload = await response.json().catch(() => null) as
    | { choices?: Array<{ message?: { content?: string | null } }>; error?: { message?: string } }
    | null;
  if (!response.ok) {
    const error = Object.assign(
      new Error(payload?.error?.message || `Groq API returned HTTP ${response.status}`),
      { status: response.status },
    );
    throw error;
  }
  return payload?.choices?.[0]?.message?.content ?? undefined;
}

export async function generateGeminiJson<T>(request: GeminiJsonRequest<T>): Promise<{ model: string; value: T }> {
  if (request.parts?.length) {
    throw new PipelineError("PROVIDER", "Groq text generation does not accept Gemini file/video parts. Remove the unsupported media input or use a text transcript.");
  }

  const models = [...new Set(request.models ?? groqModels())];
  if (!request.client) getGroqApiKey();
  const retryDelayMs = request.retryDelayMs ?? 1500;
  const failures: string[] = [];

  for (const model of models) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        let responseText: string | undefined;
        if (request.client) {
          const response = await request.client.models.generateContent({
            model,
            contents: request.prompt,
            config: {
              ...request.config,
              systemInstruction: request.systemInstruction,
              responseMimeType: "application/json",
              responseJsonSchema: request.responseJsonSchema,
            },
          });
          responseText = response.text;
        } else {
          responseText = await requestGroq(model, request.systemInstruction, request.prompt, request.responseJsonSchema);
        }
        return { model, value: request.parse(responseText) };
      } catch (error) {
        const status = httpStatusOf(error);
        failures.push(`${model} (attempt ${attempt}): ${errorMessage(error)}`);
        if (status === 400 || status === 401 || status === 403) {
          throw new PipelineError("PROVIDER", `Groq rejected the request (${status}): ${errorMessage(error)}`, { cause: error });
        }
        if (status === 429 || status === 404) break;
        if (attempt < 2) await sleep(retryDelayMs * attempt);
      }
    }
  }

  throw new PipelineError("PROVIDER", `${request.task} failed on every Groq model:\n${failures.join("\n")}`);
}
