import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface AudioLevelReport {
  meanVolumeDb: number;
  maxVolumeDb: number;
}

export interface VideoFrameReport {
  blackDurations: number[];
  freezeDurations: number[];
}

type FfmpegRunner = (args: string[]) => Promise<string>;

async function runFfmpeg(args: string[]): Promise<string> {
  const result = await execFileAsync("ffmpeg", args, { timeout: 90_000, maxBuffer: 2 * 1024 * 1024 });
  return result.stderr;
}

function parseDb(value: string): number {
  return value.trim().toLowerCase() === "-inf" ? Number.NEGATIVE_INFINITY : Number(value);
}

/** Extract voice levels without writing a transformed copy of the user's audio. */
export async function inspectAudioLevels(filePath: string, runner: FfmpegRunner = runFfmpeg): Promise<AudioLevelReport> {
  const stderr = await runner(["-hide_banner", "-nostats", "-i", filePath, "-vn", "-af", "volumedetect", "-f", "null", "-"]);
  const mean = stderr.match(/mean_volume:\s*(-?inf|[-+]?\d+(?:\.\d+)?)\s*dB/i)?.[1];
  const peak = stderr.match(/max_volume:\s*(-?inf|[-+]?\d+(?:\.\d+)?)\s*dB/i)?.[1];
  if (!mean || !peak) throw new Error("FFmpeg could not measure the narration audio levels.");
  return { meanVolumeDb: parseDb(mean), maxVolumeDb: parseDb(peak) };
}

/** A missing or nearly silent narration track is a hard failure; near-clipping is surfaced as a warning. */
export function validateAudioLevels(report: AudioLevelReport): string[] {
  if (!Number.isFinite(report.meanVolumeDb) && report.meanVolumeDb !== Number.NEGATIVE_INFINITY) {
    throw new Error("Narration audio has invalid mean volume metadata.");
  }
  if (!Number.isFinite(report.maxVolumeDb) && report.maxVolumeDb !== Number.NEGATIVE_INFINITY) {
    throw new Error("Narration audio has invalid peak volume metadata.");
  }
  if (report.maxVolumeDb === Number.NEGATIVE_INFINITY || report.maxVolumeDb < -45) {
    throw new Error("Narration audio is silent or too quiet to be usable.");
  }
  const warnings: string[] = [];
  if (report.maxVolumeDb >= -0.1) warnings.push("Narration peak is near digital clipping.");
  if (report.meanVolumeDb < -35) warnings.push("Narration average level is unusually quiet.");
  return warnings;
}

/** Sample black/frozen intervals in a video clip. Still-image scenes are checked separately. */
export async function inspectVideoFrames(filePath: string, runner: FfmpegRunner = runFfmpeg): Promise<VideoFrameReport> {
  const stderr = await runner([
    "-hide_banner", "-nostats", "-i", filePath, "-vf",
    "blackdetect=d=2:pix_th=0.10,freezedetect=n=-50dB:d=4",
    "-an", "-f", "null", "-",
  ]);
  const blackDurations = [...stderr.matchAll(/black_duration:([\d.]+)/g)].map((match) => Number(match[1]));
  const freezeDurations = [...stderr.matchAll(/freeze_duration:([\d.]+)/g)].map((match) => Number(match[1]));
  return { blackDurations, freezeDurations };
}

/** Long black gaps are rejected; possible freezes are reported because static B-roll can be intentional. */
export function validateVideoFrames(report: VideoFrameReport): string[] {
  if (report.blackDurations.some((duration) => Number.isFinite(duration) && duration >= 3)) {
    throw new Error("Video clip contains a sustained black interval (3 seconds or longer).");
  }
  const warnings: string[] = [];
  if (report.freezeDurations.some((duration) => Number.isFinite(duration) && duration >= 4)) {
    warnings.push("Video clip may contain a frozen frame lasting 4 seconds or longer.");
  }
  return warnings;
}

/** Validate the final assembled MP4 as well as its individual source assets. */
export async function inspectAndValidateFinalMedia(
  filePath: string,
  runners: { audio?: FfmpegRunner; video?: FfmpegRunner } = {},
): Promise<string[]> {
  const audioWarnings = validateAudioLevels(await inspectAudioLevels(filePath, runners.audio));
  const videoWarnings = validateVideoFrames(await inspectVideoFrames(filePath, runners.video));
  return [...audioWarnings, ...videoWarnings];
}
