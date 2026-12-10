import { PipelineError } from "@/lib/errors";
import { rejectUnlessBearer } from "@/lib/runnerAuth";
import { claimNextClip } from "@/services/wan2gp";
export const dynamic = "force-dynamic";
export async function POST(request: Request): Promise<Response> {
  const denied = rejectUnlessBearer(request, "COMFYUI_WORKER_SECRET");
  if (denied) return denied;
  try {
    const job = await claimNextClip(new Date(), "COMFYUI");
    return job ? Response.json(job) : new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof PipelineError) return Response.json({ error: error.message, code: error.code }, { status: error.httpStatus });
    console.error("ComfyUI claim failed", error);
    return Response.json({ error: "Internal error" }, { status: 500 });
  }
}
