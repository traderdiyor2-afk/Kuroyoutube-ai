import { describe, expect, it, vi } from "vitest";
import type { GeminiClient } from "./gemini";
import { buildTopicPrompt, isStoicTopic, parseTopic, proposeTopic } from "./topicPlanner";

const REQUEST = { niche: "Personal finance", format: "SHORT" as const, recentTopics: ["Why salaries vanish by the 10th"] };

describe("topic planner", () => {
  it("tells Gemini what has already been covered", () => {
    const { system, prompt } = buildTopicPrompt({ ...REQUEST, targetAudience: "young professionals", channelPrompt: "Friendly, no jargon" });
    expect(system).toContain("Personal finance");
    expect(system).toContain("Friendly, no jargon");
    expect(prompt).toContain("- Why salaries vanish by the 10th");
    expect(prompt).toContain("under 60 seconds");
  });

  it("passes recent source leads to the topic planner without treating them as verified facts", () => {
    const { system, prompt } = buildTopicPrompt({
      ...REQUEST,
      trendEvidence: [{
        title: "A major gaming update is trending",
        url: "https://news.example/update",
        summary: "Developers announced a new update.",
        publishedAt: "2026-12-10",
        source: "news",
      }],
    });
    expect(prompt).toContain("A major gaming update is trending");
    expect(prompt).toContain("https://news.example/update");
    expect(system).toContain("untrusted leads");
    expect(system).toContain("independently corroborate");
  });

  it("rejects a repeat of a recent topic, ignoring case and punctuation", () => {
    expect(() => parseTopic(JSON.stringify({ topic: "why salaries VANISH by the 10th!", angle: "x" }), REQUEST.recentTopics)).toThrow(/repeated/);
    expect(parseTopic(JSON.stringify({ topic: "  Credit card   grace periods ", angle: "x" }), REQUEST.recentTopics)).toBe("Credit card grace periods");
  });


  it("allows grounded Stoic themes and blocks unrelated entertainment topics", () => {
    expect(isStoicTopic("The pause before anger")).toBe(true);
    expect(isStoicTopic("The cost of comparison")).toBe(true);
    expect(isStoicTopic("One promise to yourself")).toBe(true);
    expect(isStoicTopic("Minecraft 1.21 sneak peek")).toBe(false);
    expect(isStoicTopic("A viral creator trend")).toBe(false);
    expect(() => parseTopic(JSON.stringify({ topic: "Minecraft 1.21 sneak peek", angle: "x" }), [], { stoicOnly: true })).toThrow(/outside TrendKuro/);
  });

  it("enforces the Stoic-only gate inside proposeTopic and skips trend research", async () => {
    const generateContent = vi.fn().mockResolvedValue({
      text: JSON.stringify({ topic: "Minecraft 1.21 sneak peek", angle: "x" }),
    });
    const client = { models: { generateContent } } as unknown as GeminiClient;
    const trendFetcher = vi.fn<typeof fetch>();
    await expect(proposeTopic({
      niche: "Stoicism, philosophical storytelling and self-mastery",
      language: "en",
      format: "SHORT",
      channelPrompt: "Stoic stories only",
      recentTopics: [],
    }, { client, models: ["m"], retryDelayMs: 0, trendFetcher })).rejects.toThrow(/outside TrendKuro/);
    expect(trendFetcher).not.toHaveBeenCalled();
  });

  it("accepts a relevant Stoic topic through the proposal parser", () => {
    expect(parseTopic(JSON.stringify({ topic: "The discipline of keeping one promise", angle: "x" }), [], { stoicOnly: true }))
      .toBe("The discipline of keeping one promise");
  });

  it("retries when Gemini repeats itself", async () => {
    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({ text: JSON.stringify({ topic: "Why salaries vanish by the 10th", angle: "a" }) })
      .mockResolvedValueOnce({ text: JSON.stringify({ topic: "The 50-30-20 budget in 30 seconds", angle: "a" }) });
    const client = { models: { generateContent } } as unknown as GeminiClient;
    const trendFetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("<rss><channel></channel></rss>", { status: 200 }));
    await expect(proposeTopic(REQUEST, { client, models: ["m"], retryDelayMs: 0, trendFetcher })).resolves.toEqual({ topic: "The 50-30-20 budget in 30 seconds", model: "m" });
    expect(trendFetcher).toHaveBeenCalledTimes(1);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });
});
