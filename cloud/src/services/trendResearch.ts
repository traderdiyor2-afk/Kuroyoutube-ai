import { PipelineError, errorMessage } from "@/lib/errors";

export interface TrendEvidence {
  title: string;
  url: string;
  summary: string;
  publishedAt: string | null;
  source: "news" | "web";
}

const MAX_SUMMARY_CHARS = 420;
const VALID_URL = /^https:\/\//i;
const GOOGLE_NEWS_RSS = "https://news.google.com/rss/search";

/** Decode the small set of XML entities commonly found in RSS text and descriptions. */
function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n: string) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function rssText(item: string, tag: string): string {
  const match = item.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXml(match[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() : "";
}

/** Keep search focused on TrendKuro's actual coverage rather than its long channel description. */
export function trendSearchQuery(niche: string): string {
  const text = niche.toLowerCase();
  if (/gaming|internet culture|viral creator|entertainment release/.test(text)) {
    return '(gaming OR video games OR viral creator OR internet culture OR entertainment trailer) when:7d';
  }
  return `${niche.trim()} latest trending when:7d`.slice(0, 320);
}

/**
 * Search recent headlines through Google News RSS. It is keyless, has no paid API dependency,
 * and returns source links as research leads rather than verified facts.
 */
export async function searchTrendEvidence(
  niche: string,
  audience?: string | null,
  options: { fetcher?: typeof fetch } = {},
): Promise<TrendEvidence[]> {
  void audience; // Demographics are not useful as search keywords.\n  const fetcher = options.fetcher ?? fetch;
  const query = trendSearchQuery(niche);
  const url = new URL(GOOGLE_NEWS_RSS);
  url.searchParams.set("q", query);
  url.searchParams.set("hl", "en-US");
  url.searchParams.set("gl", "US");
  url.searchParams.set("ceid", "US:en");

  let response: Response;
  try {
    response = await fetcher(url.toString(), {
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
  } catch (error) {
    throw new PipelineError("PROVIDER", `Free trend RSS could not connect: ${errorMessage(error)}`, { cause: error });
  }
  if (!response.ok) {
    throw new PipelineError("PROVIDER", `Free trend RSS returned HTTP ${response.status}.`);
  }

  const xml = await response.text();
  const results: TrendEvidence[] = [];
  const seen = new Set<string>();
  for (const match of xml.matchAll(/<item\b[^>]*>([\\s\\S]*?)<\/item>/gi)) {
    const item = match[1];
    const title = rssText(item, "title");
    const link = rssText(item, "link");
    const summary = rssText(item, "description").slice(0, MAX_SUMMARY_CHARS);
    const publishedAt = rssText(item, "pubDate") || null;
    if (!title || !VALID_URL.test(link) || seen.has(link)) continue;
    seen.add(link);
    results.push({ title: title.slice(0, 180), url: link, summary, publishedAt, source: "news" });
    if (results.length >= 10) break;
  }
  return results;
}
