import { useCallback, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { useToast } from '../components/ui/Toast';
import { haptics } from '../theme/haptics';
import {
  adsAvailable, adsAreSimulated, showRewardedAd,
} from '../lib/rewardedAds';
import {
  boostById, failureMessage, type BoostId, type BoostFailure,
} from '../data/adBoosts';

/**
 * The one way a rewarded video is ever shown for a boost.
 *
 * Every surface in the game goes through this hook rather than calling
 * `showRewardedAd` itself, because the ordering below is the whole safety
 * argument and it is the kind of ordering that gets quietly reinvented wrong:
 *
 *   1. cap check      — before any video plays, so we never burn someone's
 *                       attention on a reward we were always going to refuse.
 *   2. ceiling check  — same, for a timed boost already at max stack.
 *   3. availability   — `adsAvailable()` before showing a button at all.
 *   4. await the ad   — the ONLY thing that can produce `earned`.
 *   5. grant          — `grantBoost`, which re-checks the cap itself.
 *
 * ── ⚠️ A FAILED AD COSTS THE PLAYER NOTHING ────────────────────────────────
 *
 * Not the daily allowance, not their place in a queue, not any game state.
 * `dismissed`, `unavailable` and `error` all return with the store untouched
 * and a toast that says which one happened and what to do about it — three
 * distinct sentences, because they need three distinct reactions. A single
 * "something went wrong" trains a player to stop pressing the button, and a
 * player who stops pressing the button is the one outcome this whole system
 * cannot survive.
 *
 * ── ⚠️ THE SIMULATION IS ALWAYS LABELLED ───────────────────────────────────
 *
 * `adsAreSimulated()` is surfaced as `simulated` so every caller can say so on
 * the button. A reward that arrives without a video having played is
 * indistinguishable from a broken reward — it was reported as exactly that the
 * first time the coin wallet ran on the dev server, which is the correct
 * reaction to have to it.
 */
export interface AdBoostHandle {
  /** Runs the whole flow. Resolves true only when the boost was granted. */
  run: () => Promise<boolean>;
  /** True while a video is in flight. Drives the button's spinner + disable. */
  busy: boolean;
  /** Uses left today. */
  left: number;
  /** Whether the button should be pressable at all. */
  ready: boolean;
  /** True when the reward comes from the dev stub. The UI MUST say so. */
  simulated: boolean;
  /** Whether any ad provider exists. False on web and in Expo Go release. */
  available: boolean;
}

export function useAdBoost(
  id: BoostId,
  opts?: {
    /** Extra gate — e.g. turbo already at its 30-minute ceiling. */
    canRun?: boolean;
    /** Why `canRun` is false, so the toast can be specific. */
    blockedReason?: BoostFailure;
    /** Success toast title. Defaults to the boost's own label. */
    successTitle?: string;
    successSubtitle?: string;
    onGranted?: () => void;
  },
): AdBoostHandle {
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  // ⚠️ Primitives only. `boostUses` is an object rebuilt by every `recordUse`,
  // so selecting it directly would re-render this hook's owner on any boost
  // anywhere — the primitive-selector rule NemesisCard and LedgerTab document.
  const usesLeft = useGameStore(s => s.boostUsesLeft(id));
  const turboUntil = useGameStore(s => s.turboBoostUntil);

  const available = adsAvailable(boostById(id).format);
  const simulated = adsAreSimulated();
  const canRun = opts?.canRun ?? true;
  const ready = available && usesLeft > 0 && canRun && !busy;

  const run = useCallback(async (): Promise<boolean> => {
    if (busy) return false;

    // ── 1 & 2: refuse BEFORE playing anything ────────────────────────────────
    const fail = (f: BoostFailure) => {
      const m = failureMessage(f);
      haptics.warning();
      toast.show({ variant: 'warning', title: m.title, subtitle: m.subtitle });
      return false;
    };
    if (!canRun) return fail(opts?.blockedReason ?? 'maxed');
    if (useGameStore.getState().boostUsesLeft(id) <= 0) return fail('capped');
    if (!available) return fail('unavailable');

    // ── 3 & 4: the video ─────────────────────────────────────────────────────
    setBusy(true);
    let result;
    try {
      result = await showRewardedAd(boostById(id).format);
    } catch {
      // `showRewardedAd` is documented never to reject, but a boost surface must
      // not be the place that discovers otherwise — an unhandled rejection here
      // would leave `busy` stuck true and the button dead for the session.
      result = { status: 'error' as const, reason: 'threw' };
    } finally {
      setBusy(false);
    }

    if (result.status !== 'earned') {
      return fail(result.status === 'dismissed' ? 'dismissed'
                : result.status === 'unavailable' ? 'unavailable' : 'error');
    }

    // ── 5: grant ─────────────────────────────────────────────────────────────
    const granted = useGameStore.getState().grantBoost(id);
    if (!granted) return fail('capped');

    haptics.success();
    toast.show({
      variant: 'success',
      title: opts?.successTitle ?? boostById(id).label,
      // The simulation label rides on the TOAST as well as the button, because
      // the toast is the part that appears over other screens and so the part
      // most likely to be read out of context.
      subtitle: simulated
        ? 'Simulated ad — dev build only'
        : opts?.successSubtitle ?? boostById(id).blurb,
    });
    opts?.onGranted?.();
    return true;
    // `turboUntil` is a dependency so a turbo button re-reads its own ceiling
    // after each grant rather than closing over a stale expiry.
  }, [busy, canRun, available, simulated, id, toast, opts, turboUntil]);

  return { run, busy, left: usesLeft, ready, simulated, available };
}
