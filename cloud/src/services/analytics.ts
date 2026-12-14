import { z } from "zod";
import type { Channel } from "@/generated/prisma/client";
import { ProjectStatus } from "@/generated/prisma/enums";
import { PipelineError, errorMessage } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { generateGeminiJson, parseJsonText, sanitizeSchema, type GeminiClient } from "./gemini";
import { ANALYTICS_SCOPE, getChannelAccessToken } from "./youtube";

/**
 * The learning loop: once a day the autopilot reads each published video's YouTube statistics
 * (videos.list, 1 quota unit per 50 videos), then asks Gemini what separates the channel's best
 * videos from its weakest. The resulting notes go into every new topic and script prompt.
 */

export const STATS_INTERVAL_MS = 24 * 60 * 60 * 1000;
/** Stats on videos younger than this say more about timing than content; keep them out of lessons. */
const MIN_AGE_MS = 48 * 60 * 60 * 1000;
const STATS_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const MIN_VIDEOS_TO_LEARN = 3;
export const MAX_NOTES_CHARS = 1500;

interface VideoStats {
  viewCount: number;
  likeCount: number | null;
  commentCount: number | null;
  youtubeVideoId?: string | null;
  averageViewDurationSeconds?: number | null;
  averageViewPercentage?: number | null;
}

export interface VideoRetention {
  averageViewDurationSeconds: number | null;
  averageViewPercentage: number | null;
}

const toInt = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
};

