import { describe, expect, it, vi } from "vitest";
import { searchTrendEvidence } from "./trendResearch";

describe("searchTrendEvidence", () => {
  it("uses a zero-cost fallback when Firecrawl is not configured", async () => {
    const fetcher = vi.fn();
    await expect(searchTrendEvidence("gaming", null, { apiKey: "", fetcher })).resolves.toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("requests recent news and web leads, deduplicates URLs and rejects unsafe URLs", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      success: true,
      data: {
        news: [
          { title: "New game update", url: "https://news.example/game", description: "A new update was announced.", publishedDate: "2026-12-10" },
          { title: "Unsafe", url: "javascript:alert(1)", description: "Ignore" },
        ],
        web: [
          { title: "Duplicate result", url: "https://news.example/game", description: "Duplicate" },
          { title: "Creator trend", url: "https://creators.example/story", snippet: "Creators are responding." },
        ],
      },
    }), { status: 200 }));

    const results = await searchTrendEvidence("gaming and internet culture", "English-speaking viewers", { apiKey: "fc-test", fetcher });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe("https://api.firecrawl.dev/v2/search");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer fc-test" });
    expect(JSON.parse(String(init?.body))).toMatchObject({
      query: "gaming and internet culture latest developments trending news for English-speaking viewers",
      sources: ["news", "web"],
      limit: 5,
      tbs: "qdr:w",
    });
    expect(results).toHaveLength(2);
    expect(results[0]).toMatchObject({ title: "New game update", source: "news", publishedAt: "2026-12-10" });
    expect(results[1]).toMatchObject({ title: "Creator trend", source: "web" });
  });

  it("returns a provider error for a failed Firecrawl response", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("rate limited", { status: 429 }));
    await expect(searchTrendEvidence("gaming", null, { apiKey: "fc-test", fetcher })).rejects.toThrow(/HTTP 429/);
  });
});
