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
 *
 * ── What the rebuild fixed ────────────────────────────────────────────────
 *
 * **The card never named the prize.** A season grants exactly one thing — a
 * TITLE — and the card's footnote said "Rewards are cosmetic titles only"
 * without printing a single one. That is the identical defect the Daily Bonus
 * calendar had (seven anonymous squares, no way to learn what Day 5 paid): the
 * player could not find out what Silver was worth without reaching Silver. The
 * tier you hold and the tier you are climbing to now both carry their title.
 *
 * **Unreached tiers were `dim`.** `skin.ts` defines `dim` as "locked /
 * unaffordable", so a ladder you are actively climbing rendered as a row of
 * grey — the same misuse the action-button rule and the hero roster document.
 * Every pip carries its own tier material now; the STATE language is the one
 * the Daily Bonus grid established: claimed = neutral `slate` + a check (done,
 * not disabled) · claimable = its accent + the '!' badge + the ladder's only
 * white ring · ahead = its accent, full saturation.
 *
 * **Five single letters (B S G P D) in five squares** is the
 * compare-them-in-a-row case the tab bar documents, and the letter only
 * repeated the label directly beneath it. Each tier gets the one OBJECT that
 * names it instead — medal · star · trophy · crown · gem — no two sharing a
 * silhouette, escalating in the order the ladder does.
 *
 * **The header band wears the tier you hold.** Ranking up used to change a
 * caption; it now repaints the card.
 */
import React, { memo, useCallback, useState } from 'react';
import { View, StyleSheet } from 'react-native';

import { useGameStore } from '../store/gameStore';
import {
  SEASON_TIERS, timeLeftMs, tierFor, nextTier, tierProgress,
  type SeasonTier, type SeasonTierId,
} from '../data/season';
import { useScreenNow } from '../context/ClockContext';
import { haptics } from '../theme/haptics';
import { Icons } from '../theme/icons';
import { fmt, fmtTime } from '../theme/tokens';
import {
  Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D, Icon3D,
  Value, ValueSm, BodyBold, Caption, Label,
  useSurface, resolveMaterial, glyphOn, cast,
  type MaterialName, type GlyphName,
} from './ui3d';

/**
 * One object per tier, never a letter. They read side by side, so no two may
 * share a silhouette — the rule `HeroPortrait` and the tab bar both carry.
 */
const TIER_GLYPH: Record<SeasonTierId, GlyphName> = {
  unranked: 'user',
  bronze:   'medal',
  silver:   'star',
  gold:     'trophy',
  platinum: 'crown',
  diamond:  'gem',
};

/** The five claimable tiers. `unranked` is a floor, not a rung. */
const RUNGS: SeasonTier[] = SEASON_TIERS.filter(t => t.min > 0);

/** Its own component so only this label re-renders on the clock. */
function SeasonCountdown() {
  // Minute resolution: this is a 7-day countdown, and a per-second tick would
  // re-render for a digit nobody is watching. See the perf rules in CLAUDE.md.
  const now = useScreenNow(60_000);
  return <ValueSm size={13}>{fmtTime(timeLeftMs(now))}</ValueSm>;
}

type RungState = 'claimed' | 'claimable' | 'ahead';

function TierPip({ tier, state }: { tier: SeasonTier; state: RungState }) {
  const mat = tier.material as MaterialName;
  const isClaimed = state === 'claimed';
  const isClaimable = state === 'claimable';

  return (
    <View style={s.pip}>
      <View style={s.pipSlotWrap}>
        <Slot3D
          size={40}
          material={isClaimed ? mat : isClaimable ? 'gold' : mat}
          selected={isClaimable}
          qty={isClaimable ? '!' : undefined}
          icon={
            <Icon3D
              name={TIER_GLYPH[tier.id]}
              size={22}
              material={isClaimable ? 'gold' : glyphOn(mat)}
            />
          }
        />
        {isClaimed && (
          <View style={s.claimedCheckBadge}>
            <Icons.success size={13} color="#16A34A" />
          </View>
        )}
      </View>
      <Label
        size={8}
        align="center"
        numberOfLines={1}
        ink={isClaimed ? 'good' : isClaimable ? 'warn' : 'primary'}
      >
        {tier.name}
      </Label>
    </View>
  );
}

