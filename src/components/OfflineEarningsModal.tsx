import React, { useRef, useEffect, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import { useGameStore } from '../store/gameStore';
import { fmt } from '../theme/tokens';
import { AdRescueButton } from './AdRescueButton';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useAdPresentation } from '../hooks/useAdPresentation';
import { getAdPresentation } from '../lib/adPresentation';
import { MAX_OFFLINE_SECONDS, OFFLINE_EFFICIENCY, nextDailyStreak } from '../data/rewardTiming';
import { getDailyReward } from '../data/goals';
import { Modal3D, Well, Btn3D, Icon3D, T3D, Value, Caption, Label } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


/**
 * The daily bonus rides inside Welcome Back instead of opening a second sheet
 * right after it (App.tsx skips the daily popup whenever this sheet shows).
 * The row stays after claiming so the confirmation cannot vanish under a tap.
 */
function DailyBonusRow() {
  const ready = useGameStore(s => s.isDailyBonusReady());
  const streak = useGameStore(s => s.dailyStreak);
  const last = useGameStore(s => s.lastDailyBonus);
  const claim = useGameStore(s => s.claimDailyBonus);
  const [claimed, setClaimed] = useState(0);
  if (!ready && claimed <= 0) return null;
  const day = nextDailyStreak(streak, last, Date.now());
  const amount = claimed > 0 ? claimed : getDailyReward(day).cash;
  return (
    <Well contentStyle={s.daily}>
      <Icon3D name="gift" size={26} material="gold" />
      <View style={s.dailyCopy}>
        <Value localize size={14}>{claimed > 0 ? 'Daily bonus claimed' : 'Daily bonus ready'}</Value>
        <Caption localize size={11}><GameLocalizedMessage message={"Day {{v1}} · {{v2}}"} values={{v1: claimed > 0 ? streak : day, v2: fmt(amount)}} /></Caption>
      </View>
      {claimed <= 0 && <Btn3D label="Claim" material="gold" size="sm" onPress={() => {
        const earned = claim();
        if (earned > 0) { setClaimed(earned); haptics.success(); playSfx('success'); }
      }} />}
    </Well>
  );
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m ${Math.floor(seconds % 60)}s`;
}

export function OfflineEarningsModal({ enabled = true }: { enabled?: boolean }) {
  const earnings = useGameStore(s => s.offlineEarnings);
  const seconds = useGameStore(s => s.offlineSeconds);
  const dismiss = useGameStore(s => s.dismissOfflineEarnings);
  const [doubled, setDoubled] = useState(false);
  const reduced = useReducedMotion();
  const adPhase = useAdPresentation();
  const float = useRef(new Animated.Value(0)).current;
  const visible = enabled && earnings !== null && earnings > 0;

  useEffect(() => {
    if (earnings === null) setDoubled(false);
  }, [earnings]);
  useEffect(() => {
    if (!visible) return;
    haptics.success();
    playSfx('success');
    if (reduced) return;
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(float, { toValue: -4, duration: 1600, useNativeDriver: true }),
      Animated.timing(float, { toValue: 0, duration: 1600, useNativeDriver: true }),
    ]));
    animation.start();
    return () => { animation.stop(); float.setValue(0); };
  }, [visible, reduced, float]);

  const close = () => {
    if (getAdPresentation() !== 'idle') return;
    dismiss();
  };
  if (!visible || earnings === null) return null;

  return (
    <Modal3D visible onClose={close} title="Welcome Back"
      titleIcon={<Icon3D name="clock" size={20} material="paper" />}
      headerTone="green" dismissible={false} backdropDismiss={false} scrollable maxWidth={380}
      footer={<Btn3D label="Continue to empire" material="green" fullWidth
        disabled={adPhase !== 'idle'} onPress={close} />}
    >
      <View style={s.hero}>
        <Animated.View style={{ transform: [{ translateY: float }] }}>
          <Icon3D name="coins" size={56} material="gold" />
        </Animated.View>
        <Label localize>YOUR EMPIRE KEPT WORKING</Label>
        <T3D variant="hero" size={30} ink="money" numberOfLines={1} adjustsFontSizeToFit>
          {fmt(earnings)}
        </T3D>
        <Caption localize align="center">{doubled ? 'Doubled and added to your balance' : 'Already added to your balance'}</Caption>
      </View>
      <Well contentStyle={s.stats}>
        <View style={s.stat}><Label localize size={9}>TIME AWAY</Label><Value size={14}>{formatDuration(seconds ?? 0)}</Value></View>
        <View style={s.stat}><Label localize size={9}>PASSIVE RATE</Label><Value size={14} ink="good">{OFFLINE_EFFICIENCY * 100}%</Value></View>
      </Well>
      <DailyBonusRow />
      <AdRescueButton boost="offlineDouble" material="gold"
        label={doubled ? 'Bonus received' : 'Double return income'}
        sublabel={doubled ? undefined : `Extra ${fmt(earnings)}`}
        canRun={!doubled} blockedLabel="Already doubled"
        successTitle="Return income doubled" successSubtitle="The extra income is in your balance."
        onGranted={() => setDoubled(true)}
      />
      <Caption localize size={11} align="center"><GameLocalizedMessage message={"Offline income covers up to {{v1}} minutes per return."} values={{v1: (MAX_OFFLINE_SECONDS / 60)}} /></Caption>
    </Modal3D>
  );
}

const s = StyleSheet.create({
  hero: { alignItems: 'center', gap: 6, paddingVertical: 6 },
  stats: { flexDirection: 'row', gap: 12, padding: 12 },
  stat: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  daily: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  dailyCopy: { flex: 1, minWidth: 0, gap: 2 },
});
