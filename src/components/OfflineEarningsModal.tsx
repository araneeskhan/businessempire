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
import { MAX_OFFLINE_SECONDS, OFFLINE_EFFICIENCY } from '../data/rewardTiming';
import { Modal3D, Well, Btn3D, Icon3D, T3D, Value, Caption, Label } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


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
  }, [earnings === null]);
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
});
