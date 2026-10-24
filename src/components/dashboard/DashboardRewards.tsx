import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Clock3 } from 'lucide-react-native';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { DAILY_COOLDOWN_MS, nextDailyStreak, rewardCountdown } from '../../data/rewardTiming';
import { getDailyReward } from '../../data/goals';
import { fmt } from '../../theme/tokens';
import { Btn3D, Caption, Icon3D, Panel, ValueSm, useInk } from '../ui3d';
import { useToast } from '../ui';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";


export const DashboardRewards = memo(function DashboardRewards({ onSpin }: { onSpin: () => void }) {
  const streak = useGameStore(s => s.dailyStreak), lastBonus = useGameStore(s => s.lastDailyBonus);
  const lastSpin = useGameStore(s => s.lastDailySpinAt);
  const tickets = useGameStore(s => s.rewardedSpinTickets);
  const now = useScreenNow(), toast = useToast();
  const bonusAt = lastBonus + DAILY_COOLDOWN_MS, spinAt = lastSpin + DAILY_COOLDOWN_MS;
  const bonusReady = now >= bonusAt, spinReady = now >= spinAt;
  const nextStreak = nextDailyStreak(streak, lastBonus, now);
  return <View style={s.row}>
    <Panel style={s.tile} bodyStyle={s.body} padding={12} radius={8}><View style={s.summary}>
      <View style={s.heading}><Icon3D name="sparkle" size={21} material="gold" /><ValueSm localize size={14} containerStyle={s.flex}>Daily reward</ValueSm></View>
      <Caption localize size={11}>{bonusReady ? <GameLocalizedMessage message={"Day {{v1}} / {{v2}} + {{v3}} XP"} values={{v1: (nextStreak), v2: (fmt(getDailyReward(nextStreak).cash)), v3: (100 * nextStreak)}} /> : <GameLocalizedMessage message={"{{v1}}-day streak"} values={{v1: (streak)}} />}</Caption>
      </View><View style={s.footer}>
      {bonusReady ? <Btn3D label="Claim reward" material="green" size="sm" fullWidth haptic="none" onPress={() => {
        const earned = useGameStore.getState().claimDailyBonus();
        toast.show(earned > 0 ? { variant: 'success', title: 'Daily reward claimed', amount: earned, dismissAfter: 1500 }
          : { variant: 'info', title: 'Already claimed', dismissAfter: 1500 });
      }} /> : <RewardCooldown remaining={bonusAt - now} />}
    </View></Panel>
    <Panel style={s.tile} bodyStyle={s.body} padding={12} radius={8}><View style={s.summary}>
      <View style={s.heading}><Icon3D name="dice" size={21} material="teal" /><ValueSm localize size={14} containerStyle={s.flex}>Daily spin</ValueSm></View>
      <Caption localize size={11}>{spinReady ? 'One free spin is ready' : tickets > 0 ? 'Extra spin ready' : 'Free spin used this cycle'}</Caption>
      {!spinReady && <Caption size={11} ink="soft"><GameLocalizedMessage message="Next in {{v1}}" values={{ v1: rewardCountdown(spinAt - now) }} /></Caption>}
      </View><View style={s.footer}><Btn3D label={spinReady ? 'Spin' : tickets > 0 ? 'Use extra spin' : 'Open wheel'} accessibilityLabel="Open the daily spin wheel"
        material={spinReady || tickets > 0 ? 'teal' : 'slate'} size="sm" fullWidth onPress={onSpin} />
    </View></Panel>
  </View>;
});
function RewardCooldown({ remaining }: { remaining: number }) {
  const ink = useInk();
  return <View style={s.cooldown}><View accessible={false}><Clock3 size={13} color={ink.soft} /></View>
    <Caption size={11} ink="soft" containerStyle={s.flex}><GameLocalizedMessage message="Next in {{v1}}" values={{ v1: rewardCountdown(remaining) }} /></Caption>
  </View>;
}
const s = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexBasis: 140, minWidth: 0 }, body: { flexGrow: 1, justifyContent: 'space-between', gap: 12 },
  summary: { gap: 7 }, footer: { minHeight: 44, justifyContent: 'center' }, cooldown: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  flex: { flex: 1, minWidth: 0 },
});
