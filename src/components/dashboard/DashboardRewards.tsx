import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { DAILY_COOLDOWN_MS, nextDailyStreak, rewardCountdown } from '../../data/rewardTiming';
import { getDailyReward } from '../../data/goals';
import { fmt } from '../../theme/tokens';
import { Btn3D, Caption, Icon3D, Panel, ValueSm } from '../ui3d';
import { useToast } from '../ui';

export const DashboardRewards = memo(function DashboardRewards({ onSpin }: { onSpin: () => void }) {
  const streak = useGameStore(s => s.dailyStreak), lastBonus = useGameStore(s => s.lastDailyBonus);
  const lastSpin = useGameStore(s => s.lastDailySpinAt);
  const now = useScreenNow(), toast = useToast();
  const bonusAt = lastBonus + DAILY_COOLDOWN_MS, spinAt = lastSpin + DAILY_COOLDOWN_MS;
  const bonusReady = now >= bonusAt, spinReady = now >= spinAt;
  const nextStreak = nextDailyStreak(streak, lastBonus, now);
  return <View style={s.row}>
    <Panel style={s.tile} padding={12} radius={8}><View style={s.body}>
      <View style={s.heading}><Icon3D name="sparkle" size={21} material="gold" /><ValueSm size={14} containerStyle={s.flex}>Daily reward</ValueSm></View>
      <Caption size={11}>{bonusReady ? `Day ${nextStreak} / ${fmt(getDailyReward(nextStreak).cash)} + ${100 * nextStreak} XP` : `${streak}-day streak`}</Caption>
      {bonusReady ? <Btn3D label="Claim reward" material="green" size="sm" fullWidth haptic="none" onPress={() => {
        const earned = useGameStore.getState().claimDailyBonus();
        toast.show(earned > 0 ? { variant: 'success', title: 'Daily reward claimed', amount: earned, dismissAfter: 1500 }
          : { variant: 'info', title: 'Already claimed', dismissAfter: 1500 });
      }} /> : <Caption size={11} ink="good">Next in {rewardCountdown(bonusAt - now)}</Caption>}
    </View></Panel>
    <Panel style={s.tile} padding={12} radius={8}><View style={s.body}>
      <View style={s.heading}><Icon3D name="dice" size={21} material="teal" /><ValueSm size={14} containerStyle={s.flex}>Daily spin</ValueSm></View>
      <Caption size={11}>{spinReady ? 'One free spin is ready' : 'Free spin used this cycle'}</Caption>
      {spinReady ? <Btn3D label="Spin" accessibilityLabel="Open the daily spin wheel" material="teal" size="sm" fullWidth onPress={onSpin} />
        : <Caption size={11} ink="soft">Next in {rewardCountdown(spinAt - now)}</Caption>}
    </View></Panel>
  </View>;
});
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexBasis: 140, minWidth: 0 }, body: { gap: 8 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  flex: { flex: 1, minWidth: 0 },
});
