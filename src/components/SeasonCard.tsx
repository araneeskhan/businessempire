/**
 * SeasonCard — the weekly ladder on the Dashboard.
 *
 * Shows the countdown, this season's score, the tier ladder and any unclaimed
 * cosmetic. Reads the store and renders; every rule lives in `data/season.ts`.
 *
 * ⚠️ Same selector rule as NemesisCard: every `useGameStore` selector here
 * returns a PRIMITIVE. Store getters that build arrays or objects
 * (`seasonClaimable()`, `seasonHistory`) produce a new reference per call, and
 * zustand compares snapshots by reference — selecting one directly is an
 * infinite render loop, not a slow render.
 */
import React, { useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';

import { useGameStore } from '../store/gameStore';
import {
  SEASON_TIERS, seasonIdAt, timeLeftMs, tierFor, nextTier, tierProgress,
  type SeasonTierId,
} from '../data/season';
import { useScreenNow } from '../context/ClockContext';
import { haptics } from '../theme/haptics';
import { fmt, fmtTime } from '../theme/tokens';
import {
  Panel, Well, Btn3D, Bar3D, Slot3D,
  T3D, Value, ValueSm, BodyBold, Caption, Label,
  type MaterialName,
} from './ui3d';

/** Its own component so only this label re-renders on the clock. */
function SeasonCountdown() {
  // Minute resolution: this is a 7-day countdown, and a per-second tick would
  // re-render for a digit nobody is watching. See the perf rules in CLAUDE.md.
  const now = useScreenNow(60_000);
  return <ValueSm size={13} ink="warn">{fmtTime(timeLeftMs(now))}</ValueSm>;
}

function TierPip({ tierId, reached, claimable }: {
  tierId: SeasonTierId; reached: boolean; claimable: boolean;
}) {
  const t = SEASON_TIERS.find(x => x.id === tierId)!;
  return (
    <View style={s.pip}>
      <Slot3D
        size={34}
        material={(reached ? t.material : 'dim') as MaterialName}
        icon={<T3D variant="label" size={11} ink={reached ? 'primary' : 'muted'}>{t.name[0]}</T3D>}
        qty={claimable ? '!' : undefined}
      />
      <Label size={8} align="center" numberOfLines={1}>{t.name}</Label>
    </View>
  );
}

export function SeasonCard() {
  const seasonId = useGameStore(st => st.seasonId);
  const score = useGameStore(st => st.seasonScoreNow());
  const bestRank = useGameStore(st => st.seasonBestRank);
  const titleCount = useGameStore(st => st.seasonTitles.length);
  // Primitive: the number of claims, not the array itself.
  const claimedCount = useGameStore(st => st.seasonClaimedTiers.length);
  const claimTier = useGameStore(st => st.claimSeasonTier);
  const claimableOf = useGameStore(st => st.seasonClaimable);

  const [, forceTick] = useState(0);

  // Derived in the render body, not in a selector — see the header note.
  const claimable = claimableOf();
  const cur = tierFor(score);
  const nxt = nextTier(score);
  const pct = tierProgress(score);

  const onClaim = useCallback(() => {
    const next = claimableOf()[0];
    if (!next) return;
    haptics.success();
    claimTier(next);
    forceTick(n => n + 1);
  }, [claimTier, claimableOf]);

  // The first tick adopts the live season; until then there is nothing true to
  // show, so render nothing rather than a zeroed card.
  if (!seasonId) return null;

  return (
    <Panel title={`Season ${seasonId}`} headerTone="teal">
      <View style={s.head}>
        <View style={s.headText}>
          <BodyBold size={13}>{cur.name}{cur.title ? ` · ${cur.title}` : ''}</BodyBold>
          <Caption size={11}>Earned this week — resets every Monday</Caption>
        </View>
        <View style={s.headRight}>
          <Label size={8}>ENDS IN</Label>
          <SeasonCountdown />
        </View>
      </View>

      <View style={s.statRow}>
        <Well style={s.flex1} contentStyle={s.stat}>
          <Value size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(score)}</Value>
          <Label size={9} align="center">Score</Label>
        </Well>
        <Well style={s.flex1} contentStyle={s.stat}>
          <Value size={15} ink={bestRank ? 'good' : 'muted'}>{bestRank ? `#${bestRank}` : '—'}</Value>
          <Label size={9} align="center">Best rank</Label>
        </Well>
        <Well style={s.flex1} contentStyle={s.stat}>
          <Value size={15} ink="primary">{titleCount}</Value>
          <Label size={9} align="center">Titles</Label>
        </Well>
      </View>

      <Bar3D
        value={pct}
        material={(cur.id === 'unranked' ? 'blue' : cur.material) as MaterialName}
        height={16}
        label={nxt ? `${fmt(score)} / ${fmt(nxt.min)}` : 'Top tier'}
        style={s.mt8}
      />

      <View style={s.ladder}>
        {SEASON_TIERS.filter(t => t.min > 0).map(t => (
          <TierPip
            key={t.id}
            tierId={t.id}
            reached={score >= t.min}
            claimable={claimable.includes(t.id)}
          />
        ))}
      </View>

      {/* Cosmetic only — never cash, never a multiplier. See data/season.ts. */}
      <Btn3D
        label={claimable.length ? `Claim ${claimable.length} reward${claimable.length > 1 ? 's' : ''}` : 'Nothing to claim'}
        material={claimable.length ? 'green' : 'dim'}
        muted={!claimable.length}
        disabled={!claimable.length}
        fullWidth
        style={s.mt8}
        onPress={onClaim}
      />
      <Caption size={10} align="center" style={s.mt6}>
        {claimedCount > 0 ? `${claimedCount} claimed this season · ` : ''}Rewards are cosmetic titles only
      </Caption>
    </Panel>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  headRight: { alignItems: 'flex-end', gap: 2 },
  statRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  stat: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  ladder: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  pip: { alignItems: 'center', gap: 3, flex: 1 },
  flex1: { flex: 1 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
});

export default SeasonCard;
