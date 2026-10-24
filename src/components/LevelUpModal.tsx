import React, { useCallback, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { useAnimationActivity } from '../hooks/useAnimationActivity';
import { useReducedMotion } from '../hooks/useReducedMotion';
import Svg, { Defs, RadialGradient, Stop, Circle, Path, G } from 'react-native-svg';

import { Modal3D } from './ui3d/Modal3D';
import { Surface3D } from './ui3d/Surface3D';
import { Btn3D } from './ui3d/Btn3D';
import { Icon3D } from './ui3d/Icon3D';
import { T3D, Title, Value, Caption, Label } from './ui3d/T3D';
import { resolveMaterial, type MaterialName } from '../theme/skin';
import { useGameStore } from '../store/gameStore';
import { formatMoney } from '../utils/formatMoney';
import { haptics } from '../theme/haptics';
import { showInterstitial } from '../lib/rewardedAds';
import { levelTitle, unlocksAtLevel, levelUpCash } from '../data/adBoosts';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


/**
 * The level-up celebration.
 *
 * ── ⚠️ THE REWARD IS GRANTED BEFORE THE AD, AND IS NOT CONTINGENT ON IT ────
 *
 * `claimLevelUp()` pays the bonus and closes the modal. `showInterstitial()` is
 * then called fire-and-forget — it returns void precisely so this ordering
 * cannot be reversed by someone adding an `await`. If the ad has no fill, no
 * SDK, or the player kills it instantly, the player is already paid and already
 * back in the game.
 *
 * That asymmetry is deliberate and is the difference between this and every
 * other ad in the app. Everywhere else the player pressed a button that named a
 * reward, so withholding it until `earned` is honest. Here the video was not
 * requested — it rides along on a celebration the player earned by playing — so
 * making the reward wait on it would be charging for something already bought.
 *
 * ── ⚠️ THE PERKS LIST IS DERIVED, NEVER DECORATIVE ─────────────────────────
 *
 * `unlocksAtLevel` reads the real gate table. A level that unlocks nothing shows
 * no perks rows and just pays the cash — printing "New Tier Unlocked!" at a
 * level where nothing unlocks is a claim the player cannot check until they go
 * looking and find nothing, which is the `warRoom.ts` "never invent a number
 * they will act on" rule wearing gold.
 */
export function LevelUpModal({ enabled = true }: { enabled?: boolean }) {
  const level = useGameStore(s => s.pendingLevelUp);
  const claim = useGameStore(s => s.claimLevelUp);

  // The income subscription that used to live here is gone with the
  // income-anchored bonus (see `levelUpCash`). It was a per-second value read
  // by a modal that is open for a few seconds a session, so dropping it also
  // drops a re-render on every income tick while it is up.
  const visible = enabled && level > 0;
  const title = useMemo(() => levelTitle(level), [level]);
  const perks = useMemo(() => unlocksAtLevel(level), [level]);
  const cash = useMemo(() => levelUpCash(level), [level]);

  const onClaim = useCallback(() => {
    haptics.success();
    claim();
    // Fire-and-forget. Never awaited — see the header.
    showInterstitial();
  }, [claim]);

  if (!visible) return null;

  return (
    <Modal3D
      visible
      dismissible={false}
      backdropDismiss={false}
      headerTone="gold"
      title="LEVEL UP"
      titleIcon={<Icon3D name="trophy" size={18} material="paper" />}
      maxWidth={360}
      footer={
        <Btn3D
          label="Claim Rewards & Continue"
          material="green"
          size="lg"
          fullWidth
          glow
          onPress={onClaim}
        />
      }
    >
      <View style={s.body}>
        <Sunburst />

        <Title localize size={30} align="center" ink="money"><GameLocalizedMessage message={"Level {{v1}}"} values={{v1: (level)}} /></Title>
        <Label size={11} align="center" ink="muted" style={s.title}>{title.toUpperCase()}</Label>

        {/* ── the cash, which is the one reward every level carries ───────── */}
        <Surface3D material="green" radius={14} style={s.cashCard} contentStyle={s.cashInner}>
          <Icon3D name="money" size={22} material="paper" />
          <View style={s.cashText}>
            <Label localize size={9} ink="primary">LEVEL-UP BONUS</Label>
            <Value size={20} ink="primary">+{formatMoney(cash)}</Value>
          </View>
        </Surface3D>

        {/* ── real unlocks only ───────────────────────────────────────────── */}
        {perks.length > 0 && (
          <View style={s.perks}>
            <Label localize size={9} ink="muted" align="center">UNLOCKED AT THIS LEVEL</Label>
            {perks.map(p => (
              <Surface3D key={p.label} material="purple" radius={12} style={s.perk} contentStyle={s.perkInner}>
                <Icon3D name="locked" size={16} material="paper" />
                <View style={s.perkText}>
                  <T3D localize variant="bodyBold" size={13} numberOfLines={1}>{p.label}</T3D>
                  <Caption localize size={10} numberOfLines={1}>{p.where}</Caption>
                </View>
              </Surface3D>
            ))}
          </View>
        )}
      </View>
    </Modal3D>
  );
}

/**
 * The gold radial burst behind the level number.
 *
 * ⚠️ The rotation is a Reanimated TRANSFORM on a wrapper `<View>`, never an
 * animated SVG prop — the rule `EmpireCity` carries. Animating an SVG attribute
 * drops the whole scene onto the JS thread and it stutters the moment anything
 * else is happening, which on this modal is guaranteed: it opens on top of a
 * purchase.
 */
function Sunburst() {
  const spin = useSharedValue(0);
  const active = useAnimationActivity(), reduced = useReducedMotion();
  React.useEffect(() => {
    if (!active || reduced) { cancelAnimation(spin); return; }
    spin.value = withRepeat(
      withTiming(1, { duration: 24_000, easing: Easing.linear }), -1, false,
    );
    return () => cancelAnimation(spin);
  }, [spin, active, reduced]);

  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }));

  const gold = resolveMaterial('gold' as MaterialName);
  const rays = Array.from({ length: 12 }, (_, i) => i * 30);

  return (
    <View style={s.burst} pointerEvents="none">
      <Animated.View style={style}>
        <Svg width={200} height={200} viewBox="0 0 200 200">
          <Defs>
            <RadialGradient id="lvGlow" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor={gold.face[0]} stopOpacity={0.55} />
              <Stop offset="60%" stopColor={gold.face[0]} stopOpacity={0.12} />
              <Stop offset="100%" stopColor={gold.face[0]} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={100} cy={100} r={100} fill="url(#lvGlow)" />
          <G opacity={0.35}>
            {rays.map(a => (
              <Path
                key={a}
                d="M100 100 L94 8 L106 8 Z"
                fill={gold.face[0]}
                transform={`rotate(${a} 100 100)`}
              />
            ))}
          </G>
        </Svg>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  body:      { alignItems: 'center', gap: 4, paddingTop: 6, paddingBottom: 2 },
  // The burst is absolutely positioned so it lights the number without adding
  // 200px of layout height to a modal that also has to fit the perks list.
  burst:     { position: 'absolute', top: -34, alignItems: 'center', justifyContent: 'center' },
  title:     { marginBottom: 12, letterSpacing: 1.2 },

  cashCard:  { alignSelf: 'stretch', marginTop: 2 },
  cashInner: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  cashText:  { flex: 1, gap: 1 },

  perks:     { alignSelf: 'stretch', gap: 8, marginTop: 14 },
  perk:      { alignSelf: 'stretch' },
  perkInner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12 },
  perkText:  { flex: 1, gap: 1 },
});
