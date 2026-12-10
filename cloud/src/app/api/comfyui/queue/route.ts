import { z } from "zod";
import { PipelineError } from "@/lib/errors";
import { rejectUnlessBearer } from "@/lib/runnerAuth";
import { queueSceneClip } from "@/services/wan2gp";
export const dynamic = "force-dynamic";
const Body = z.object({ sceneId: z.string().min(1), prompt: z.string().max(1500).optional() });
/** Queue one scene for ComfyUI. Authenticated with the worker secret; never exposed publicly. */
export async function POST(request: Request): Promise<Response> {
  const denied = rejectUnlessBearer(request, "COMFYUI_WORKER_SECRET");
  if (denied) return denied;
  let payload: unknown;
  try { payload = await request.json(); } catch { return Response.json({ error: "Body must be JSON" }, { status: 400 }); }
  const parsed = Body.safeParse(payload);
  if (!parsed.success) return Response.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  try {
    const scene = await queueSceneClip(parsed.data.sceneId, parsed.data.prompt, "COMFYUI");
    return Response.json({ queued: true, sceneId: scene.id, engine: "COMFYUI" });
  } catch (error) {
    if (error instanceof PipelineError) return Response.json({ error: error.message, code: error.code }, { status: error.httpStatus });
    console.error("ComfyUI queue failed", error);
    return Response.json({ error: "Internal error" }, { status: 500 });
  }
}
