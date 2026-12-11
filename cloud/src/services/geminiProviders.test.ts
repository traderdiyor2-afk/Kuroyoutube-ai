import { afterEach, describe, expect, it, vi } from "vitest";
import { configuredFreeProviders } from "./gemini";

afterEach(() => vi.unstubAllEnvs());

describe("configuredFreeProviders", () => {
  it("uses the documented anonymous Kilo free gateway without an API key", () => {
    vi.stubEnv("LLM_PROVIDER_ORDER", "kilo,ovh");
    vi.stubEnv("KILO_FREE_ENABLED", "true");
    vi.stubEnv("KILO_API_KEY", "");
    vi.stubEnv("KILO_BASE_URL", "");
    vi.stubEnv("KILO_MODEL", "");
    vi.stubEnv("OVH_ANONYMOUS_ENABLED", "false");

    expect(configuredFreeProviders()).toEqual([
      expect.objectContaining({
        id: "kilo",
        baseUrl: "https://ai-gateway.kilo.ai/api/v1",
        model: "kilo-auto/free",
        enabled: true,
      }),
    ]);
  });

  it("does not enable LLM7 as a free provider", () => {
    vi.stubEnv("LLM_PROVIDER_ORDER", "llm7,ovh");
    vi.stubEnv("LLM7_FREE_ENABLED", "true");
    vi.stubEnv("LLM7_API_KEY", "not-used");
    vi.stubEnv("OVH_ANONYMOUS_ENABLED", "false");

    expect(configuredFreeProviders()).toEqual([]);
  });
});
