/** Short countdown text: "ready", "45s", "3m 20s", "2h 5m". Pure; safe to import anywhere. */
export function fmtDuration(ms: number) {
  const sec = Math.ceil(ms / 1000);
  if (sec <= 0)   return 'ready';
  if (sec < 60)   return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}