/**
 * The rail behind the pips. Without it five medallions read as five unrelated
 * icons; with it they read as one climb with the player standing somewhere on
 * it. Drawn from the PANEL's surface tone, not a fixed hex, so it stays a
 * carved groove in both themes.
 */
function LadderRail({ fill, material }: { fill: number; material: MaterialName }) {
  const surface = useSurface();
  const groove = surface.tone === 'light' ? 'rgba(0,0,0,0.16)' : 'rgba(0,0,0,0.34)';
  const m = resolveMaterial(material);
  return (
    <View pointerEvents="none" style={[s.rail, { backgroundColor: groove }]}>
      <View
        style={[
          s.railFill,
          { width: `${Math.round(Math.max(0, Math.min(1, fill)) * 100)}%`, backgroundColor: m.face[0] },
        ]}
      />
    </View>
  );
}

/** Vertical hairline between stat cells — same surface-derived rule as the rail. */
function CellDivider() {
  const surface = useSurface();
  return (
    <View
      style={[
        s.cellDiv,
        { backgroundColor: surface.tone === 'light' ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)' },
      ]}
    />
  );
}

function SeasonCardImpl() {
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

  const accent = (cur.id === 'unranked' ? 'teal' : cur.material) as MaterialName;
  const reached = RUNGS.filter(t => score >= t.min).length;
  // Whole rungs cleared plus the partial climb toward the next one.
  const railFill = Math.min(1, (reached + pct) / RUNGS.length);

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
    <Panel
      title={`Season ${seasonId}`}
      headerTone={accent}
      titleIcon={<Icon3D name={TIER_GLYPH[cur.id]} size={19} material={glyphOn(accent)} flat />}
      titleRight={
        <View style={s.timer}>
          <Label size={8}>ENDS IN</Label>
          <SeasonCountdown />
        </View>
      }
    >
      {/* ── Who you are this week ── */}
      <View style={s.head}>
        <Surface3D
          material={accent}
          radius={28}
          depth={3.5}
          stroke={2}
          grow={false}
          style={cast.sm}
          contentStyle={s.medal}
        >
          <Icon3D name={TIER_GLYPH[cur.id]} size={30} material={glyphOn(accent)} />
        </Surface3D>

        <View style={s.headText}>
          <BodyBold size={16} numberOfLines={1}>{cur.name}</BodyBold>
          {/* The title IS the reward. It was never printed before. */}
          <Caption size={11} numberOfLines={1}>
            {cur.title ? `“${cur.title}”` : 'No title yet — reach Bronze'}
          </Caption>
        </View>

        <View style={s.headRight}>
          <Label size={8}>SCORE</Label>
          <Value size={17} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(score)}</Value>
        </View>
      </View>

      <Well style={s.mt10} contentStyle={s.stats}>
        <View style={s.cell}>
          <View style={s.statIconRow}>
            <Icons.trophy size={12} color="#FBBF24" />
            <Value size={14} ink={bestRank ? 'good' : 'muted'}>{bestRank ? `#${bestRank}` : '—'}</Value>
          </View>
          <Label size={8} align="center">Best rank</Label>
        </View>
        <CellDivider />
        <View style={s.cell}>
          <View style={s.statIconRow}>
            <Icons.award size={12} color="#38BDF8" />
            <Value size={14} ink="primary">{titleCount}</Value>
          </View>
          <Label size={8} align="center">Titles owned</Label>
        </View>
        <CellDivider />
        <View style={s.cell}>
          <View style={s.statIconRow}>
            <Icons.crown size={12} color="#10B981" />
            <Value size={14} ink={claimedCount ? 'good' : 'muted'}>{claimedCount}/{RUNGS.length}</Value>
          </View>
          <Label size={8} align="center">Claimed</Label>
        </View>
      </Well>

      {/* ── What you are climbing to, and what it pays ── */}
      <View style={[s.nextRow, s.mt10]}>
        <View style={s.nextLabelRow}>
          {nxt && <Icon3D name={TIER_GLYPH[nxt.id]} size={13} material={nxt.material as MaterialName} flat />}
          <Label size={9}>NEXT</Label>
        </View>
        {/* A title is a proper noun; `Label` upper-cases, so it rides a
            `Caption` instead — “MAGNATE” reads as shouting, not as a name. */}
        <Caption size={11} numberOfLines={1} containerStyle={s.flex1}>
          {nxt ? `${nxt.name} · “${nxt.title}”` : 'Top tier held'}
        </Caption>
        <ValueSm size={11} ink={nxt ? 'warn' : 'good'}>
          {nxt ? `${fmt(nxt.min - score)} to go` : 'Untouchable'}
        </ValueSm>
      </View>

      <Bar3D
        value={pct}
        material={(nxt ? nxt.material : cur.material) as MaterialName}
        height={18}
        label={nxt ? `${fmt(score)} / ${fmt(nxt.min)}` : fmt(score)}
        style={s.mt4}
      />

      {/* ── The ladder ── */}
      <View style={s.ladder}>
        <LadderRail fill={railFill} material={accent} />
        {RUNGS.map(t => (
          <TierPip
            key={t.id}
            tier={t}
            state={
              claimable.includes(t.id) ? 'claimable'
                : score >= t.min ? 'claimed'
                  : 'ahead'
            }
          />
        ))}
      </View>

      {/* Cosmetic only — never cash, never a multiplier. See data/season.ts. */}
      <Btn3D
        label={claimable.length ? `Claim ${claimable.length} title${claimable.length > 1 ? 's' : ''}` : 'Nothing to claim'}
        sublabel={claimable.length ? RUNGS.filter(t => claimable.includes(t.id)).map(t => t.title).join(' · ') : undefined}
        material={claimable.length ? 'green' : 'dim'}
        icon={claimable.length ? <Icons.sparkles size={16} color="#FFFFFF" /> : undefined}
        muted={!claimable.length}
        disabled={!claimable.length}
        glow={claimable.length > 0}
        fullWidth
        style={s.mt10}
        onPress={onClaim}
      />
      <Caption size={10} align="center" style={s.mt6}>
        Titles only — a season never grants money or a multiplier
      </Caption>
    </Panel>
  );
}

