import { generateKeyPairSync, sign } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { rejectUnlessRunner, verifyGitHubActionsOidcToken } from "./runnerAuth";

const REPOSITORY = "traderdiyor2-afk/Kuroyoutube-ai";
const REF = "refs/heads/claude/epic-cannon-4u9o4s";
const REPOSITORY_ID = "1485666242";
const REPOSITORY_OWNER_ID = "365525442";
const IMMUTABLE_SUBJECT = `repo:traderdiyor2-afk@${REPOSITORY_OWNER_ID}/Kuroyoutube-ai@${REPOSITORY_ID}:ref:${REF}`;
const SECRET = "r".repeat(40);
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = publicKey.export({ format: "jwk" });

function token(overrides: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT", kid: "test-key" })).toString("base64url");
  const claims = Buffer.from(JSON.stringify({
    iss: "https://token.actions.githubusercontent.com",
    aud: "kuroyoutube-ai",
    exp: now + 300,
    nbf: now - 5,
    repository: REPOSITORY,
    repository_owner: "traderdiyor2-afk",
    repository_id: REPOSITORY_ID,
    repository_owner_id: REPOSITORY_OWNER_ID,
    ref: REF,
    sub: IMMUTABLE_SUBJECT,
    workflow_ref: `${REPOSITORY}/.github/workflows/render-video.yml@${REF}`,
    event_name: "repository_dispatch",
    ...overrides,
  })).toString("base64url");
  const signature = sign("RSA-SHA256", Buffer.from(`${header}.${claims}`), privateKey).toString("base64url");
  return `${header}.${claims}.${signature}`;
}

const request = (bearer: string) => new Request("https://studio.example/api/render/webhook", {
  method: "POST",
  headers: { authorization: `Bearer ${bearer}` },
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GitHub Actions OIDC runner authentication", () => {
  it("accepts a signed token from the repository's allowed render workflow", async () => {
    vi.stubEnv("RENDER_WEBHOOK_SECRET", SECRET);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      keys: [{ ...jwk, kid: "test-key", use: "sig", alg: "RS256" }],
    })));
    const signed = token();
    expect(await verifyGitHubActionsOidcToken(signed)).toBe(true);
    expect(await rejectUnlessRunner(request(signed))).toBeNull();
  });

  it("rejects a token from another repository, repository ID, or workflow", async () => {
    vi.stubEnv("RENDER_WEBHOOK_SECRET", SECRET);
    expect(await verifyGitHubActionsOidcToken(token({ repository: "attacker/other-repo" }))).toBe(false);
    expect(await verifyGitHubActionsOidcToken(token({ repository_id: "999999999" }))).toBe(false);
    expect(await verifyGitHubActionsOidcToken(token({ repository_owner_id: "999999999" }))).toBe(false);
    expect(await verifyGitHubActionsOidcToken(token({ sub: `repo:${REPOSITORY}:ref:${REF}` }))).toBe(false);
    expect(await verifyGitHubActionsOidcToken(token({ workflow_ref: `${REPOSITORY}/.github/workflows/unknown.yml@${REF}` }))).toBe(false);
  });

  it("accepts scheduled Kokoro and dispatched clip worker OIDC tokens only for allowed events", async () => {
    vi.stubEnv("RENDER_WEBHOOK_SECRET", SECRET);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      keys: [{ ...jwk, kid: "test-key", use: "sig", alg: "RS256" }],
    })));
    const kokoroWorkflow = `${REPOSITORY}/.github/workflows/kokoro-voice-worker.yml@${REF}`;
    const clipWorkflow = `${REPOSITORY}/.github/workflows/clip-video.yml@${REF}`;
    expect(await verifyGitHubActionsOidcToken(token({ workflow_ref: kokoroWorkflow, event_name: "schedule" }))).toBe(true);
    expect(await verifyGitHubActionsOidcToken(token({ workflow_ref: clipWorkflow, event_name: "repository_dispatch" }))).toBe(true);
    expect(await verifyGitHubActionsOidcToken(token({ workflow_ref: kokoroWorkflow, event_name: "pull_request" }))).toBe(false);
  });

  it("keeps the existing Vercel bearer-secret path working for Supabase Cron", async () => {
    vi.stubEnv("RENDER_WEBHOOK_SECRET", SECRET);
    expect(await rejectUnlessRunner(request(SECRET))).toBeNull();
  });
});
