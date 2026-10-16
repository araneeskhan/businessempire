import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { useNow } from '../context/ClockContext';
import { haptics } from '../theme/haptics';
import { useToast } from './ui/Toast';
import { CoinUnlockAction } from './CoinUnlockAction';
import { MediatedAdBanner } from './MediatedAdBanner';
import { COINS_PER_AD, DAILY_FREE_COINS, DAILY_AD_CAP, COIN_SINKS,
  adsRemaining, canClaimFree, msUntilReset, unlockProgress } from '../data/goldCoins';
import { adsAvailable, adsAreSimulated, showRewardedAd } from '../lib/rewardedAds';
import { getAdPresentation } from '../lib/adPresentation';
import { useAdPresentation } from '../hooks/useAdPresentation';
import { Modal3D, Well, Btn3D, Icon3D, Bar3D, Value, BodyBold, Caption, Label } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


export function GoldCoinsModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const [watching, setWatching] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const coins = useGameStore(s => s.goldCoins);
  const watched = useGameStore(s => s.adsWatchedToday);
  const dayStamp = useGameStore(s => s.adDayStamp);
  const freeClaim = useGameStore(s => s.lastFreeClaimAt);
  const owned = useGameStore(s => s.unlockedSinks);
  const now = useNow(1000, visible);
  const phase = useAdPresentation();
  const adState = { adsWatchedToday: watched, adDayStamp: dayStamp, lastFreeClaimAt: freeClaim };
  const left = adsRemaining(adState, now);
  const freeReady = canClaimFree(adState, now);
  const available = adsAvailable();
  const simulated = adsAreSimulated();
  const reset = msUntilReset(now);
  const hours = Math.floor(reset / 3_600_000);
  const minutes = Math.floor(reset % 3_600_000 / 60_000);
  const close = () => { if (!lock.current && getAdPresentation() === 'idle') onClose(); };

  const claimFree = () => {
    const reward = useGameStore.getState().claimFreeCoins();
    if (!reward) return;
    haptics.success();
    toast.show({ variant: 'success', title: `+${reward} gold coins`, subtitle: 'Free daily reward received.' });
  };
  const watch = async () => {
    const state = useGameStore.getState();
    if (lock.current || getAdPresentation() !== 'idle' || state.adsLeftToday() <= 0 || !available) return;
    lock.current = true;
    setWatching(true);
    const owner = state.saveOwnerId;
    try {
      const result = await showRewardedAd('rewarded', () => {
        if (useGameStore.getState().saveOwnerId !== owner) return;
        const reward = useGameStore.getState().grantAdReward();
        haptics[reward > 0 ? 'success' : 'warning']();
        if (mounted.current) toast.show({ variant: reward > 0 ? 'success' : 'warning',
          title: reward > 0 ? `+${reward} gold coins` : 'Daily limit reached',
          subtitle: simulated ? 'Development simulation - no real ad' : 'Rewarded video completed.' });
      });
      if (result.status === 'pending') {
        toast.show({ variant: 'info', title: 'Video closed', subtitle: 'Any confirmed reward will be applied automatically. Your coin allowance has not been used.' });
      } else if (result.status !== 'earned') {
        toast.show({ variant: 'info', title: result.status === 'dismissed' ? 'Video closed early' : 'No reward granted',
          subtitle: result.status === 'unavailable' || result.status === 'error' ? result.reason : 'Your coin allowance has not been used.' });
      }
    } finally {
      lock.current = false;
      if (mounted.current) setWatching(false);
    }
  };

  return (
    <Modal3D visible={visible} onClose={close} title="Gold Coins" headerTone="gold"
      titleIcon={<Icon3D name="coins" size={20} material="paper" />} scrollable
      dismissible={!watching} backdropDismiss={!watching} maxWidth={400}
      footer={<Btn3D label="Continue" material="blue" fullWidth disabled={watching} onPress={close} />}>
      <Well contentStyle={s.balance}>
        <Icon3D name="coins" size={48} material="gold" />
        <View style={s.balanceText}><Label localize>AVAILABLE COINS</Label>
          <Value size={28} ink="money" numberOfLines={1} adjustsFontSizeToFit>{String(coins)}</Value></View>
      </Well>
      <Label localize>DAILY REWARDS</Label>
      <Btn3D label={freeReady ? `Claim ${DAILY_FREE_COINS} free coins` : 'Daily coins collected'}
        sublabel={freeReady ? 'No video required' : `Resets in ${hours}h ${minutes}m`}
        material="green" fullWidth disabled={!freeReady} onPress={claimFree}
        icon={<Icon3D name="gift" size={18} material="paper" />} />
      <Btn3D label={watching ? (phase === 'confirming' ? 'Confirming reward...' : phase === 'showing' ? 'Video playing...' : 'Loading video...') : `Watch video / +${COINS_PER_AD} coins`}
        sublabel={!available ? 'Videos unavailable in this build' : left === 0 ? 'All daily videos used'
          : simulated ? 'Development simulation - no real ad' : 'Optional rewarded video'}
        material="gold" fullWidth disabled={!available || left <= 0 || phase !== 'idle' || watching}
        onPress={() => { void watch(); }}
        icon={watching ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Icon3D name="play" size={18} material="paper" />} />
      <View style={s.meter}>
        <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} of {{v2}} videos left"} values={{v1: (left), v2: (DAILY_AD_CAP)}} /></Caption>
        <Caption localize size={11}><GameLocalizedMessage message={"Reset {{v1}}h {{v2}}m"} values={{v1: (hours), v2: (minutes)}} /></Caption>
      </View>
      <Bar3D value={(DAILY_AD_CAP - left) / DAILY_AD_CAP} material="gold" height={8} animate={false} />
      <Label localize>PERMANENT UNLOCKS</Label>
      {COIN_SINKS.map(sink => {
        const unlocked = owned.includes(sink.id);
        const progress = unlockProgress(coins, sink.cost);
        return (
          <View key={sink.id} style={s.offer}>
            <View style={s.balance}>
              <Icon3D name={unlocked ? 'star' : 'brain'} size={36} material={unlocked ? 'green' : 'indigo'} />
              <View style={s.balanceText}><BodyBold localize>{sink.name}</BodyBold><Caption localize size={11}>{sink.pitch}</Caption></View>
            </View>
            {!unlocked && <><Bar3D value={Math.min(1, coins / sink.cost)} material="indigo" height={8} animate={false} />
              <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} / {{v2}} coins"} values={{v1: (Math.min(coins, sink.cost)), v2: (sink.cost)}} /></Caption></>}
            <CoinUnlockAction id={sink.id} />
            {!unlocked && !progress.affordable && <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} free claims, or {{v2}} completed videos (daily cap applies)."} values={{v1: (progress.freeDaysToGo), v2: (progress.adsToGo)}} /></Caption>}
            {sink.id === 'analyst' && <Caption localize size={11}>On-device recommendations. Purchases always use the normal game prices.</Caption>}
          </View>
        );
      })}
      <MediatedAdBanner visible={visible && phase === 'idle'} />
    </Modal3D>
  );
}
const s = StyleSheet.create({
  balance: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8 },
  balanceText: { flex: 1, minWidth: 0, gap: 3 },
  meter: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  offer: { gap: 8 },
});
export default GoldCoinsModal;