const s = StyleSheet.create({
  timer: { alignItems: 'flex-end' },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  medal: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  headText: { flex: 1, minWidth: 0, gap: 2 },
  headRight: { alignItems: 'flex-end', gap: 1, maxWidth: 110 },

  stats: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  cell: { flex: 1, alignItems: 'center', gap: 2 },
  statIconRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  cellDiv: { width: StyleSheet.hairlineWidth * 2, alignSelf: 'stretch' },

  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nextLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flex1: { flex: 1, minWidth: 0 },

  // The rail sits at the medallions' vertical centre (40 / 2 = 20) behind them.
  ladder: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  rail: {
    position: 'absolute', left: 6, right: 6, top: 18, height: 6,
    borderRadius: 3, overflow: 'hidden',
  },
  railFill: { height: '100%', borderRadius: 3 },
  pip: { alignItems: 'center', gap: 4, flex: 1 },
  pipSlotWrap: { position: 'relative' },
  claimedCheckBadge: {
    position: 'absolute',
    top: -3,
    right: -4,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.25,
    shadowRadius: 2,
    elevation: 3,
  },

  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt10: { marginTop: 10 },
});


/**
 * ⚠️ MEMOISED BECAUSE THE DASHBOARD RE-RENDERS EVERY SECOND, ALWAYS.
 *
 * `metaSlice.tick()` runs on a 1s interval and writes
 * `money: s.money.add(earned)` unconditionally — `.add()` returns a NEW Decimal
 * even when `earned` is 0 — and DashboardScreen selects `s.money` at its top
 * level. So the whole screen re-renders once a second for every player, from a
 * brand-new account with no income to a maxed empire.
 *
 * This component takes NO PROPS and reads everything it needs from the store
 * itself, so `memo` here can only ever skip a re-render caused by the parent;
 * its own subscriptions, clock ticks and state are untouched. Without it, the
 * careful scoping inside this file is defeated from the outside — the inner
 * timer split exists precisely so the per-second cost is one label, and the
 * parent was re-rendering the entire card around it anyway.
 */
export const SeasonCard = memo(SeasonCardImpl);

export default SeasonCard;
