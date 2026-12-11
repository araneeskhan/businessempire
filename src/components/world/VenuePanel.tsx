import React, { memo, useEffect, useRef, useState } from 'react';
import { Animated, AppState, ScrollView, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { CircleDollarSign, Crosshair, Hammer, Trophy } from 'lucide-react-native';
import Svg from 'react-native-svg';
import { VenueArt } from './WorldAtlas';
import { WORLD_VENUES, newVenue, venueQuote, stadiumTicket, stadiumPayout, stadiumTarget, stadiumPosition, type VenueId, type VenueSection, type StadiumMatch } from '../../data/worldVenues';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { Bar3D, Btn3D, Caption, Label, Tabs3D, Value, ValueSm, Well, useInk } from '../ui3d';
import { useToast } from '../ui/Toast';
import { fmt } from '../../theme/tokens';
import { militaryTime } from './WorldWarRoom';
import { VenueManagement } from '../EngagementPanels';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { toNumberSafe } from '../../lib/num';


const VENUE_OUTCOME: Record<VenueId, string> = {
  stadium: 'Successful events lift Leisure Coast morale and occupancy.',
  harbor: 'Successful trade events improve delivery reputation and district occupancy.',
  exchange: 'Successful investments raise commercial demand and occupancy.',
  laboratory: 'Research can reduce freight fuel use or improve new leases.',
};

export const VenuePanel = memo(function VenuePanel({ id, initialSection = 'manage', onReviewDistrict }: {
  id: VenueId; initialSection?: VenueSection; onReviewDistrict?: () => void;
}) {
  const rule = WORLD_VENUES.find(v => v.id === id)!;
  const venue = useGameStore(s => s.worldVenues[id]) ?? newVenue();
  const match = useGameStore(s => s.stadiumMatch);
  const best = useGameStore(s => s.stadiumBest);
  const entries = useGameStore(s => s.stadiumEntries);
  const day = useGameStore(s => s.stadiumDay);
  const reports = useGameStore(s => s.venueReports);
  const engagement = useGameStore(s => s.engagementReports);
  const develop = useGameStore(s => s.developWorldVenue);
  const enter = useGameStore(s => s.enterStadium);
  const [tab, setTab] = useState<string>(initialSection);
  const now = useScreenNow(1000);
  const ink = useInk(), toast = useToast();
  const quote = venueQuote(id, venue.level, toNumberSafe(useGameStore.getState().incomePerSecond()));
  const ticket = stadiumTicket(toNumberSafe(useGameStore.getState().incomePerSecond()));
  const money = useGameStore.getState().money;
  const today = day >= Math.floor(now / 86400000) ? entries : 0;
  useEffect(() => { useGameStore.getState().tickWorldVenues(); }, [id]);
  const perform = (action: () => { ok: boolean; reason?: string }, title: string) => {
    const result = action(); toast.show({ variant: result.ok ? 'success' : 'warning', title: result.ok ? title : result.reason ?? 'Action unavailable', dismissAfter: 1500 });
  };
  const project = venue.project;
  return <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={s.row}><View style={s.art}><Svg width={96} height={90} viewBox="-50 -53 100 95"><VenueArt id={id} /></Svg></View>
      <View style={s.flex}><Label localize size={9}><GameLocalizedMessage message={"LOCAL DISTRICT VENUE / LEVEL {{v1}}"} values={{v1: (venue.level)}} /></Label><Value localize size={19}>{rule.name}</Value><Caption localize size={11}>{VENUE_OUTCOME[id]}</Caption></View>
    </View>
    <Tabs3D scrollable active={tab} onChange={setTab} tabs={[{ key: 'manage', label: 'Manage' }, ...(id === 'stadium' ? [{ key: 'play', label: 'Match Day' }] : []), { key: 'develop', label: 'Development' }, { key: 'record', label: 'Record' }]} material="teal" />
    {tab === 'manage' && <VenueManagement key={id} venue={id} />}
    {tab === 'play' && <>
      <View style={s.metrics}><View style={s.flex}><Label localize size={9}>PERSONAL BEST</Label><ValueSm size={20}>{best}%</ValueSm></View>
        <View style={s.flex}><Label localize size={9}>MATCHES TODAY</Label><ValueSm size={20}>{today}/3</ValueSm></View></View>
      {match ? <StadiumChallenge match={match} /> : <>
        <View style={s.row}><Trophy size={20} color={ink.warn} /><ValueSm localize size={16}>Five-shot precision challenge</ValueSm></View>
        <Caption localize size={12}>Finish all five shots to earn a cash prize, XP and Leisure Coast morale.</Caption>
        <Well contentStyle={s.project}><Label localize size={9}>MATCH REWARDS</Label>
          <ValueSm size={16}>{`${fmt(stadiumPayout(ticket, 0))} – ${fmt(stadiumPayout(ticket, 100))}`}</ValueSm>
          <Caption localize size={11}>Prize depends on accuracy. At 20% accuracy you earn back the ticket; 100% returns 300%. An unfinished match pays nothing.</Caption>
        </Well>
        <Btn3D label={today >= 3 ? 'Stadium closed until tomorrow' : 'Play a match'} sublabel={`Ticket ${fmt(ticket)} / Business cash`} icon={<Trophy size={17} color="#FFFFFF" />} material="red" fullWidth
          disabled={today >= 3 || money.lt(ticket)} onPress={() => perform(enter, 'Match started')} />
        {money.lt(ticket) && <Caption localize size={10} ink="warn">Not enough business cash for the ticket</Caption>}
      </>}
    </>}
    {tab === 'develop' && <>
      <View style={s.row}><Hammer size={19} color={ink.good} /><ValueSm localize size={15}>{rule.project}</ValueSm></View>
      <Bar3D value={venue.level / 3} material="teal" height={8} />
      <Caption localize size={12}><GameLocalizedMessage message={"{{v1}} target +{{v2}} / +3 per completed level"} values={{v1: (rule.metric), v2: (venue.level * 3)}} /></Caption>
      <Caption localize size={11}>Completed development improves the district that contains this venue.</Caption>
      {onReviewDistrict && <Btn3D label="Living City" size="sm" material="paper" onPress={onReviewDistrict} />}
      <View style={s.row}><CircleDollarSign size={16} color={ink.warn} /><Caption localize size={11}><GameLocalizedMessage message={"Capital committed {{v1}}"} values={{v1: (fmt(venue.invested))}} /></Caption></View>
      {project ? <Well contentStyle={s.project}><ValueSm localize size={14}><GameLocalizedMessage message={"Level {{v1}} under construction"} values={{v1: (project.level)}} /></ValueSm>
        <Bar3D value={(now - project.startedAt) / (project.completesAt - project.startedAt)} material="gold" height={7} />
        <Caption localize size={12}><GameLocalizedMessage message={"{{v1}} / {{v2}} committed"} values={{v1: (project.completesAt <= now ? 'Completing development...' : `${militaryTime((project.completesAt - now) / 1000)} remaining`), v2: (fmt(project.cost))}} /></Caption></Well>
        : <Btn3D label={venue.level >= 3 ? 'District venue fully developed' : `Develop level ${quote.next}`} sublabel={`${fmt(quote.cost)} / ${militaryTime(quote.seconds)} / +25 XP`}
          icon={<Hammer size={16} color="#FFFFFF" />} material="gold" fullWidth disabled={venue.level >= 3 || money.lt(quote.cost)} onPress={() => perform(() => develop(id), 'Development started')} />}
      {!project && venue.level < 3 && money.lt(quote.cost) && <Caption localize size={10} ink="warn">Not enough business cash for this project</Caption>}
    </>}
    {tab === 'record' && <>
      {engagement.filter(r => r.id.startsWith(`booking-${id}-`)).map(report => <View key={report.id} style={s.record}>
        <ValueSm localize size={13} ink={report.success ? 'good' : 'warn'}>{report.title}</ValueSm><Caption localize size={11}>{report.detail}</Caption>
        <Caption localize size={10}><GameLocalizedMessage message={"{{v1}} / Net {{v2}}"} values={{v1: (new Date(report.at).toLocaleString()), v2: (fmt(report.amount))}} /></Caption></View>)}
      {reports.filter(r => r.venue === id).map(report => <View key={report.id} style={s.record}><ValueSm localize size={13}>{report.title}</ValueSm><Caption size={10}>{new Date(report.at).toLocaleString()}</Caption><Caption localize size={11}>{report.detail}</Caption></View>)}
      {!reports.some(r => r.venue === id) && !engagement.some(r => r.id.startsWith(`booking-${id}-`)) && <Caption localize size={12}>No venue activity recorded yet.</Caption>}
    </>}
  </ScrollView>;
});

export const VenueCapitalRecord = memo(function VenueCapitalRecord() {
  const venues = useGameStore(s => s.worldVenues);
  const rows = Object.values(venues);
  if (!rows.length) return null;
  const invested = rows.reduce((n, v) => n + (v?.invested ?? 0), 0);
  const committed = rows.reduce((n, v) => n + (v?.project?.cost ?? 0), 0);
  return <View style={s.project}><ValueSm localize size={16}>District development</ValueSm>
    <View style={s.metrics}><View style={s.flex}><Label localize size={9}>COMPLETED CAPITAL</Label><ValueSm size={17}>{fmt(invested)}</ValueSm></View>
      <View style={s.flex}><Label localize size={9}>UNDER CONSTRUCTION</Label><ValueSm size={17}>{fmt(committed)}</ValueSm></View></View>
    <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} completed levels / Community infrastructure, not liquid portfolio assets"} values={{v1: (rows.reduce((n, v) => n + (v?.level ?? 0), 0))}} /></Caption>
  </View>;
});

