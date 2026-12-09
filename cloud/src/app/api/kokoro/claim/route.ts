import { rejectUnlessBearer } from "@/lib/runnerAuth";
import { PipelineError } from "@/lib/errors";
import { claimKokoroVoice } from "@/services/kokoroVoice";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const denied = rejectUnlessBearer(request, "RENDER_WEBHOOK_SECRET");
  if (denied) return denied;
  try { const job = await claimKokoroVoice(); return job ? Response.json(job) : new Response(null, { status: 204 }); }
  catch (error) { if (error instanceof PipelineError) return Response.json({ error: error.message }, { status: error.httpStatus }); console.error("Kokoro claim failed", error); return Response.json({ error: "Internal error" }, { status: 500 }); }
}
