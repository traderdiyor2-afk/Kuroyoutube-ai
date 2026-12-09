import { secretsMatch } from "./crypto";

/**
 * External workers authenticate with X-Runner-Token. Authorization: Bearer remains
 * supported for older render, GPU, and Pinterest workers.
 */
const MIN_SECRET_LENGTH = 32;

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

export function rejectUnlessRunner(request: Request): Response | null {
  return rejectUnlessBearer(request, "RENDER_WEBHOOK_SECRET");
}