function StadiumChallenge({ match }: { match: StadiumMatch }) {
  const now = useScreenNow(1000), ink = useInk(), toast = useToast();
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [width, setWidth] = useState(1);
  const progress = useRef(new Animated.Value(0)).current;
  const shot = match.scores.length;
  const target = stadiumTarget(match.id, shot);
  useEffect(() => { const sub = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => sub.remove(); }, []);
  useEffect(() => {
    if (!focused || !foreground) return;
    let frame = 0, last = 0;
    const move = () => {
      const time = Date.now(); if (time >= match.expiresAt) return;
      if (time - last >= 30) { progress.setValue(stadiumPosition(time - match.shotAt)); last = time; }
      frame = requestAnimationFrame(move);
    };
    move(); return () => cancelAnimationFrame(frame);
  }, [focused, foreground, match.shotAt, match.expiresAt, progress]);
  return <View style={s.challenge}>
    <View style={s.row}><Crosshair size={20} color={ink.good} /><ValueSm localize size={15}><GameLocalizedMessage message={"Shot {{v1}}/5"} values={{v1: (shot + 1)}} /></ValueSm><View style={s.flex} /><Caption size={11}>{militaryTime((match.expiresAt - now) / 1000)}</Caption></View>
    <Caption localize size={11}>Tap Shoot when the marker reaches the green zone.</Caption>
    <View style={s.scoreboard}>{Array.from({ length: 5 }, (_, i) => <View style={s.score} key={i}><Label size={8}>{i + 1}</Label><ValueSm size={13}>{match.scores[i] == null ? '-' : `${match.scores[i]}%`}</ValueSm></View>)}</View>
    <View style={[s.rail, { backgroundColor: ink.muted }]} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
      <View style={[s.target, { left: `${Math.max(0, target - 0.08) * 100}%`, width: '16%' }]} />
      <Animated.View style={[s.pointer, { transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(1, width - 8)] }) }] }]} />
    </View>
    <Btn3D label="Shoot" icon={<Crosshair size={18} color="#FFFFFF" />} material="teal" fullWidth disabled={now >= match.expiresAt}
      onPress={() => {
        const result = useGameStore.getState().takeStadiumShot();
        if (!result.ok) toast.show({ variant: 'info', title: result.reason ?? 'Match ended', dismissAfter: 2500 });
        else if (!useGameStore.getState().stadiumMatch) {
          const report = useGameStore.getState().venueReports.find(entry => entry.id === `match-${match.id}`);
          toast.show({ variant: 'success', title: 'Match complete', subtitle: report?.detail, dismissAfter: 5000 });
        }
      }} />
  </View>;
}

const s = StyleSheet.create({ content: { padding: 12, gap: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, flex: { flex: 1, minWidth: 0 },
  art: { width: 82, height: 82, overflow: 'hidden', alignItems: 'center' }, metrics: { flexDirection: 'row', gap: 12 }, project: { padding: 10, gap: 8 },
  record: { paddingVertical: 10, gap: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#809B9B' }, challenge: { gap: 12 },
  scoreboard: { flexDirection: 'row', gap: 5 }, score: { flex: 1, alignItems: 'center', gap: 5 },
  rail: { height: 34, borderRadius: 5, overflow: 'hidden' }, target: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#4CAA83' },
  pointer: { position: 'absolute', width: 8, top: 3, bottom: 3, borderRadius: 2, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#315F67' },
});
