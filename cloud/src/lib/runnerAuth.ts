import { createPublicKey, verify as verifySignature } from "node:crypto";
import { secretsMatch } from "./crypto";

/**
 * GitHub Actions OIDC lets our own workflows authenticate without copying a long-lived secret
 * into GitHub repository settings. The legacy bearer secret remains for Colab/GPU workers.
 */
const MIN_SECRET_LENGTH = 32;
const OIDC_ISSUER = "https://token.actions.githubusercontent.com";
const OIDC_AUDIENCE = "kuroyoutube-ai";
const OIDC_REPOSITORY = "traderdiyor2-afk/Kuroyoutube-ai";
const OIDC_REPOSITORY_OWNER_ID = "365525442";
const OIDC_REPOSITORY_ID = "1485666242";
const OIDC_REF = "refs/heads/claude/epic-cannon-4u9o4s";
const OIDC_WORKFLOW_EVENTS = new Map<string, ReadonlySet<string>>([
  [`${OIDC_REPOSITORY}/.github/workflows/render-video.yml@${OIDC_REF}`, new Set(["repository_dispatch", "workflow_dispatch"])],
  [`${OIDC_REPOSITORY}/.github/workflows/autopilot.yml@${OIDC_REF}`, new Set(["repository_dispatch", "workflow_dispatch"])],
  [`${OIDC_REPOSITORY}/.github/workflows/clip-video.yml@${OIDC_REF}`, new Set(["repository_dispatch", "workflow_dispatch"])],
  [`${OIDC_REPOSITORY}/.github/workflows/kokoro-voice-worker.yml@${OIDC_REF}`, new Set(["schedule", "push", "workflow_dispatch"])],
]);

type GitHubJwk = { kid: string; kty: string; n: string; e: string; use?: string; alg?: string };
let jwksCache: { keys: GitHubJwk[]; expiresAt: number } | null = null;

async function githubSigningKeys(): Promise<GitHubJwk[]> {
  if (jwksCache && jwksCache.expiresAt > Date.now()) return jwksCache.keys;
  const response = await fetch(`${OIDC_ISSUER}/.well-known/jwks`, { cache: "no-store" });
  if (!response.ok) throw new Error(`GitHub OIDC key lookup returned HTTP ${response.status}`);
  const body = await response.json() as { keys?: GitHubJwk[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) throw new Error("GitHub OIDC returned no signing keys");
  jwksCache = { keys: body.keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  return body.keys;
}

/** Validate signature, issuer, audience, repository, default branch and the exact allowed workflows. */
export async function verifyGitHubActionsOidcToken(token: string): Promise<boolean> {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8")) as { alg?: string; kid?: string };
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
      iss?: string; aud?: string | string[]; exp?: number; nbf?: number;
      repository?: string; repository_owner?: string; repository_id?: string | number;
      repository_owner_id?: string | number; ref?: string; sub?: string;
      workflow_ref?: string; event_name?: string;
    };
    if (header.alg !== "RS256" || !header.kid) return false;
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== OIDC_ISSUER || !audiences.includes(OIDC_AUDIENCE)) return false;
    if (!claims.exp || claims.exp < now - 30 || (claims.nbf && claims.nbf > now + 30)) return false;
    if (claims.repository !== OIDC_REPOSITORY || claims.repository_owner !== "traderdiyor2-afk") return false;
    if (String(claims.repository_id) !== OIDC_REPOSITORY_ID || String(claims.repository_owner_id) !== OIDC_REPOSITORY_OWNER_ID) return false;
    const immutableSubject = `repo:traderdiyor2-afk@${OIDC_REPOSITORY_OWNER_ID}/Kuroyoutube-ai@${OIDC_REPOSITORY_ID}:ref:${OIDC_REF}`;
    if (claims.ref !== OIDC_REF || claims.sub !== immutableSubject) return false;
    const allowedEvents = claims.workflow_ref ? OIDC_WORKFLOW_EVENTS.get(claims.workflow_ref) : undefined;
    if (!allowedEvents || !claims.event_name || !allowedEvents.has(claims.event_name)) return false;

    const jwk = (await githubSigningKeys()).find((key) => key.kid === header.kid);
    if (!jwk || jwk.kty !== "RSA" || (jwk.use && jwk.use !== "sig")) return false;
    const publicKey = createPublicKey({ key: jwk as never, format: "jwk" });
    return verifySignature("RSA-SHA256", Buffer.from(`${parts[0]}.${parts[1]}`), publicKey, Buffer.from(parts[2], "base64url"));
  } catch {
    return false;
  }
}

export function rejectUnlessBearer(request: Request, secretEnv: string): Response | null {
  const secret = process.env[secretEnv]?.trim() ?? "";
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    console.error(`${secretEnv} is missing or shorter than ${MIN_SECRET_LENGTH} characters`);
    return Response.json({ error: "Runner access is not configured" }, { status: 503 });
  }
  const runnerToken = request.headers.get("x-runner-token")?.trim() ?? "";
  const authorization = request.headers.get("authorization") ?? "";
  const bearerToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const provided = runnerToken || bearerToken;
  const matches = Boolean(provided) && secretsMatch(provided, secret);
  if (!matches) {
    const diagnostic = request.headers.get("x-runner-diagnostic") === "trendkuro-auth-check-v1";
    console.warn(`Runner authentication rejected for ${secretEnv}; customHeader=${Boolean(runnerToken)}; bearerHeader=${Boolean(bearerToken)}; tokenMatches=${matches}`);
    return Response.json({
      error: "Unauthorized",
      ...(diagnostic ? {
        diagnostic: {
          runnerHeaderReceived: Boolean(runnerToken),
          bearerHeaderReceived: Boolean(bearerToken),
          serverSecretConfigured: Boolean(secret),
          serverSecretLengthValid: secret.length >= MIN_SECRET_LENGTH,
          suppliedTokenMatches: matches
        }
      } : {})
    }, { status: 401 });
  }
  return null;
}

export async function rejectUnlessRunner(request: Request): Promise<Response | null> {
  const authorization = request.headers.get("authorization") ?? "";
  const bearerToken = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const secret = process.env.RENDER_WEBHOOK_SECRET?.trim() ?? "";
  if (bearerToken && secret.length >= MIN_SECRET_LENGTH && secretsMatch(bearerToken, secret)) return null;
  if (bearerToken && await verifyGitHubActionsOidcToken(bearerToken)) return null;
  return rejectUnlessBearer(request, "RENDER_WEBHOOK_SECRET");
}
