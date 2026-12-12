import { timingSafeEqual } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const TaskSchema = z.object({
  action: z.enum(["research_topic", "create_video_draft", "generate_script", "inspect_project", "run_quality_check"]),
  payload: z.record(z.string(), z.unknown()).default({}),
  source: z.string().trim().min(1).max(40).default("chatgpt"),
});

function authorized(request: Request): boolean {
  const configured = process.env.KURO_DIRECTOR_API_KEY;
  const supplied = request.headers.get("authorization")?.replace(/^Bearer\\s+/i, "") ?? "";
  if (!configured || !supplied) return false;
  const a = Buffer.from(configured);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

function deny(request: Request): Response | null {
  if (!process.env.KURO_DIRECTOR_API_KEY) {
    return Response.json({ error: "Director bridge is not configured. Set KURO_DIRECTOR_API_KEY on the server." }, { status: 503 });
  }
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return null;
}

/** Read the shared director inbox. Secrets and private channel tokens are never returned. */
export async function GET(request: Request): Promise<Response> {
  const denied = deny(request);
  if (denied) return denied;
  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
  const tasks = await prisma.directorTask.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { id: true, source: true, action: true, payload: true, status: true, approvalRequired: true, approvedAt: true, startedAt: true, finishedAt: true, result: true, error: true, createdAt: true, updatedAt: true },
  });
  return Response.json({ tasks });
}

/** Create a task for KURO. This endpoint queues intent only; it never renders or publishes. */
export async function POST(request: Request): Promise<Response> {
  const denied = deny(request);
  if (denied) return denied;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = TaskSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: "Invalid task", details: parsed.error.flatten() }, { status: 400 });
  const task = await prisma.directorTask.create({
    data: {
      source: parsed.data.source,
      action: parsed.data.action,
      payload: parsed.data.payload as Prisma.InputJsonObject,
      status: "PENDING_APPROVAL",
      approvalRequired: true,
    },
    select: { id: true, source: true, action: true, payload: true, status: true, approvalRequired: true, createdAt: true },
  });
  return Response.json({ task, message: "Task saved. KURO must receive operator approval before execution." }, { status: 201 });
}
