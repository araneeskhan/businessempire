import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { Icons } from '../theme/icons';
import { getDailyReward } from '../data/goals';
import { MoneyCounter } from './MoneyCounter';
import { formatMoney } from '../utils/formatMoney';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import {
  Modal3D, Well, Btn3D, Slot3D, Chip3D, Icon3D,
  T3D, Value, ValueSm, Caption, Label,
  type GlyphName,
} from './ui3d';

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** Days per streak cycle. The reward table in `getDailyReward` is this long. */
const CYCLE = 7;

/**
 * Icon per day of the cycle, matching the reward table's own escalation
 * (gift → cash → gem → trophy → crown). Indexed by cycle day, so it cannot
 * drift out of alignment with `getDailyReward`'s 7-entry table the way the
 * old per-reward emoji strings could.
 */
const DAY_GLYPH: GlyphName[] = ['gift', 'money', 'coins', 'money', 'gem', 'trophy', 'crown'];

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

  const isReady     = isDailyBonusReady();
  const nextStreak  = dailyStreak + 1;
  const todayReward = getDailyReward(nextStreak);
  const nextClaimMs = Math.max(0, (lastDailyBonus + 23 * 3600 * 1000) - Date.now());

  /**
   * Position in the current 7-day cycle.
   *
   * `claimedInCycle` is how many days of THIS cycle are already banked (0–6),
   * and `nextDay` is the one you'd collect next (1–7). Both the header label
   * and the day strip derive from these two numbers, so they cannot disagree.
   *
   * The previous version computed `(dailyStreak % 7) || 7`, which had two
   * bugs. The `|| 7` turned a brand-new player's 0 into 7, so someone who had
   * never claimed anything saw all seven days rendered as already collected.
   * And when the bonus was already claimed for the day it highlighted the day
   * you'd just taken rather than the next one, so the header read "Day 3"
   * while the strip lit up D2 — the two halves of the same panel describing
   * different days.
   */
  const claimedInCycle = dailyStreak % CYCLE;
  const nextDay        = claimedInCycle + 1;
  /** Cycle multiplier from getDailyReward — surfaced so the ×N is explicable. */
  const cycleMult      = Math.min(5, 1 + Math.floor((nextStreak - 1) / CYCLE) * 0.5);

  const weekDays = Array.from({ length: CYCLE }, (_, i) => {
    const day = i + 1;
    return {
      day,
      reward: getDailyReward(Math.floor(dailyStreak / CYCLE) * CYCLE + day),
      glyph:  DAY_GLYPH[i],
      isNext: day === nextDay,
      isPast: day <= claimedInCycle,
    };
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
  const heroGlyph = DAY_GLYPH[(nextDay - 1) % CYCLE];

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title="Daily Bonus"
      titleIcon={<Icon3D name="gift" size={20} material="gold" />}
      headerTone="gold"
      tone="steel"
      titleRight={
        <Chip3D
          icon={<Icons.heat size={12} color="#FFFFFF" />}
          iconTone="red"
          value={`${dailyStreak}`}
          suffix={dailyStreak === 1 ? ' day' : ' days'}
          height={26}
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
            size={78}
            material="gold"
            icon={<Icon3D name={claimed ? 'coins' : heroGlyph} size={40} material="gold" />}
          />
        </Animated.View>
      </View>

      {/* What you're about to get, or just got */}
      {claimed ? (
        <Well contentStyle={s.rewardWell}>
          <Label>You Collected</Label>
          <MoneyCounter value={claimedAmount} style={s.claimedAmount} />
          <Caption align="center">Come back tomorrow for Day {nextDay}</Caption>
        </Well>
      ) : (
        <Well contentStyle={s.rewardWell}>
          {/* Day number is the CYCLE day, so it always matches the strip below. */}
          <Label>{isReady ? `Day ${nextDay} Reward` : `Next Reward · Day ${nextDay}`}</Label>
          <T3D variant="hero" size={32} ink="money">{formatMoney(todayReward.cash)}</T3D>
          {cycleMult > 1 && (
            <Chip3D
              icon={<Icon3D name="sparkle" size={11} material="gold" />}
              iconTone="gold"
              value={`×${cycleMult.toFixed(1)}`}
              suffix=" cycle bonus"
              tone="well"
              height={22}
            />
          )}
        </Well>
      )}

      {/* 7-day streak calendar */}
      <View style={s.calendar}>
        {weekDays.map(({ day, glyph, isNext, isPast }) => (
          <View key={day} style={s.calCell}>
            <Slot3D
              size={38}
              material={isNext ? 'gold' : isPast ? 'green' : 'dim'}
              selected={isNext}
              icon={
                isPast
                  ? <Icons.success size={17} color="#FFFFFF" />
                  : <Icon3D name={glyph} size={19} material={isNext ? 'gold' : 'dim'} />
              }
            />
            <Label size={9} ink={isNext ? 'money' : 'muted'}>D{day}</Label>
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

  rewardWell:    { alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12, gap: 5 },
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
