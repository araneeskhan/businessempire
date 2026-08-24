/**
 * The Gold Coins wallet — balance, both earn paths, and what coins are for.
 *
 * Every rule it obeys is stated in `data/goldCoins.ts`; this file only draws
 * them. Two of them are visible in the layout rather than in a comment:
 *
 * ⚠️ THE FREE PATH IS DRAWN FIRST AND IS NEVER HIDDEN.
 *
 * The claim-for-nothing button sits ABOVE the watch-an-ad button, at the same
 * size, in a full accent material. That ordering is the difference between an
 * offer and an ad wall: a player who never wants to see a video must be able to
 * find the thing that costs them nothing without hunting for it. Putting the
 * monetised action second costs a little revenue and is the entire reason this
 * is a shortcut rather than a paywall.
 *
 * ⚠️ THE REWARD IS GRANTED BY THE STORE, ON AN `earned` RESULT, AND NOWHERE
 * ELSE.
 *
 * This component awaits `showRewardedAd()` and then hands off to
 * `grantAdReward()`, which re-checks the daily cap itself. Every non-`earned`
 * status ends in a toast and no coins. See `lib/rewardedAds.ts` for why "the ad
 * closed" is not the same event as "the player watched it".
 */
import React, { useCallback, useState } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';

import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { haptics } from '../theme/haptics';
import { useToast } from './ui/Toast';
import {
  COINS_PER_AD, DAILY_FREE_COINS, DAILY_AD_CAP, COIN_SINKS,
  adsRemaining, canClaimFree, msUntilReset,
} from '../data/goldCoins';
import { adsAvailable, adsAreSimulated, showRewardedAd } from '../lib/rewardedAds';
import {
  Modal3D, Panel, Well, Btn3D, Slot3D, Icon3D,
  Value, BodyBold, Caption, Label,
  glyphOn,
} from './ui3d';

/** The reset countdown is a clock label, so it ticks — and only it does. */
function ResetLine() {
  const now = useScreenNow(1000);
  const ms = msUntilReset(now);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return <Caption ink="muted">{`Resets in ${h}h ${m}m`}</Caption>;
}

