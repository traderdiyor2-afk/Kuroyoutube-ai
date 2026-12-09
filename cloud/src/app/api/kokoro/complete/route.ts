import { z } from "zod";
import { rejectUnlessBearer } from "@/lib/runnerAuth";
import { PipelineError } from "@/lib/errors";
import { completeKokoroVoice, KokoroReportSchema } from "@/services/kokoroVoice";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const denied = rejectUnlessBearer(request, "RENDER_WEBHOOK_SECRET");
  if (denied) return denied;
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Body must be JSON" }, { status: 400 }); }
  const parsed = KokoroReportSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  try { return Response.json(await completeKokoroVoice(parsed.data)); }
  catch (error) { if (error instanceof PipelineError) return Response.json({ error: error.message, code: error.code }, { status: error.httpStatus }); console.error("Kokoro complete failed", error); return Response.json({ error: "Internal error" }, { status: 500 }); }
}
