import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useGameStore } from '../store/gameStore';
import { SPIN_REWARDS, type SpinRewardDef } from '../data/dailySpin';
import { Icons } from '../theme/icons';
import { EmojiIcon } from './ui';
import { MoneyCounter } from './MoneyCounter';
import { formatMoney } from '../utils/formatMoney';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import {
  Modal3D, Well, Btn3D, T3D, ValueSm, Caption, Label,
} from './ui3d';

interface Props {
  visible: boolean;
  onClose: () => void;
}

// One solid color per wedge — a casino wheel reads better with flat, highly
// distinct colors than with the game's usual gradient materials.
const WEDGE_COLORS = [
  '#2F79D8', '#F0A81F', '#3FA524', '#E23B2E',
  '#7C3AED', '#14B8A6', '#F2761B', '#7A93B2',
];

const WHEEL_SIZE   = 260;
const RADIUS       = WHEEL_SIZE / 2;
const SLICE_ANGLE  = 360 / SPIN_REWARDS.length;
const FULL_SPINS    = 6;
const SPIN_DURATION = 3800;

/** Point on the wheel's circle at `angleDeg`, measured clockwise from 12 o'clock. */
function pointAt(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: RADIUS + radius * Math.sin(rad), y: RADIUS - radius * Math.cos(rad) };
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

function describeReward(reward: SpinRewardDef): string {
  switch (reward.type) {
    case 'cash':   return formatMoney(reward.value);
    case 'xp':     return `+${reward.value} XP`;
    case 'tokens': return `+${reward.value} Prestige Token${reward.value !== 1 ? 's' : ''}`;
    case 'surge':  return `${reward.value}× income for ${Math.round((reward.surgeDurationMs ?? 0) / 60_000)} min`;
  }
}

