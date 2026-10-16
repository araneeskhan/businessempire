/**
 * The one button shape for every "watch a video to get out of this" offer.
 *
 * Busted, high heat, no energy, offline earnings, a slow research project, a tax
 * deadline — six surfaces, one control, so a player who learns what this button
 * does on the Crime screen already knows what it does on the Legal one.
 *
 * ── ⚠️ IT RENDERS NOTHING WHEN NO PROVIDER EXISTS ──────────────────────────
 *
 * `adsAvailable()` is a BUILD-level fact (is there an SDK / a stub at all),
 * never a per-request fill check — so a false there means this button can never
 * work in this build, and a permanently dead control on a modal the player sees
 * after every failed crime is worse than no control. Every other refusal is
 * transient and therefore VISIBLE: out of daily uses, or the condition it fixes
 * is not currently true. Those go `dim` with a label saying which, per the
 * action-button rule, so the player learns the offer exists and when it returns.
 *
 * ── ⚠️ IT IS NEVER THE ONLY WAY OUT ────────────────────────────────────────
 *
 * Every surface that mounts this already has a non-ad path: jail time expires,
 * heat decays, energy regenerates, research finishes, the tax bill can be paid.
 * This button buys TIME the player would otherwise wait through. Nothing here
 * may become a gate — that is the rule `data/adBoosts.ts` states in full, and
 * the reason each caller passes a `canRun` describing a condition that resolves
 * on its own.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { Btn3D, Icon3D, Caption } from './ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { glyphOn, type MaterialName } from '../theme/skin';
import { useAdBoost } from '../hooks/useAdBoost';
import type { BoostId, BoostFailure, BoostContext } from '../data/adBoosts';
import { formatCountdown } from '../data/adBoosts';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


export interface AdRescueButtonProps {
  boost: BoostId;
  context?: BoostContext;
  /** What pressing it BUYS, in the player's words — never "watch an ad". */
  label: string;
  /** Optional extra line. The daily allowance is appended automatically. */
  sublabel?: string;
  material?: MaterialName;
  /** False when the thing this fixes is not currently wrong. */
  canRun?: boolean;
  /** Shown instead of `label` while `canRun` is false. */
  blockedLabel?: string;
  blockedReason?: BoostFailure;
  successTitle?: string;
  successSubtitle?: string;
  onGranted?: () => void;
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export function AdRescueButton({
  boost, context, label, sublabel, material = 'purple',
  canRun = true, blockedLabel, blockedReason,
  successTitle, successSubtitle, onGranted,
  size = 'md', fullWidth = true,
}: AdRescueButtonProps) {
  const theme = useSkinTheme();
  const ad = useAdBoost(boost, {
    canRun, context, blockedReason, successTitle, successSubtitle, onGranted,
  });

  if (!ad.available) return null;

  const capped = ad.left <= 0;
  const shown = ad.busy ? (ad.phase === 'confirming' ? 'Confirming reward...' : ad.phase === 'showing' ? 'Video playing...' : 'Loading video...')
              : !canRun ? (blockedLabel ?? label)
              : capped ? 'Back tomorrow'
              : ad.cooldownMs > 0 ? 'Available soon'
              : label;

  const sub = ad.busy ? undefined
            : capped ? 'Your daily boosts reset at midnight'
            : ad.cooldownMs > 0 ? formatCountdown(ad.cooldownMs)
            : sublabel;

  const mat: MaterialName = ad.ready ? material : theme.panel;

  return (
    <View style={s.btn}>
    <Btn3D
      label={shown}
      sublabel={sub}
      material={mat}
      disabled={!ad.ready}
      size={size}
      fullWidth={fullWidth}
      icon={<Icon3D name="play" size={size === 'sm' ? 13 : 15} material={glyphOn(mat)} />}
      onPress={() => { void ad.run(); }}
    />
    <Caption localize size={10} align="center" style={s.note}><GameLocalizedMessage message={"{{v1}} · {{v2}} left today"} values={{v1: (ad.simulated ? 'Development simulation' : 'Optional rewarded video'), v2: (ad.left)}} translateValues={["v1"]} /></Caption>
    </View>
  );
}

const s = StyleSheet.create({
  btn: { marginTop: 8 },
  note: { marginTop: 4 },
});

export default AdRescueButton;
