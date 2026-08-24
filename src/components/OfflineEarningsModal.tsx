import React, { useRef, useEffect, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import { useGameStore } from '../store/gameStore';
import { fmt } from '../theme/tokens';
import { AdRescueButton } from './AdRescueButton';
import { Icons } from '../theme/icons';
import {
  Modal3D, Well, Btn3D, Slot3D, Icon3D,
  T3D, Value, Body, Caption, Label,
} from './ui3d';

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function OfflineEarningsModal() {
  const offlineEarnings = useGameStore(s => s.offlineEarnings);
  const offlineSeconds  = useGameStore(s => s.offlineSeconds);
  const dismiss         = useGameStore(s => s.dismissOfflineEarnings);

  const [visible, setVisible] = useState(false);
  // One double per welcome-back, regardless of what the daily allowance says:
  // the grant rewrites  in place, so a second press would
  // compound off the already-doubled figure.
  const [doubled, setDoubled] = useState(false);

  // The coin bob is the only bespoke animation left — Modal3D owns the
  // entrance, so this just idles the medallion once the sheet has landed.
  const coinFloat = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (offlineEarnings !== null && offlineEarnings > 0) {
      setVisible(true);
      haptics.success();
      playSfx('success');

      Animated.loop(
        Animated.sequence([
          Animated.timing(coinFloat, { toValue: 1, duration: 1600, useNativeDriver: true }),
          Animated.timing(coinFloat, { toValue: 0, duration: 1600, useNativeDriver: true }),
        ]),
      ).start();
    }
  }, [offlineEarnings, coinFloat]);

  if (!visible || offlineEarnings === null || offlineEarnings <= 0) return null;

  const floatY = coinFloat.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });

  const handleCollect = () => {
    setDoubled(false);
    setVisible(false);
    dismiss();
  };

  return (
    <Modal3D
      visible={visible}
      onClose={handleCollect}
      title="Welcome Back"
      titleIcon={<Icon3D name="clock" size={20} material="paper" flat />}
      headerTone="green"
      dismissible={false}
      backdropDismiss={false}
      maxWidth={380}
      footer={
        <Btn3D
          label="Collect & Play"
          material="green"
          size="lg"
          fullWidth
          glow
          haptic="success"
          onPress={handleCollect}
        />
      }
    >
      <View style={s.center}>
        <Animated.View style={{ transform: [{ translateY: floatY }] }}>
          <Slot3D size={66} material="gold" icon={<Icons.money size={32} color="#FFFFFF" />} />
        </Animated.View>

        <Body align="center" style={s.away}>
          Away for <Body style={s.awayBold}>{formatDuration(offlineSeconds ?? 0)}</Body>
        </Body>
      </View>

      <Well contentStyle={s.earnings}>
        <View style={s.shrink}>
          <Label>Offline Earnings</Label>
          <T3D variant="hero" size={26} ink="money" numberOfLines={1} adjustsFontSizeToFit>
            {fmt(offlineEarnings)}
          </T3D>
        </View>

        <View style={s.rate}>
          <Value size={14} ink="good">1.25%</Value>
          <Label size={9}>Rate</Label>
        </View>
      </Well>

      <AdRescueButton
        boost="offlineDouble"
        material="gold"
        label={doubled ? "Already doubled" : "Double these earnings"}
        sublabel={doubled ? undefined : `Take ${fmt(offlineEarnings * 2)} instead`}
        canRun={!doubled}
        blockedLabel="Already doubled"
        successTitle="Earnings doubled"
        successSubtitle="The second half is already in your balance."
        onGranted={() => setDoubled(true)}
      />

      <Caption align="center" style={s.foot}>Capped at 1 hour · earn more by staying active</Caption>
    </Modal3D>
  );
}

const s = StyleSheet.create({
  center:   { alignItems: 'center', gap: 12 },
  shrink:   { flex: 1, minWidth: 0 },
  away:     { marginTop: 2 },
  awayBold: { fontVariant: ['tabular-nums'] },
  earnings: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rate: { alignItems: 'center', gap: 1 },
  foot: { marginTop: 10 },
});
