export const AGNES_PROVIDER_ID = "agnes-video";
export const AGNES_QUEUE_FULL_COOLDOWN_MS = 6 * 60 * 60 * 1000;

/** Detect the provider's explicit queue-full response, not every generic 503. */
export function isAgnesQueueFullError(message: string): boolean {
  return /video_queue_full/i.test(message);
}

/** A shared six-hour pause lets the autopilot render with stills instead of retrying a saturated queue. */
export function agnesQueueCooldownUntil(now: Date): Date {
  return new Date(now.getTime() + AGNES_QUEUE_FULL_COOLDOWN_MS);
}
