import React, { useState, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, Platform, useWindowDimensions } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useGameStore } from '../store/gameStore';
import { SPIN_REWARDS, scaledSpinReward, type SpinRewardDef } from '../data/dailySpin';
import { DAILY_COOLDOWN_MS, rewardCountdown } from '../data/rewardTiming';
import { useNow } from '../context/ClockContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { Icons } from '../theme/icons';
import { EmojiIcon } from './ui';
import { formatMoney } from '../utils/formatMoney';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import { Modal3D, Well, Btn3D, Icon3D, T3D, Caption, Label, BodyBold } from './ui3d';
import { AdRescueButton } from './AdRescueButton';

interface Props { visible: boolean; onClose: () => void }

const COLORS = ['#2F79D8', '#F0A81F', '#3FA524', '#E23B2E', '#7C3AED', '#14B8A6', '#F2761B', '#7A93B2'];
const SIZE = 260;
const RADIUS = SIZE / 2;
const SLICE = 360 / SPIN_REWARDS.length;
const TOTAL_WEIGHT = SPIN_REWARDS.reduce((sum, reward) => sum + reward.weight, 0);
function pointAt(angle: number, radius: number) {
  const radians = angle * Math.PI / 180;
  return { x: RADIUS + radius * Math.sin(radians), y: RADIUS - radius * Math.cos(radians) };
}
function describeReward(reward: SpinRewardDef): string {
  switch (reward.type) {
    case 'cash': return formatMoney(reward.value);
    case 'xp': return `+${reward.value} XP`;
    case 'tokens': return `+${reward.value} prestige token${reward.value === 1 ? '' : 's'}`;
    case 'surge': return `${reward.value}x income / ${Math.round((reward.surgeDurationMs ?? 0) / 60_000)} min`;
  }
}

