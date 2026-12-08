/**
 * When a toast is allowed to appear (owner report, Dec 2026: "the toast is
 * annoying in many areas"). Pure and store-free.
 *
 * - Warnings and errors always show: they say something went wrong.
 * - The same title is never shown twice within DEDUPE_MS.
 * - Routine success/info confirmations are throttled: at most one every
 *   QUIET_MS. A success carrying an amount (a payout) is never throttled.
 */
import type { ToastPayload } from './toastDispatch';

export const DEDUPE_MS = 6000;
export const QUIET_MS = 4000;

export interface ToastHistory { lastByTitle: Record<string, number>; lastRoutineAt: number; }
export const emptyToastHistory = (): ToastHistory => ({ lastByTitle: {}, lastRoutineAt: -Infinity });

export function admitToast(p: ToastPayload, h: ToastHistory, now: number): boolean {
  const key = `${p.variant}|${p.title}`;
  if (now - (h.lastByTitle[key] ?? -Infinity) < DEDUPE_MS) return false;
  const urgent = p.variant === 'warning' || p.variant === 'error';
  const payout = p.variant === 'success' && typeof p.amount === 'number' && p.amount !== 0;
  if (!urgent && !payout && now - h.lastRoutineAt < QUIET_MS) return false;
  h.lastByTitle[key] = now;
  if (!urgent && !payout) h.lastRoutineAt = now;
  // Keep the map small: forget entries older than the dedupe window.
  for (const k of Object.keys(h.lastByTitle)) if (now - h.lastByTitle[k] > DEDUPE_MS * 2) delete h.lastByTitle[k];
  return true;
}