/** Read statistics for up to 50 videos per request. Missing (deleted) videos are left out. */
export async function fetchVideoStats(videoIds: string[], accessToken: string): Promise<Map<string, VideoStats>> {
  const stats = new Map<string, VideoStats>();
  for (let i = 0; i < videoIds.length; i += 50) {
    const ids = videoIds.slice(i, i + 50);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids.map(encodeURIComponent).join(",")}`;
    let res: Response;
    try {
      res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(20_000) });
    } catch (error) {
      throw new PipelineError("PROVIDER", `Could not reach YouTube for statistics: ${errorMessage(error)}`, { cause: error });
    }
    if (!res.ok) throw new PipelineError("PROVIDER", `YouTube statistics request failed (${res.status}): ${(await res.text().catch(() => "")).slice(0, 200)}`);
    const body = (await res.json()) as { items?: Array<{ id?: string; statistics?: Record<string, unknown> }> };
    for (const item of body.items ?? []) {
      const views = toInt(item.statistics?.viewCount);
      if (!item.id || views === null) continue;
      stats.set(item.id, { viewCount: views, likeCount: toInt(item.statistics?.likeCount), commentCount: toInt(item.statistics?.commentCount) });
    }
  }
  return stats;
}

/**
 * Read audience-retention metrics from YouTube Analytics. This is optional: older channel grants
 * may not include yt-analytics.readonly, and a retention-report outage must never block publishing.
 */
export async function fetchVideoRetention(
  videoIds: string[],
  accessToken: string,
  now: Date = new Date(),
): Promise<Map<string, VideoRetention>> {
  const retention = new Map<string, VideoRetention>();
  const endDate = now.toISOString().slice(0, 10);
  const startDate = new Date(now.getTime() - STATS_WINDOW_MS).toISOString().slice(0, 10);
  for (let i = 0; i < videoIds.length; i += 50) {
    const ids = videoIds.slice(i, i + 50);
    const url = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
    url.search = new URLSearchParams({
      ids: "channel==MINE",
      startDate,
      endDate,
      metrics: "averageViewDuration,averageViewPercentage",
      dimensions: "video",
      filters: "video==" + ids.join(","),
    }).toString();
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + accessToken },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      throw new PipelineError(
        "PROVIDER",
        "YouTube audience-retention request failed (" + response.status + "): " + (await response.text().catch(() => "")).slice(0, 200),
      );
    }
    const body = (await response.json()) as {
      columnHeaders?: Array<{ name?: string }>;
      rows?: Array<Array<string | number>>;
    };
    const headers = body.columnHeaders ?? [];
    const videoIndex = headers.findIndex((header) => header.name === "video");
    const durationIndex = headers.findIndex((header) => header.name === "averageViewDuration");
    const percentageIndex = headers.findIndex((header) => header.name === "averageViewPercentage");
    for (const row of body.rows ?? []) {
      const id = videoIndex >= 0 ? String(row[videoIndex] ?? "") : "";
      if (!id) continue;
      const duration = durationIndex >= 0 ? Number(row[durationIndex]) : Number.NaN;
      const percentage = percentageIndex >= 0 ? Number(row[percentageIndex]) : Number.NaN;
      retention.set(id, {
        averageViewDurationSeconds: Number.isFinite(duration) ? duration : null,
        averageViewPercentage: Number.isFinite(percentage) ? percentage : null,
      });
    }
  }
  return retention;
}

/** Refresh stats for a channel's videos published in the last 90 days. Returns how many were updated. */
export async function refreshChannelStats(channel: Pick<Channel, "id" | "name" | "oauthRefreshTokenEnc">, now: Date = new Date()): Promise<number> {
  const videos = await prisma.videoProject.findMany({
    where: {
      channelId: channel.id,
      status: ProjectStatus.PUBLISHED,
      youtubeVideoId: { not: null },
      publishedAt: { gte: new Date(now.getTime() - STATS_WINDOW_MS) },
    },
    select: { id: true, youtubeVideoId: true },
  });
  if (videos.length === 0) return 0;
  const accessToken = await getChannelAccessToken(channel);
  const stats = await fetchVideoStats(videos.map((v) => v.youtubeVideoId!), accessToken);
  let updated = 0;
  for (const video of videos) {
    const s = stats.get(video.youtubeVideoId!);
    if (!s) continue;
    await prisma.videoProject.update({ where: { id: video.id }, data: { ...s, statsUpdatedAt: now } });
    updated++;
  }
  return updated;
}

export interface PerformanceRow {
  title: string;
  format: string;
  viewsPerDay: number;
  viewCount: number;
  likeCount: number | null;
  commentCount: number | null;
  youtubeVideoId?: string | null;
  averageViewDurationSeconds?: number | null;
  averageViewPercentage?: number | null;
}

/** Rank by views per day since publishing, so older videos don't win just by age. */
export function rankPerformance(
  videos: Array<{ title: string | null; topic: string; format: string; publishedAt: Date | null; viewCount: number | null; likeCount: number | null; commentCount: number | null; youtubeVideoId?: string | null; averageViewDurationSeconds?: number | null; averageViewPercentage?: number | null }>,
  now: Date,
): PerformanceRow[] {
  return videos
    .filter((v) => v.publishedAt && v.viewCount !== null && now.getTime() - v.publishedAt.getTime() >= MIN_AGE_MS)
    .map((v) => {
      const days = Math.max(1, (now.getTime() - v.publishedAt!.getTime()) / 86_400_000);
      return {
        title: v.title?.trim() || v.topic,
        format: v.format,
        viewsPerDay: Math.round((v.viewCount! / days) * 10) / 10,
        viewCount: v.viewCount!,
        likeCount: v.likeCount,
        commentCount: v.commentCount,
        ...(v.youtubeVideoId ? { youtubeVideoId: v.youtubeVideoId } : {}),
        ...(v.averageViewDurationSeconds !== undefined ? { averageViewDurationSeconds: v.averageViewDurationSeconds } : {}),
        ...(v.averageViewPercentage !== undefined ? { averageViewPercentage: v.averageViewPercentage } : {}),
      };
    })
    .sort((a, b) => b.viewsPerDay - a.viewsPerDay);
}

const NotesSchema = z.object({
  notes: z
    .string()
    .min(40)
    .max(MAX_NOTES_CHARS)
    .describe("5-8 short bullet lines starting with '- ': concrete, actionable lessons for future topics, titles, hooks and pacing."),
});
const NOTES_JSON_SCHEMA = sanitizeSchema(z.toJSONSchema(NotesSchema));

const row = (r: PerformanceRow) =>
  "- \"" + r.title + "\" (" + (r.format === "SHORT" ? "Short" : "long-form") + "): " +
  r.viewsPerDay + " views/day, " + r.viewCount + " views, " + (r.likeCount ?? "?") + " likes, " +
  (r.commentCount ?? "?") + " comments" +
  (r.averageViewPercentage !== undefined && r.averageViewPercentage !== null ? ", " + r.averageViewPercentage.toFixed(1) + "% average viewed" : "") +
  (r.averageViewDurationSeconds !== undefined && r.averageViewDurationSeconds !== null ? ", " + Math.round(r.averageViewDurationSeconds) + "s average view duration" : "");

export function buildLearningPrompt(channel: Pick<Channel, "niche" | "targetAudience">, ranked: PerformanceRow[]) {
  const top = ranked.slice(0, 5);
  const bottom = ranked.slice(-5).filter((r) => !top.includes(r));
  return {
    system: [
      `You are a YouTube growth analyst for a faceless channel in the "${channel.niche}" niche.`,
      "From the performance data, find what the stronger videos share that the weaker ones lack: subject, angle, title wording, specificity, emotional pull, and (when present) audience retention. Treat retention as supporting evidence, not proof of causation.",
      "Write lessons the channel's writer can apply to the next video. Be concrete; no generic advice like 'use good thumbnails'.",
      "Small numbers are noisy: state a pattern only when several videos support it.",
    ].join("\n"),
    prompt: [
      channel.targetAudience?.trim() ? `Audience: ${channel.targetAudience.trim()}.` : "",
      `Best performers:\n${top.map(row).join("\n")}`,
      bottom.length ? `Weakest performers:\n${bottom.map(row).join("\n")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n"),
  };
}