export function DailySpinModal({ visible, onClose }: Props) {
  const lastDailySpinAt = useGameStore(s => s.lastDailySpinAt);
  const isDailySpinReady = useGameStore(s => s.isDailySpinReady);
  const spinDailyWheel   = useGameStore(s => s.spinDailyWheel);

  const [spinning, setSpinning] = useState(false);
  const [result, setResult]     = useState<SpinRewardDef | null>(null);
  const rotationAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      setResult(null);
      setSpinning(false);
      rotationAnim.setValue(0);
    }
  }, [visible, rotationAnim]);

  const isReady     = isDailySpinReady();
  const nextSpinMs  = Math.max(0, (lastDailySpinAt + 23 * 3600 * 1000) - Date.now());

  const revealResult = (reward: SpinRewardDef) => {
    setResult(reward);
    setSpinning(false);
    haptics.success();
    playSfx('success');
  };

  const handleSpin = () => {
    if (spinning || !isReady) return;
    const reward = spinDailyWheel();
    if (!reward) return;

    const idx = SPIN_REWARDS.findIndex(r => r.id === reward.id);
    // Rotate so the picked slice's center lands under the fixed top pointer,
    // plus a few full spins for a satisfying flourish.
    const targetRotation = FULL_SPINS * 360 - (idx + 0.5) * SLICE_ANGLE;

    setSpinning(true);
    haptics.tap();
    rotationAnim.setValue(0);

    Animated.timing(rotationAnim, {
      toValue: targetRotation,
      duration: SPIN_DURATION,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (finished) {
        revealResult(reward);
      }
    });
  };

  const spinInterpolate = rotationAnim.interpolate({
    inputRange: [0, 36000],
    outputRange: ['0deg', '36000deg'],
  });

  const wedgePaths = SPIN_REWARDS.map((reward, i) => {
    const start = pointAt(i * SLICE_ANGLE, RADIUS);
    const end   = pointAt((i + 1) * SLICE_ANGLE, RADIUS);
    const d = `M ${RADIUS},${RADIUS} L ${start.x},${start.y} A ${RADIUS},${RADIUS} 0 0 1 ${end.x},${end.y} Z`;
    return <Path key={reward.id} d={d} fill={WEDGE_COLORS[i % WEDGE_COLORS.length]} stroke="#0B0F1A" strokeWidth={2} />;
  });

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title="Daily Spin"
      titleIcon={<Icons.dice size={20} color="#FFFFFF" />}
      headerTone="purple"
      tone="steel"
      maxWidth={400}
      footer={
        result ? (
          <Btn3D label="Awesome!" material="blue" size="lg" fullWidth onPress={onClose} />
        ) : spinning ? (
          // spinDailyWheel() already applied its effect and flipped
          // isDailySpinReady() to false the instant Spin was pressed — this
          // branch must come before the isReady check below, or the footer
          // flashes "Close" for the ~4s the wheel is still visually spinning.
          <Btn3D label="Spinning…" material="green" size="lg" fullWidth muted disabled />
        ) : isReady ? (
          <Btn3D
            label="Spin"
            material="green"
            size="lg"
            fullWidth
            glow
            haptic="success"
            onPress={handleSpin}
          />
        ) : (
          <Btn3D label="Close" material="slate" size="lg" fullWidth onPress={onClose} />
        )
      }
    >
      <View style={s.wheelWrap}>
        {/* Fixed pointer at 12 o'clock */}
        <View style={s.pointer} />
        <Animated.View style={[{ width: WHEEL_SIZE, height: WHEEL_SIZE, transform: [{ rotate: spinInterpolate }] }]}>
          <Svg width={WHEEL_SIZE} height={WHEEL_SIZE}>
            {wedgePaths}
          </Svg>
          {SPIN_REWARDS.map((reward, i) => {
            const angle = (i + 0.5) * SLICE_ANGLE;
            const pos = pointAt(angle, RADIUS * 0.62);
            return (
              <View
                key={reward.id}
                style={[
                  s.wedgeLabel,
                  { left: pos.x - 16, top: pos.y - 16, transform: [{ rotate: `${angle}deg` }] },
                ]}
              >
                <EmojiIcon emoji={reward.emoji} size={20} color="#FFFFFF" fallback="gift" />
              </View>
            );
          })}
        </Animated.View>
      </View>

      {result ? (
        <Well contentStyle={s.rewardWell}>
          <Label>You Won</Label>
          {result.type === 'cash'
            ? <MoneyCounter value={result.value} style={s.claimedAmount} />
            : <T3D variant="hero" size={26} ink="money">{describeReward(result)}</T3D>}
          <Caption align="center">{result.label} — come back tomorrow for another spin!</Caption>
        </Well>
      ) : spinning ? (
        <Caption size={12} align="center">Spinning…</Caption>
      ) : !isReady ? (
        <Well contentStyle={s.notReady}>
          <ValueSm size={13}>Already spun today</ValueSm>
          <Caption size={12}>Next spin available in {fmtCountdown(nextSpinMs)}</Caption>
        </Well>
      ) : (
        <Caption size={12} align="center">One free spin a day — cash, XP, income surges, and rare prestige tokens.</Caption>
      )}
    </Modal3D>
  );
}

const s = StyleSheet.create({
  // Fixed WHEEL_SIZE width (not just alignItems:'center') because absolutely
  // positioned children (the pointer) ignore a parent's alignItems/justify
  // Content entirely in RN — they need real coordinates to center against.
  wheelWrap: { width: WHEEL_SIZE, alignSelf: 'center', alignItems: 'center', paddingTop: 20, paddingBottom: 8 },
  pointer: {
    position: 'absolute',
    top: 4,
    left: WHEEL_SIZE / 2 - 10,
    zIndex: 2,
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 16,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFD24A',
  },
  wedgeLabel: { position: 'absolute', width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },

  rewardWell:    { alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12, gap: 4 },
  claimedAmount: {
    fontFamily: 'Fredoka_700Bold',
    fontSize: 28,
    color: '#FFD24A',
    fontVariant: ['tabular-nums'],
  },

  notReady: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
});
