import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Check, ChevronDown, ChevronUp, Gift, Trophy, Users } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import {
  SEASON_TIERS, TIER_TROPHIES, claimableTiers, divisionBenchmark,
  mutatorForSeason, nextTier, seasonDateLabel, seasonIdAt, seasonWindow,
  simulateDivision, tierFor, tierProgress, type SeasonTierId,
} from '../data/season';
import { useScreenNow } from '../context/ClockContext';
import { useToast } from './ui/Toast';
import { fmt } from '../theme/tokens';
import { useSkinThemeName } from '../theme/skinTheme';
import { inkFor } from '../theme/skin';
import {
  Panel, Well, Btn3D, Bar3D, Slot3D, Icon3D,
  Value, ValueSm, BodyBold, Caption, Label, glyphOn,
  type MaterialName, type GlyphName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage3 } from "../i18n/LocalizedText";




const TIER_GLYPH: Record<SeasonTierId, GlyphName> = {
  unranked: 'user', bronze: 'medal', silver: 'star',
  gold: 'trophy', platinum: 'crown', diamond: 'gem',
};
const RUNGS = SEASON_TIERS.filter(tier => tier.min > 0);

function SeasonCountdown({ id }: { id: number }) {
  const now = useScreenNow(60_000);
  const window = seasonWindow(id);
  const minutes = Math.max(0, Math.ceil((window.endsAt - now) / 60_000));
  const days = Math.floor(minutes / 1440), hours = Math.floor(minutes % 1440 / 60);
  return <View style={styles.timer}>
    <Label localize size={8}>{now < window.startsAt ? 'DATE OUT OF SYNC' : 'ENDS IN'}</Label>
    <ValueSm localize size={12}>{now < window.startsAt ? 'Paused' : days ? <GameLocalizedMessage3 message={"{{v1}}d {{v2}}h"} values={{v1: (days), v2: (hours)}} /> : <GameLocalizedMessage3 message={"{{v1}}h {{v2}}m"} values={{v1: (hours), v2: (minutes % 60)}} />}</ValueSm>
  </View>;
}

