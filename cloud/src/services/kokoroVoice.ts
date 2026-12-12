import { createHash } from "node:crypto";
import { z } from "zod";
import { ProjectStatus } from "@/generated/prisma/enums";
import { PipelineError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createSignedUpload, publicObjectUrl } from "@/lib/storage";
import { visualBriefQuality } from "./visualPlanner";

const LEASE_MS = 12 * 60 * 1000;
const MAX_ATTEMPTS = 4;
const CLAIMABLE = [ProjectStatus.SCRIPTED, ProjectStatus.FAILED];

export type KokoroStyle = "energetic" | "cinematic" | "documentary";
export interface KokoroVoiceProfile { style: KokoroStyle; voice: string; speed: number }

/** Select a consistent English narrator profile from the whole video topic and scene text. */
export function chooseKokoroVoiceProfile(topic: string, narration: string): KokoroVoiceProfile {
  const text = `${topic} ${narration}`.toLowerCase();
  if (/\b(gaming|gameplay|esports|tournament|viral|creator|streamer|challenge|reaction|shorts|trending|meme)\b/.test(text)) {
    return { style: "energetic", voice: "af_bella", speed: 1.07 };
  }
  if (/\b(mystery|mysterious|dark|secret|shocking|revealed|exposed|investigation|dramatic|scandal|controversy|disappear|haunting|legend)\b/.test(text)) {
    return { style: "cinematic", voice: "am_fenrir", speed: 0.96 };
  }
  return { style: "documentary", voice: "af_heart", speed: 1.0 };
}

function objectPath(sceneId: string, claimedAt: Date) {
  const hash = createHash("sha256").update(sceneId + "\\0" + claimedAt.toISOString()).digest("hex").slice(0, 16);
  return `kokoro/${sceneId}/${hash}.mp3`;
}

export async function queueKokoroVoice(sceneId: string) {
  await prisma.scene.updateMany({ where: { id: sceneId, voiceAudioUrl: null, locked: false, project: { status: { in: CLAIMABLE }, channel: { language: { startsWith: "en" } } } }, data: { voiceJobStatus: "QUEUED", voiceJobUpdatedAt: new Date(), voiceJobError: null } });
}

export async function claimKokoroVoice(now = new Date()) {
  const stale = new Date(now.getTime() - LEASE_MS);
  for (let attempt = 0; attempt < 5; attempt++) {
    const scene = await prisma.scene.findFirst({
      where: {
        voiceAudioUrl: null, locked: false, voiceJobAttempts: { lt: MAX_ATTEMPTS },
        project: { status: { in: CLAIMABLE }, channel: { language: { startsWith: "en" } } },
        OR: [
          { voiceJobStatus: null },
          { voiceJobStatus: "QUEUED" },
          { voiceJobStatus: "RUNNING", voiceJobUpdatedAt: { lt: stale } },
        ],
      },
      orderBy: [{ voiceJobUpdatedAt: "asc" }, { createdAt: "asc" }],
      select: { id: true, narrationText: true, projectId: true, voiceJobStatus: true, voiceJobUpdatedAt: true, voiceJobAttempts: true, project: { select: { topic: true, title: true } } },
    });
    if (!scene) return null;
    const updated = await prisma.scene.updateMany({
      where: { id: scene.id, voiceAudioUrl: null, voiceJobStatus: scene.voiceJobStatus, voiceJobUpdatedAt: scene.voiceJobUpdatedAt, voiceJobAttempts: { lt: MAX_ATTEMPTS } },
      data: { voiceJobStatus: "RUNNING", voiceJobUpdatedAt: now, voiceJobAttempts: { increment: 1 }, voiceJobError: null },
    });
    if (!updated.count) continue;
    const path = objectPath(scene.id, now);
    const upload = await createSignedUpload(path, "audio/mpeg");
    const profile = chooseKokoroVoiceProfile(`${scene.project.title ?? ""} ${scene.project.topic ?? ""}`, scene.narrationText ?? "");
    return { sceneId: scene.id, claimedAt: now.toISOString(), narration: scene.narrationText, upload, ...profile };
  }
  return null;
}

export const KokoroReportSchema = z.object({
  sceneId: z.string().min(1),
  claimedAt: z.iso.datetime(),
  ok: z.boolean(),
  durationSeconds: z.number().finite().positive().max(600).optional(),
  wordTimings: z.array(z.object({ word: z.string().min(1).max(100), startMs: z.number().int().nonnegative(), endMs: z.number().int().positive() })).max(500).optional(),
  error: z.string().max(2000).optional(),
});

export async function completeKokoroVoice(report: z.infer<typeof KokoroReportSchema>) {
  const claimedAt = new Date(report.claimedAt);
  const scene = await prisma.scene.findUnique({ where: { id: report.sceneId }, select: { id: true, projectId: true, voiceJobStatus: true, voiceJobUpdatedAt: true, voiceAudioUrl: true, locked: true, project: { select: { status: true } } } });
  if (!scene) throw new PipelineError("NOT_FOUND", "Voice scene not found.");
  const current = scene.voiceJobStatus === "RUNNING" && scene.voiceJobUpdatedAt?.getTime() === claimedAt.getTime() && !scene.voiceAudioUrl && !scene.locked && (scene.project.status === ProjectStatus.SCRIPTED || scene.project.status === ProjectStatus.FAILED);
  if (!current) return { applied: false };
  if (!report.ok) {
    await prisma.scene.updateMany({ where: { id: scene.id, voiceJobStatus: "RUNNING", voiceJobUpdatedAt: claimedAt }, data: { voiceJobStatus: "FAILED", voiceJobUpdatedAt: new Date(), voiceJobError: (report.error || "Kokoro synthesis failed").slice(0, 2000) } });
    return { applied: true };
  }
  if (!report.durationSeconds || !report.wordTimings?.length) throw new PipelineError("CONFLICT", "Successful voice report must include duration and word timings.");
  if (report.wordTimings.some((w) => w.endMs <= w.startMs || w.endMs > report.durationSeconds! * 1000 + 500)) throw new PipelineError("CONFLICT", "Invalid audio word timings.");
  const { count } = await prisma.scene.updateMany({
    where: { id: scene.id, voiceJobStatus: "RUNNING", voiceJobUpdatedAt: claimedAt, voiceAudioUrl: null },
    data: { voiceAudioUrl: publicObjectUrl(objectPath(scene.id, claimedAt)), durationSeconds: report.durationSeconds, wordTimings: report.wordTimings, voiceJobStatus: "DONE", voiceJobUpdatedAt: new Date(), voiceJobError: null },
  });
  if (count) {
    const scenes = await prisma.scene.findMany({ where: { projectId: scene.projectId }, select: { voiceAudioUrl: true, imageUrl: true, videoClipUrl: true, durationSeconds: true, narrationText: true, visualPrompt: true } });
    const ready = scenes.length > 0 && scenes.every((s) => Boolean(s.voiceAudioUrl && (s.imageUrl || s.videoClipUrl || visualBriefQuality(s.narrationText, s.visualPrompt ?? "").ok) && s.durationSeconds > 0));
    await prisma.videoProject.updateMany({ where: { id: scene.projectId, status: { in: [ProjectStatus.SCRIPTED, ProjectStatus.ASSETS_READY, ProjectStatus.RENDERED, ProjectStatus.FAILED] } }, data: { status: ready ? ProjectStatus.ASSETS_READY : ProjectStatus.SCRIPTED } });
  }
  return { applied: count > 0 };
}
