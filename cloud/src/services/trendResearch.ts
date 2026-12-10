import { optionalEnv } from "@/lib/env";
import { PipelineError } from "@/lib/errors";

export interface TrendEvidence {
  title: string;
  url: string;
  summary: string;
  publishedAt: string | null;
  source: "news" | "web";
}

interface FirecrawlResult {
  title?: string;
  url?: string;
  description?: string;
  snippet?: string;
  markdown?: string;
  publishedDate?: string;
  date?: string;
}

interface FirecrawlSearchResponse {
  success?: boolean;
  data?: { web?: FirecrawlResult[]; news?: FirecrawlResult[] };
}

const MAX_SUMMARY_CHARS = 420;
const VALID_URL = /^https:\/\//i;

/** Search recent news and web coverage. No key means a zero-cost graceful fallback. */
export async function searchTrendEvidence(
  niche: string,
  audience?: string | null,
  options: { apiKey?: string; fetcher?: typeof fetch } = {},
): Promise<TrendEvidence[]> {
  const apiKey = options.apiKey ?? optionalEnv("FIRECRAWL_API_KEY");
  if (!apiKey) return [];
  const query = [
    niche.trim(),
    "latest developments trending news",
    audience?.trim() ? `for ${audience.trim()}` : "",
  ].filter(Boolean).join(" ");
  const fetcher = options.fetcher ?? fetch;
  let response: Response;
  try {
    response = await fetcher("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, sources: ["news", "web"], limit: 5, tbs: "qdr:w" }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    throw new PipelineError("PROVIDER", `Firecrawl trend search could not connect: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 180);
    throw new PipelineError("PROVIDER", `Firecrawl trend search returned HTTP ${response.status}: ${detail}`);
  }
  const payload = (await response.json()) as FirecrawlSearchResponse;
  if (payload.success === false) throw new PipelineError("PROVIDER", "Firecrawl trend search reported an unsuccessful response.");

  const results: TrendEvidence[] = [];
  const seen = new Set<string>();
  for (const [source, items] of [["news", payload.data?.news ?? []], ["web", payload.data?.web ?? []]] as const) {
    for (const item of items) {
      const url = item.url?.trim() ?? "";
      const title = item.title?.replace(/\s+/g, " ").trim() ?? "";
      if (!VALID_URL.test(url) || !title || seen.has(url)) continue;
      seen.add(url);
      const summary = (item.description ?? item.snippet ?? item.markdown ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_SUMMARY_CHARS);
      results.push({
        title: title.slice(0, 180),
        url,
        summary,
        publishedAt: item.publishedDate ?? item.date ?? null,
        source,
      });
    }
  }
  return results.slice(0, 10);
}
