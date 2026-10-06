export const DAILY_COOLDOWN_MS = 23 * 3_600_000;
export const STREAK_GRACE_MS = 49 * 3_600_000;
export const MAX_OFFLINE_SECONDS = 30 * 60;
export const OFFLINE_EFFICIENCY = 0.0125;

export function nextDailyStreak(streak: number, lastClaimAt: number, now: number): number {
  return now - lastClaimAt >= STREAK_GRACE_MS ? 1 : streak + 1;
}

export function rewardCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s`;
}
