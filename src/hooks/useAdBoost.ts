import { useCallback, useEffect, useRef, useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { useToast } from '../components/ui/Toast';
import { haptics } from '../theme/haptics';
import { adsAvailable, adsAreSimulated, showRewardedAd } from '../lib/rewardedAds';
import { getAdPresentation, type AdPresentation } from '../lib/adPresentation';
import { useAdPresentation } from './useAdPresentation';
import { boostById, boostCooldownRemaining, failureMessage, type BoostId, type BoostFailure, type BoostContext } from '../data/adBoosts';
import { useNow } from '../context/ClockContext';

export interface AdBoostHandle {
  run: () => Promise<boolean>;
  busy: boolean;
  left: number;
  ready: boolean;
  simulated: boolean;
  available: boolean;
  phase: AdPresentation;
  cooldownMs: number;
}

export function useAdBoost(
  id: BoostId,
  opts?: {
    canRun?: boolean;
    context?: BoostContext;
    blockedReason?: BoostFailure;
    successTitle?: string;
    successSubtitle?: string;
    onGranted?: () => void;
  },
): AdBoostHandle {
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const mounted = useRef(true);
  const latest = useRef(opts);
  latest.current = opts;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const toast = useToast();
  const phase = useAdPresentation();
  const usesLeft = useGameStore(s => s.boostUsesLeft(id));
  const lastUsed = useGameStore(s => s.boostUses?.lastUsedAt?.[id] ?? 0);
  const now = useNow(1_000, lastUsed > 0 && lastUsed + (boostById(id).cooldownMs ?? 0) > Date.now());
  const cooldownMs = boostCooldownRemaining({ used: {}, dayStamp: 0, lastUsedAt: { [id]: lastUsed } }, id, Math.max(now, Date.now()));
  const available = adsAvailable(boostById(id).format);
  const simulated = adsAreSimulated();
  const canRun = opts?.canRun ?? true;

  const run = useCallback(async (): Promise<boolean> => {
    if (locked.current || getAdPresentation() !== 'idle') return false;
    const fail = (failure: BoostFailure) => {
      const message = failureMessage(failure);
      haptics.warning();
      toast.show({ variant: 'warning', title: message.title, subtitle: message.subtitle, dismissAfter: 4500 });
      return false;
    };
    if (latest.current?.canRun === false) return fail(latest.current.blockedReason ?? 'maxed');
    const state = useGameStore.getState();
    if (state.boostUsesLeft(id) <= 0) return fail('capped');
    if (boostCooldownRemaining(state.boostUses, id, Date.now()) > 0) return fail('maxed');
    if (!available) return fail('unavailable');

    locked.current = true;
    setBusy(true);
    const owner = state.saveOwnerId;
    const prestige = state.prestigeCount;
    const gameStart = state.gameStartTime;
    try {
      let granted = false;
      const options = latest.current;
      const context = options?.context ? { ...options.context } : undefined;
      const result = await showRewardedAd(boostById(id).format, () => {
        // Delayed callbacks must never credit a different account's save.
        const current = useGameStore.getState();
        if (current.saveOwnerId !== owner || current.prestigeCount !== prestige || current.gameStartTime !== gameStart) return;
        if (!(context ? useGameStore.getState().grantBoost(id, context) : useGameStore.getState().grantBoost(id))) return;
        granted = true;
        haptics.success();
        if (mounted.current) {
          toast.show({ variant: 'success', title: options?.successTitle ?? boostById(id).label,
            subtitle: simulated ? 'Simulated video - development only' : options?.successSubtitle ?? boostById(id).blurb });
          options?.onGranted?.();
        }
      });
      if (result.status === 'pending') {
        if (mounted.current) toast.show({ variant: 'info', title: 'Video closed', subtitle: 'Any confirmed reward will be applied automatically. Your allowance is only used for confirmed rewards.', dismissAfter: 5500 });
        return granted;
      }
      if (result.status !== 'earned') return fail(result.status === 'dismissed' ? 'dismissed' : result.status === 'unavailable' ? 'unavailable' : 'error');
      return granted;
    } finally {
      locked.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [available, simulated, id, toast]);

  return {
    run, busy, left: usesLeft,
    ready: available && usesLeft > 0 && cooldownMs === 0 && canRun && !busy && phase === 'idle',
    cooldownMs,
    simulated, available, phase,
  };
}
