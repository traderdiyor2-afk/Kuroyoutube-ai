export interface RenderedMediaMetadata {
  width: number;
  height: number;
  fps: number;
  durationInSeconds: number | null;
  codec: string;
  audioCodec: string | null;
}

export interface RenderedMediaExpectation {
  width: number;
  height: number;
  fps: number;
  durationSeconds: number;
}

/**
 * Fail closed before upload if the MP4 is structurally incomplete or has the wrong canvas.
 * This catches truncated files, missing narration tracks and accidental format regressions.
 */
export function validateRenderedMedia(
  actual: RenderedMediaMetadata,
  expected: RenderedMediaExpectation,
): void {
  if (actual.width !== expected.width || actual.height !== expected.height) {
    throw new Error(
      `Rendered video has unexpected dimensions ${actual.width}x${actual.height}; expected ${expected.width}x${expected.height}.`,
    );
  }
  if (!Number.isFinite(actual.durationInSeconds) || actual.durationInSeconds === null || actual.durationInSeconds <= 0) {
    throw new Error("Rendered video has no valid duration metadata.");
  }
  const durationTolerance = Math.max(0.25, 2 / expected.fps);
  if (Math.abs(actual.durationInSeconds - expected.durationSeconds) > durationTolerance) {
    throw new Error(
      `Rendered video duration ${actual.durationInSeconds.toFixed(2)}s differs from the timeline ${expected.durationSeconds.toFixed(2)}s.`,
    );
  }
  if (actual.fps !== expected.fps) {
    throw new Error(`Rendered video has unexpected frame rate ${actual.fps}; expected ${expected.fps}.`);
  }
  if (actual.codec !== "h264") {
    throw new Error(`Rendered video codec is ${actual.codec}; expected h264.`);
  }
  if (actual.audioCodec === null) {
    throw new Error("Rendered video has no audio track; refusing to upload a silent video.");
  }
}
