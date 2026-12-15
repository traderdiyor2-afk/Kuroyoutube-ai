import { NextResponse } from "next/server";
import { isOperator } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Read-only office telemetry. This endpoint reports persisted pipeline activity only;
 * role profiles are never promoted to "working" without a real task/project/heartbeat.
 */
export async function GET() {
  if (!(await isOperator())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const staleAfter = new Date(now.getTime() - 2 * 60 * 1000);
  const [tasks, projects, heartbeats, clips] = await Promise.all([
    prisma.directorTask.findMany({
      where: { status: { in: ["QUEUED", "RUNNING", "FAILED"] } },
      orderBy: { updatedAt: "desc" },
      take: 30,
      select: {
        id: true, action: true, status: true, source: true,
        startedAt: true, finishedAt: true, createdAt: true, updatedAt: true,
        error: true, result: true,
      },
    }),
    prisma.videoProject.findMany({
      where: { status: { in: ["QUEUED_FOR_RENDER", "RENDERING", "RENDERED", "FAILED"] } },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: {
        id: true, topic: true, status: true, renderRunId: true,
        renderStartedAt: true, renderFinishedAt: true, lastError: true, updatedAt: true,
      },
    }),
    prisma.workerHeartbeat.findMany({
      orderBy: { seenAt: "desc" },
      select: { engine: true, seenAt: true, creditsLeft: true },
    }),
    prisma.clipJob.findMany({
      where: { status: { in: ["ANALYZING", "RENDERING", "FAILED", "REVIEW"] } },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: { id: true, sourceTitle: true, status: true, renderRunId: true, lastError: true, updatedAt: true },
    }),
  ]);

  const activeHeartbeats = heartbeats.filter((item) => item.seenAt >= staleAfter);
  const counts = {
    queued: tasks.filter((item) => item.status === "QUEUED").length,
    runningTasks: tasks.filter((item) => item.status === "RUNNING").length,
    failedTasks: tasks.filter((item) => item.status === "FAILED").length,
    renderingProjects: projects.filter((item) => item.status === "RENDERING").length,
    queuedRenders: projects.filter((item) => item.status === "QUEUED_FOR_RENDER").length,
    activeWorkers: activeHeartbeats.length,
    reviewClips: clips.filter((item) => item.status === "REVIEW").length,
  };

  return NextResponse.json({
    generatedAt: now.toISOString(),
    staleAfter: staleAfter.toISOString(),
    counts,
    tasks,
    projects,
    clips,
    workers: heartbeats.map((worker) => ({
      ...worker,
      online: worker.seenAt >= staleAfter,
    })),
    policy: {
      source: "persisted_database_records",
      simulatedActivity: false,
      autoPublishChanged: false,
      approvalGateChanged: false,
    },
  });
}