export function GoldCoinsModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const toast = useToast();
  const [watching, setWatching] = useState(false);

  // Primitive selectors only — the rule NemesisCard documents.
  const coins           = useGameStore(s => s.goldCoins);
  const adsWatchedToday = useGameStore(s => s.adsWatchedToday);
  const adDayStamp      = useGameStore(s => s.adDayStamp);
  const lastFreeClaimAt = useGameStore(s => s.lastFreeClaimAt);
  const unlockedSinks   = useGameStore(s => s.unlockedSinks);

  const now       = Date.now();
  const adState   = { adsWatchedToday, adDayStamp, lastFreeClaimAt };
  const left      = adsRemaining(adState, now);
  const freeReady = canClaimFree(adState, now);
  const canAd     = adsAvailable();
  const simulated = adsAreSimulated();

  const claimFree = useCallback(() => {
    const got = useGameStore.getState().claimFreeCoins();
    if (got > 0) {
      haptics.success();
      toast.show({ variant: 'success', title: `+${got} Gold Coins`, subtitle: 'Free daily claim' });
    } else {
      haptics.warning();
      toast.show({ variant: 'info', title: 'Already claimed today', subtitle: 'Resets at midnight' });
    }
  }, [toast]);

  const watchAd = useCallback(async () => {
    if (watching) return;
    setWatching(true);
    haptics.tap();
    const res = await showRewardedAd();
    setWatching(false);

    // ⚠️ The ONLY branch that pays. See the header.
    if (res.status === 'earned') {
      const got = useGameStore.getState().grantAdReward();
      if (got > 0) {
        haptics.success();
        toast.show({
          variant: 'success',
          title: `+${got} Gold Coins`,
          // The toast carries the label too, not just the button: it is the part
          // that appears over other screens, so it is the part most likely to be
          // seen out of context. See `adsAreSimulated`.
          subtitle: simulated ? 'Simulated ad — dev build only' : 'Thanks for watching',
        });
      } else {
        haptics.warning();
        toast.show({ variant: 'info', title: 'Daily limit reached', subtitle: 'More videos tomorrow' });
      }
      return;
    }
    haptics.warning();
    if (res.status === 'dismissed') {
      toast.show({ variant: 'warning', title: 'Ad closed early', subtitle: 'No coins this time' });
    } else {
      toast.show({ variant: 'error', title: 'No ad available', subtitle: res.reason });
    }
  }, [watching, toast]);

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title="Gold Coins"
      headerTone="gold"
      titleIcon={<Icon3D name="coins" size={18} material={glyphOn('gold')} />}
      scrollable
    >
      {/* ── balance ─────────────────────────────────────────────────────── */}
      {/* ⚠️ `contentStyle`, not `style` — Well wraps its children in its own
          content view, so a `flexDirection: 'row'` on the outer surface never
          reaches them and the medallion and the number stack vertically. The
          same trap `StatCell` documents on the Dashboard's KPI grid. */}
      <Well contentStyle={s.balance}>
        <Slot3D
          size={52}
          material="gold"
          icon={<Icon3D name="coins" size={26} material={glyphOn('gold')} />}
        />
        <View style={s.balanceText}>
          <Value size={26} ink="money" numberOfLines={1}>{String(coins)}</Value>
          <Caption ink="muted">in your wallet</Caption>
        </View>
      </Well>

      {/* ── the free path, FIRST and at full size — see the header ───────── */}
      <Label ink="muted" style={s.sectionLabel}>EARN COINS</Label>

      <Btn3D
        label={freeReady ? `Claim ${DAILY_FREE_COINS} free coins` : 'Free coins claimed'}
        sublabel={freeReady ? 'Once a day · no ad' : 'Come back tomorrow'}
        material={freeReady ? 'green' : 'dim'}
        muted={!freeReady}
        fullWidth
        onPress={freeReady ? claimFree : undefined}
        disabled={!freeReady}
      />

      <View style={s.gap} />

      {/* The action-button rule: the accent means "you can press this". Out of
          videos or no ad provider is `dim` plus a label saying which. */}
      <Btn3D
        label={watching ? 'Loading ad…' : `Watch a video · +${COINS_PER_AD}`}
        sublabel={
          !canAd ? 'Not available in this build'
            : left === 0 ? 'Daily limit reached'
              // The simulation says so ON THE BUTTON, before it is pressed —
              // see `adsAreSimulated`. The remaining count still matters, so it
              // rides along rather than being replaced.
              : simulated ? `Simulated · no real ad · ${left}/${DAILY_AD_CAP} left`
                : `${left} of ${DAILY_AD_CAP} left today`
        }
        material={canAd && left > 0 && !watching ? 'gold' : 'dim'}
        muted={!(canAd && left > 0) || watching}
        fullWidth
        disabled={!canAd || left === 0 || watching}
        onPress={watchAd}
        icon={watching ? <ActivityIndicator size="small" /> : undefined}
      />

      <View style={s.resetRow}><ResetLine /></View>

      {/* ── what they buy ───────────────────────────────────────────────── */}
      <Label ink="muted" style={s.sectionLabel}>WHAT COINS BUY</Label>

      {COIN_SINKS.map(sink => {
        const owned = unlockedSinks.includes(sink.id);
        return (
          <Panel key={sink.id} flush style={s.sink}>
            <Panel.Row first>
              <Slot3D
                size={40}
                material={owned ? 'green' : 'indigo'}
                icon={<Icon3D name={owned ? 'star' : 'brain'} size={20} material={glyphOn(owned ? 'green' : 'indigo')} />}
              />
              <View style={s.sinkText}>
                <BodyBold numberOfLines={1}>{sink.name}</BodyBold>
                <Caption ink="muted" numberOfLines={2}>{sink.pitch}</Caption>
              </View>
              <View style={s.sinkPrice}>
                {owned
                  ? <Caption ink="good">OWNED</Caption>
                  : <BodyBold ink="money">{`${sink.cost}`}</BodyBold>}
              </View>
            </Panel.Row>
          </Panel>
        );
      })}

      {/*
        ⚠️ This sentence is a PROMISE, not flavour, and it is the one line in
        the app that tells a player what their attention is actually buying.
        It stays true only as long as `CoinGrant` keeps its two members — see
        `data/goldCoins.ts`. If it ever has to be softened, the feature is
        wrong, not the copy.

        ⚠️ It is now scoped to COINS, deliberately. It used to end "nothing you
        watch can be traded for an advantage over someone who doesn't", and
        `data/adBoosts.ts` made that false the day it shipped — a 2× turbo is
        exactly such an advantage. A promise that is broadly reassuring and
        narrowly untrue is worse than a narrower one that holds, so the claim
        now names the thing it actually covers, and the boosts state their own
        (different, weaker, still real) guarantee: capped daily, always
        temporary, never the only way through.
      */}
      <Caption ink="muted" style={s.footnote}>
        Coins unlock features and cosmetics only — never cash, never income.
        Boosts are a separate thing: they are capped every day, they always run
        out, and everything they speed up can also just be waited for.
      </Caption>
    </Modal3D>
  );
}

const s = StyleSheet.create({
  balance:      { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  // flex:1 + minWidth:0 so a five-figure balance ellipsises instead of pushing
  // the row past the panel edge at 360dp.
  balanceText:  { flex: 1, minWidth: 0, gap: 2 },
  sectionLabel: { marginTop: 16, marginBottom: 6 },
  gap:          { height: 8 },
  resetRow:     { alignItems: 'center', marginTop: 8 },
  sink:         { marginTop: 8 },
  sinkText:     { flex: 1, minWidth: 0, gap: 2 },
  sinkPrice:    { alignItems: 'flex-end', minWidth: 44 },
  footnote:     { marginTop: 14 },
});

export default GoldCoinsModal;