function SeasonCardImpl() {
  const seasonId = useGameStore(s => s.seasonId);
  const score = useGameStore(s => s.seasonScoreNow());
  const claimed = useGameStore(s => s.seasonClaimedTiers);
  const history = useGameStore(s => s.seasonHistory);
  const tickSeason = useGameStore(s => s.tickSeason);
  const claimTier = useGameStore(s => s.claimSeasonTier);
  const noteRank = useGameStore(s => s.noteSeasonRank);
  const [details, setDetails] = useState(false);
  const now = useScreenNow(60_000);
  const toast = useToast();
  const ink = inkFor(useSkinThemeName() === 'dark' ? 'dark' : 'light');

  useEffect(() => { tickSeason(); }, [tickSeason, now]);

  const current = tierFor(score), next = nextTier(score);
  const accent = (current.id === 'unranked' ? 'teal' : current.material) as MaterialName;
  const theme = mutatorForSeason(seasonId);
  const available = claimableTiers(score, claimed);
  const benchmark = divisionBenchmark(history[0]?.score ?? 0);
  const division = useMemo(() => simulateDivision(seasonId, score, now, benchmark), [seasonId, score, now, benchmark]);
  const player = division.find(entry => entry.isPlayer)!;
  const standings = division.slice(0, 5);
  if (player.rank > 5) standings.push(player);

  useEffect(() => {
    if (seasonId === seasonIdAt(Date.now())) noteRank(player.rank);
  }, [seasonId, player.rank, noteRank]);

  const onClaim = useCallback(() => {
    const state = useGameStore.getState();
    state.tickSeason();
    const tiers = state.seasonClaimable();
    const count = tiers.filter(tier => claimTier(tier)).length;
    if (count) toast.show({
      variant: 'success', title: count === 1 ? 'Season reward collected' : `${count} season rewards collected`,
      subtitle: tiers.filter(tier => useGameStore.getState().seasonClaimedTiers.includes(tier))
        .map(tier => SEASON_TIERS.find(item => item.id === tier)?.title).join(' / '),
      dismissAfter: 1500,
    });
    else if (state.seasonId !== useGameStore.getState().seasonId) toast.show({
      variant: 'info', title: 'A new weekly season has started', subtitle: 'Previous results have been archived', dismissAfter: 1500,
    });
  }, [claimTier, toast]);

  if (!seasonId) return null;

  return <Panel title="Weekly Season" headerTone={accent} padding={12} bodyStyle={styles.body}
    titleIcon={<Icon3D name="trophy" size={19} material={glyphOn(accent)} flat />}
    titleRight={<SeasonCountdown id={seasonId} />}>
    <View style={styles.row}>
      <Slot3D size={42} material={theme.material}
        icon={<Icon3D name={theme.glyph} size={24} material={glyphOn(theme.material)} />} />
      <View style={styles.flex}>
        <BodyBold size={13}>{theme.name}</BodyBold>
        <Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} / UTC"} values={{v1: (seasonDateLabel(seasonId))}} /></Caption>
      </View>
    </View>

    <View style={styles.summary}>
      <View style={styles.flex}>
        <Label localize size={9}>WEEKLY EARNINGS</Label>
        <Value size={23} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(score)}</Value>
        <Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} of {{v3}} rewards collected"} values={{v1: (current.title || 'Unranked'), v2: (claimed.length), v3: (RUNGS.length)}} /></Caption>
      </View>
      <View style={styles.tier}>
        <Icon3D name={TIER_GLYPH[current.id]} size={30} material={accent} />
        <BodyBold size={12}>{current.name}</BodyBold>
      </View>
    </View>

    <View style={styles.row}>
      <Caption localize size={11} containerStyle={styles.flex}>{next ? <GameLocalizedMessage message={"Next: {{v1}} / {{v2}}"} values={{v1: (next.name), v2: (next.title)}} /> : 'Diamond reached'}</Caption>
      <ValueSm localize size={11} ink={next ? 'warn' : 'good'}>{next ? <GameLocalizedMessage message={"{{v1}} left"} values={{v1: (fmt(next.min - score))}} /> : 'Top tier'}</ValueSm>
    </View>
    <Bar3D value={tierProgress(score)} material={(next?.material ?? accent) as MaterialName}
      height={12} animate={false} />

    <View style={styles.rewardTrack}>
      {RUNGS.map(tier => <View key={tier.id} style={styles.reward}>
        <View style={styles.slot}>
          <Slot3D size={38} material={tier.material as MaterialName} selected={available.includes(tier.id)}
            qty={available.includes(tier.id) ? '!' : undefined}
            icon={<Icon3D name={TIER_GLYPH[tier.id]} size={21} material={glyphOn(tier.material as MaterialName)} />} />
          {claimed.includes(tier.id) && <View style={styles.check}><Check size={11} color="#19815E" strokeWidth={3} /></View>}
        </View>
        <Label localize size={8} ink={claimed.includes(tier.id) ? 'good' : 'primary'} align="center">{tier.name}</Label>
        <Caption size={9} align="center">{fmt(tier.min)}</Caption>
      </View>)}
    </View>

    {available.length > 0 && <Btn3D label={`Collect ${available.length} reward${available.length === 1 ? '' : 's'}`}
      icon={<Gift size={16} color="#FFFFFF" />} material="green" size="sm" fullWidth onPress={onClaim} />}

    <Pressable onPress={() => setDetails(value => !value)} accessibilityRole="button"
      accessibilityLabel={details ? 'Collapse season details' : 'Show season rewards and NPC standings'}
      accessibilityState={{ expanded: details }} style={styles.detailsButton}>
      <Users size={15} color={ink.muted} />
      <Caption localize size={11} containerStyle={styles.flex}><GameLocalizedMessage2 message={"NPC rivals / #{{v1}} of {{v2}}"} values={{v1: (player.rank), v2: (division.length)}} /></Caption>
      {details ? <ChevronUp size={16} color={ink.muted} /> : <ChevronDown size={16} color={ink.muted} />}
    </Pressable>

    {details && <>
      <Well contentStyle={styles.detailBody}>
        <View style={styles.row}><Trophy size={15} color={ink.muted} /><BodyBold localize size={12}>Season Rewards</BodyBold></View>
        {RUNGS.map(tier => <View style={styles.row} key={tier.id}>
          <Icon3D name={TIER_GLYPH[tier.id]} size={20} material={tier.material as MaterialName} />
          <View style={styles.flex}>
            <BodyBold localize size={11}>{tier.title}</BodyBold>
            <Caption size={9}>{tier.name}{TIER_TROPHIES[tier.id] ? ' / Vault trophy' : ' / Title'}</Caption>
          </View>
          <Caption size={10} ink={claimed.includes(tier.id) ? 'good' : available.includes(tier.id) ? 'warn' : 'muted'}>
            {claimed.includes(tier.id) ? 'Collected' : available.includes(tier.id) ? 'Ready' : fmt(tier.min)}
          </Caption>
        </View>)}
      </Well>
      <Well contentStyle={styles.detailBody}>
        <View style={styles.row}>
          <BodyBold localize size={12} containerStyle={styles.flex}>NPC Standings</BodyBold>
          <Caption localize size={9}>Simulated rivals</Caption>
        </View>
        {standings.map(entry => <View key={entry.id} style={[styles.standing, entry.isPlayer && styles.player]}>
          <ValueSm size={11} containerStyle={styles.rank}>#{entry.rank}</ValueSm>
          <Slot3D size={26} material={entry.material}
            icon={<Icon3D name={entry.avatarGlyph} size={15} material={glyphOn(entry.material)} />} />
          <View style={styles.flex}>
            <BodyBold size={11} numberOfLines={1} ink={entry.isPlayer ? 'good' : 'primary'}>{entry.name}</BodyBold>
            <Caption localize size={9} numberOfLines={1}>{entry.title}</Caption>
          </View>
          <ValueSm size={11} ink={entry.isPlayer ? 'money' : 'primary'}>{fmt(entry.score)}</ValueSm>
        </View>)}
      </Well>
      {history[0] && <Caption localize size={10}><GameLocalizedMessage2 message={"Last week: {{v1}} / {{v2}} earned"} values={{v1: (tierFor(history[0].score).name), v2: (fmt(history[0].score))}} /></Caption>}
    </>}
  </Panel>;
}

const styles = StyleSheet.create({
  body: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  timer: { alignItems: 'flex-end', gap: 2 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 2 },
  tier: { alignItems: 'center', gap: 3, minWidth: 65 },
  rewardTrack: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  reward: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  slot: { position: 'relative' },
  check: { position: 'absolute', top: -3, right: -3, backgroundColor: '#FFFFFF', borderRadius: 8, padding: 2 },
  detailsButton: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  detailBody: { padding: 10, gap: 10 },
  standing: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 5, paddingHorizontal: 4 },
  player: { borderLeftWidth: 2, borderLeftColor: '#2EAC85' },
  rank: { width: 25 },
});

export const SeasonCard = memo(SeasonCardImpl);
export default SeasonCard;
