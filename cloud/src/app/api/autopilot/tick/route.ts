import { errorMessage } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { rejectUnlessRunner } from "@/lib/runnerAuth";
import { autopilotTick } from "@/services/autopilot";

/**
 * Run a bounded batch of autopilot steps. Supabase Cron calls this every five minutes;
 * the batch keeps the queue moving without requiring GitHub Actions secrets.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_STEPS_PER_REQUEST = 8;
const MAX_BATCH_MS = 240_000;

export async function POST(request: Request): Promise<Response> {
  const denied = await rejectUnlessRunner(request);
  if (denied) return denied;
  const startedAt = Date.now();
  const steps = [];
  try {
    let result = await autopilotTick();
    steps.push(result);
    while (result.more && steps.length < MAX_STEPS_PER_REQUEST && Date.now() - startedAt < MAX_BATCH_MS) {
      result = await autopilotTick();
      steps.push(result);
    }
    return Response.json({
      ...result,
      message: steps.map((step) => `[${step.action}] ${step.message}`).join("\\n"),
      stepsProcessed: steps.length,
      more: result.more,
    });
  } catch (error) {
    console.error("Autopilot batch failed", error);
    await prisma.autopilotEvent
      .create({ data: { level: "error", action: "error", message: `Autopilot batch crashed: ${errorMessage(error)}` } })
      .catch(() => {});
    return Response.json({ action: "error", message: errorMessage(error), more: false, stepsProcessed: steps.length }, { status: 500 });
  }
}