/**
 * Rewrite the channel's performance notes from its ranked videos. Returns null when there isn't
 * enough data yet (fewer than 3 videos at least two days old).
 */
export async function learnFromPerformance(
  channel: Pick<Channel, "id" | "name" | "niche" | "targetAudience" | "oauthRefreshTokenEnc" | "oauthScopes">,
  now: Date = new Date(),
  options: { client?: GeminiClient } = {},
): Promise<string | null> {
  const videos = await prisma.videoProject.findMany({
    where: { channelId: channel.id, status: ProjectStatus.PUBLISHED, viewCount: { not: null } },
    orderBy: { publishedAt: "desc" },
    take: 60,
    select: { title: true, topic: true, format: true, publishedAt: true, viewCount: true, likeCount: true, commentCount: true, youtubeVideoId: true },
  });
  let ranked = rankPerformance(videos, now);
  if (ranked.length < MIN_VIDEOS_TO_LEARN) return null;

  // Retention is an optional learning signal. Never fail the daily learning loop for older OAuth
  // grants or a temporary Analytics API problem; views/likes/comments remain the safe baseline.
  if (channel.oauthScopes.includes(ANALYTICS_SCOPE)) {
    try {
      const ids = ranked.map((video) => video.youtubeVideoId).filter((id): id is string => Boolean(id));
      if (ids.length) {
        const accessToken = await getChannelAccessToken(channel);
        const retention = await fetchVideoRetention(ids, accessToken, now);
        ranked = ranked.map((video) => ({
          ...video,
          ...(video.youtubeVideoId && retention.has(video.youtubeVideoId) ? retention.get(video.youtubeVideoId)! : {}),
        }));
      }
    } catch {
      // Analytics API can be unavailable or return no report for low-volume videos.
    }
  }

  const { system, prompt } = buildLearningPrompt(channel, ranked);
  const { value } = await generateGeminiJson({
    task: "Performance analysis",
    systemInstruction: system,
    prompt,
    responseJsonSchema: NOTES_JSON_SCHEMA,
    parse: (text) => NotesSchema.parse(parseJsonText(text)).notes.trim(),
    ...options,
  });
  await prisma.channel.update({ where: { id: channel.id }, data: { performanceNotes: value, performanceNotesAt: now } });
  return value;
}

/** A channel whose stats are due for the daily refresh (YouTube connected, learning on). */
export async function findChannelToAnalyze(now: Date = new Date()) {
  return prisma.channel.findFirst({
    where: {
      isActive: true,
      learnFromAnalytics: true,
      oauthRefreshTokenEnc: { not: null },
      projects: { some: { status: ProjectStatus.PUBLISHED, youtubeVideoId: { not: null } } },
      OR: [{ performanceNotesAt: null }, { performanceNotesAt: { lt: new Date(now.getTime() - STATS_INTERVAL_MS) } }],
    },
    orderBy: { performanceNotesAt: { sort: "asc", nulls: "first" } },
  });
}

/** The daily analysis step: refresh stats, then relearn. Always stamps the channel so it waits a day. */
export async function analyzeChannel(channel: Channel, now: Date = new Date()): Promise<{ updated: number; notes: string | null }> {
  try {
    let updated = 0;
    try {
      updated = await refreshChannelStats(channel, now);
    } catch (error) {
      // Analytics/YouTube API access is an optional enhancement, not a production dependency.
      // Keep the autopilot healthy when Google's API is disabled, quota-limited or temporarily unavailable;
      // existing cached video statistics can still inform the learning step below.
      if (!(error instanceof PipelineError) || error.code !== "PROVIDER") throw error;
    }
    const notes = await learnFromPerformance(channel, now);
    return { updated, notes };
  } finally {
    // Stamp the attempt even when the optional provider is unavailable, avoiding a five-minute retry loop.
    await prisma.channel.update({ where: { id: channel.id }, data: { performanceNotesAt: now } });
  }
}