export function DailySpinModal({ visible, onClose }: Props) {
  const lastSpin = useGameStore(s => s.lastDailySpinAt);
  const tickets = useGameStore(s => s.rewardedSpinTickets);
  const streak = useGameStore(s => s.dailyStreak);
  const now = useNow(1000, visible);
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const diameter = Math.max(160, Math.min(SIZE, width - 96));
  const scale = diameter / SIZE;
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<SpinRewardDef | null>(null);
  const [showOdds, setShowOdds] = useState(false);
  const locked = useRef(false);
  const rotation = useRef(new Animated.Value(0)).current;
  const ready = now - lastSpin >= DAILY_COOLDOWN_MS;
  const canSpin = ready || tickets > 0;
  const close = () => { if (!locked.current) onClose(); };

  useEffect(() => {
    if (visible) { setResult(null); setSpinning(false); setShowOdds(false); rotation.setValue(0); }
    return () => { rotation.stopAnimation(); locked.current = false; };
  }, [visible, rotation]);

  const spin = () => {
    if (locked.current) return;
    locked.current = true;
    const reward = useGameStore.getState().spinDailyWheel();
    if (!reward) { locked.current = false; return; }
    setSpinning(true);
    setResult(null);
    rotation.setValue(0);
    haptics.tap();
    const index = SPIN_REWARDS.findIndex(item => item.id === reward.id);
    Animated.timing(rotation, {
      toValue: 6 * 360 - (index + 0.5) * SLICE,
      duration: reduced ? 0 : 3200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start(({ finished }) => {
      if (!finished) return;
      locked.current = false;
      setResult(reward);
      setSpinning(false);
      haptics.success();
      playSfx('success');
    });
  };

  return (
    <Modal3D visible={visible} onClose={close} dismissible={!spinning} backdropDismiss={!spinning}
      title="Daily Spin" titleIcon={<Icons.dice size={20} color="#FFFFFF" />}
      headerTone="purple" maxWidth={400} scrollable
      footer={result
        ? <Btn3D label="Continue" material="blue" fullWidth onPress={close} />
        : <Btn3D label={spinning ? 'Spinning...' : ready ? 'Free spin' : tickets > 0 ? 'Use extra spin' : 'Close'}
          material={canSpin ? 'green' : 'slate'} fullWidth disabled={spinning}
          onPress={canSpin ? spin : close} icon={canSpin ? <Icon3D name="play" size={16} material="paper" /> : undefined} />}
    >
      <View style={[s.wheel, { width: diameter }]}>
        <View style={[s.pointer, { left: diameter / 2 - 10 }]} />
        <Animated.View style={{ width: diameter, height: diameter,
          transform: [{ rotate: rotation.interpolate({ inputRange: [0, 36000], outputRange: ['0deg', '36000deg'] }) }] }}>
          <Svg width={diameter} height={diameter} viewBox="0 0 260 260">
            {SPIN_REWARDS.map((reward, index) => {
              const start = pointAt(index * SLICE, RADIUS - 5);
              const end = pointAt((index + 1) * SLICE, RADIUS - 5);
              return <Path key={reward.id} fill={COLORS[index]} stroke="#FFFFFF" strokeWidth={1.5}
                d={`M 130,130 L ${start.x},${start.y} A 125,125 0 0 1 ${end.x},${end.y} Z`} />;
            })}
            <Circle cx={130} cy={130} r={126} fill="none" stroke="#D89B29" strokeWidth={7} />
            <Circle cx={130} cy={130} r={25} fill="#FFE08A" stroke="#B87A13" strokeWidth={4} />
          </Svg>
          {SPIN_REWARDS.map((reward, index) => {
            const angle = (index + 0.5) * SLICE;
            const position = pointAt(angle, RADIUS * 0.65);
            return <View key={reward.id} style={[s.symbol,
              { left: position.x * scale - 16, top: position.y * scale - 16, transform: [{ rotate: `${angle}deg` }] }]}>
              <EmojiIcon emoji={reward.emoji} size={20 * scale} color="#FFFFFF" fallback="gift" />
            </View>;
          })}
        </Animated.View>
      </View>
      <Well contentStyle={s.result}>
        <Label localize>{result ? 'REWARD ADDED' : spinning ? 'CHOOSING YOUR REWARD' : ready ? 'READY TO SPIN' : 'NEXT FREE SPIN'}</Label>
        {result
          ? <><T3D localize variant="value" size={22} ink="money" align="center" numberOfLines={2}>{describeReward(result)}</T3D><Caption localize>{result.label}</Caption></>
          : <Caption localize align="center">{spinning ? 'Good luck!' : ready ? 'Cash, XP, income surges and prestige tokens' : rewardCountdown(lastSpin + DAILY_COOLDOWN_MS - now)}</Caption>}
      </Well>
      {!spinning && !ready && tickets === 0 && <AdRescueButton boost="extraSpin" label="Extra daily spin"
        sublabel="Same prize pool and odds" material="gold" size="sm" onGranted={() => setResult(null)} />}
      {!spinning && !!result && tickets > 0 && <Btn3D label="Use extra spin" material="gold" fullWidth onPress={spin} />}
      {!ready && tickets > 0 && <Caption localize align="center">Extra spin ready. Your free-spin timer is unchanged.</Caption>}
      <Btn3D label={showOdds ? 'Hide prize pool' : 'Prize pool & odds'} material="slate" size="sm"
        fullWidth disabled={spinning} onPress={() => setShowOdds(value => !value)}
        icon={<Icons.info size={14} color="#FFFFFF" />} />
      {showOdds && SPIN_REWARDS.map(reward => (
        <View key={reward.id} style={s.odds}>
          <View style={s.details}><BodyBold localize size={12}>{reward.label}</BodyBold>
            <Caption localize size={11}>{describeReward(scaledSpinReward(reward, streak))}</Caption></View>
          <Label>{Math.round(reward.weight / TOTAL_WEIGHT * 100)}%</Label>
        </View>
      ))}
    </Modal3D>
  );
}

const s = StyleSheet.create({
  wheel: { alignSelf: 'center', paddingTop: 18, paddingBottom: 4 },
  pointer: { position: 'absolute', top: 4, zIndex: 2, width: 0, height: 0,
    borderLeftWidth: 10, borderRightWidth: 10, borderTopWidth: 18,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#FFE08A' },
  symbol: { position: 'absolute', width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  result: { alignItems: 'center', padding: 12, gap: 5 },
  odds: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 },
  details: { flex: 1, minWidth: 0, gap: 2 },
});
