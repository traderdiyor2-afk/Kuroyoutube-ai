import { runnerAuthorization } from "../src/worker/webhookClient";
import { findMomentsWithAutoClip } from "../src/services/autoClipFallback";

const appUrl = required("APP_URL").replace(/\/+$/, "");
const jobId = required("JOB_ID");
const runId = required("GITHUB_RUN_ID");
const secret = process.env.RENDER_WEBHOOK_SECRET?.trim() ?? "";

function required(key: string): string {
  const value = process.env[key]?.trim();
  if (!value) throw new Error(`${key} is not set`);
  return value;
}

async function send<T>(event: string, extra: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(`${appUrl}/api/clips/webhook`, {
    method: "POST",
    headers: { Authorization: await runnerAuthorization(secret), "Content-Type": "application/json" },
    body: JSON.stringify({ event, jobId, runId, ...extra }),
    signal: AbortSignal.timeout(60_000),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`${event} webhook returned ${response.status}: ${body.slice(0, 500)}`);
  return JSON.parse(body) as T;
}

async function main() {
  const order = await send<{
    videoId: string; title: string; durationSeconds: number | null;
    count: number; minSeconds: number; maxSeconds: number;
  }>("analysis-started");
  const moments = await findMomentsWithAutoClip({
    videoId: order.videoId,
    title: order.title,
    durationSeconds: order.durationSeconds,
    count: order.count,
    minSeconds: order.minSeconds,
    maxSeconds: order.maxSeconds,
  });
  if (!moments?.length) throw new Error("AutoClip returned no moments.");
  await send("analysis-done", { moments, source: "autoclip" });
  console.log(`[clip-analysis] Found ${moments.length} moments for ${order.title}`);
}

main().catch(async (error) => {
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 4000);
  console.error(message);
  await send("analysis-failed", { error: message }).catch((reportError) => console.error("Could not report analysis failure:", reportError));
  process.exitCode = 1;
});
