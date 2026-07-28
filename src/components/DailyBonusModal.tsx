import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { Icons } from '../theme/icons';
import { EmojiIcon } from './ui';
import { getDailyReward } from '../data/goals';
import { MoneyCounter } from './MoneyCounter';
import { formatMoney } from '../utils/formatMoney';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import {
  Modal3D, Well, Btn3D, Slot3D, Chip3D,
  T3D, Value, ValueSm, Caption, Label,
} from './ui3d';

interface Props {
  visible: boolean;
  onClose: () => void;
}

function fmtCountdown(ms: number): string {
  if (ms <= 0) return 'now';
  const totalSec = Math.ceil(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function DailyBonusModal({ visible, onClose }: Props) {
  const dailyStreak       = useGameStore(s => s.dailyStreak);
  const lastDailyBonus    = useGameStore(s => s.lastDailyBonus);
  const isDailyBonusReady = useGameStore(s => s.isDailyBonusReady);
  const claimDailyBonus   = useGameStore(s => s.claimDailyBonus);
  const [claimed, setClaimed]             = useState(false);
  const [claimedAmount, setClaimedAmount] = useState(0);

  // Modal3D owns the entrance; these two idle loops are the bespoke bits.
  const floatAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const nextStreak  = dailyStreak + 1;
  const todayReward = getDailyReward(nextStreak);
  const isReady     = isDailyBonusReady();
  const nextClaimMs = Math.max(0, (lastDailyBonus + 23 * 3600 * 1000) - Date.now());
  const currentDay  = (dailyStreak % 7) || 7;

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const day = i + 1;
    const reward = getDailyReward(Math.floor(dailyStreak / 7) * 7 + day);
    const isToday = day === (isReady ? currentDay + 1 : currentDay);
    const isPast  = day < (isReady ? currentDay + 1 : currentDay);
    return { day, reward, isToday, isPast };
  });

  useEffect(() => {
    if (!visible) { setClaimed(false); return; }

    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(floatAnim, { toValue: 0, duration: 1100, useNativeDriver: true }),
      ]),
    ).start();

    if (isReady) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.06, duration: 700, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1,    duration: 700, useNativeDriver: true }),
        ]),
      ).start();
    }
  }, [visible, isReady, floatAnim, pulseAnim]);

  const handleClaim = () => {
    const earned = claimDailyBonus();
    if (earned > 0) {
      setClaimedAmount(earned);
      setClaimed(true);
      haptics.success();
      playSfx('success');
    }
  };

  const floatY = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -8] });

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title="Daily Bonus"
      titleIcon={<Icons.calendar size={20} color="#FFFFFF" />}
      headerTone="gold"
      tone="steel"
      titleRight={
        <Chip3D
          icon={<Icons.heat size={12} color="#FFFFFF" />}
          iconTone="red"
          value={`${dailyStreak}`}
          suffix=" day"
          height={24}
        />
      }
      maxWidth={400}
      footer={
        claimed ? (
          <Btn3D label="Awesome!" material="blue" size="lg" fullWidth onPress={onClose} />
        ) : isReady ? (
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <Btn3D
              label={`Claim ${formatMoney(todayReward.cash)}`}
              material="green"
              size="lg"
              fullWidth
              glow
              haptic="success"
              onPress={handleClaim}
            />
          </Animated.View>
        ) : (
          <Btn3D label="Close" material="slate" size="lg" fullWidth onPress={onClose} />
        )
      }
    >
      {/* Floating reward medallion */}
      <View style={s.center}>
        <Animated.View style={{ transform: [{ translateY: floatY }] }}>
          <Slot3D
            size={72}
            material="gold"
            icon={<EmojiIcon emoji={todayReward.emoji} size={34} color="#FFFFFF" fallback="gift" />}
          />
        </Animated.View>
      </View>

      {/* Today's reward, or what you just collected */}
      {claimed ? (
        <Well contentStyle={s.rewardWell}>
          <Label>You Collected</Label>
          <MoneyCounter value={claimedAmount} style={s.claimedAmount} />
          <Caption align="center">Come back tomorrow for Day {nextStreak + 1}!</Caption>
        </Well>
      ) : (
        <Well contentStyle={s.rewardWell}>
          <Label>Today's Reward — {todayReward.label}</Label>
          <T3D variant="hero" size={30} ink="money">{formatMoney(todayReward.cash)}</T3D>
        </Well>
      )}

      {/* 7-day streak calendar */}
      <View style={s.calendar}>
        {weekDays.map(({ day, reward, isToday, isPast }) => (
          <View key={day} style={s.calCell}>
            <Slot3D
              size={38}
              material={isToday ? 'gold' : isPast ? 'green' : 'dim'}
              selected={isToday}
              icon={
                isPast
                  ? <Icons.success size={17} color="#FFFFFF" />
                  : <EmojiIcon emoji={reward.emoji} size={17} color="#FFFFFF" fallback="gift" />
              }
            />
            <Label size={9} ink={isToday ? 'money' : 'muted'}>D{day}</Label>
          </View>
        ))}
      </View>

      {!isReady && !claimed && (
        <Well contentStyle={s.notReady}>
          <ValueSm size={13}>Already claimed today</ValueSm>
          <Caption size={12}>Next bonus available in {fmtCountdown(nextClaimMs)}</Caption>
        </Well>
      )}
    </Modal3D>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center' },

  rewardWell:    { alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12, gap: 4 },
  claimedAmount: {
    fontFamily: 'Fredoka_700Bold',
    fontSize: 30,
    color: '#FFD24A',
    fontVariant: ['tabular-nums'],
  },

  calendar: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  calCell:  { alignItems: 'center', gap: 5 },

  notReady: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
});
