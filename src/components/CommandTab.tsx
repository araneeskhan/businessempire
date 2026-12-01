/**
 * CommandTab — HQ's cross-system operations board.
 *
 * Portfolio's Ledger answers "where is my money?". This answers "what is
 * running, and what is sitting idle?" — the question that previously required
 * visiting six screens to answer.
 *
 * ⚠️ Same selector rule as LedgerTab: `selectCommandBoard()` builds a fresh
 * array per call, so it is read imperatively via `getState()` and refreshed off
 * `useScreenNow`, which also unsubscribes while the tab is unfocused.
 */
import React, { useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';

import { useGameStore } from '../store/gameStore';
import { EventsModal, EventBrief } from './EventsModal';
import { WorldModal } from './world/WorldModal';
import { WorldBrief } from './world/WorldBrief';
import { CommsModal } from './CommsModal';
import { ProfileModal } from './ProfileModal';
import { useNavigation } from '@react-navigation/native';
import { requestFocus } from '../lib/navFocus';
import { OperationsBrief } from './EmpireOperations';
import { ControlNetworkBrief } from './ControlNetwork';
import { RiskBrief } from './RiskDesk';
import { selectCommandBoard } from '../store/commandSelector';
import { needsAttention, type CommandState, type CommandGlyph } from '../data/command';
import { getCurrentChapter } from '../data/goals';
import { useScreenNow } from '../context/ClockContext';
import { useSkinThemeName } from '../theme/skinTheme';
import {
  Panel, Well, Bar3D, Icon3D, Slot3D, glyphOn,
  T3D, Value, ValueSm, BodyBold, Caption, Label,
  type MaterialName, type InkRole, type GlyphName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { translateLabel, useLanguage } from '../i18n';
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



/**
 * `idle` gets its own colour — deliberately blue, not grey.
 *
 * Grey reads as "disabled / nothing to do here", which is the exact opposite
 * of what an idle row means: it is unspent capacity and the most actionable
 * thing on the board. Same principle as the action-button rule in CLAUDE.md.
 */
const STATE_MATERIAL: Record<CommandState, MaterialName> = {
  active: 'green', idle: 'blue', warn: 'orange', bad: 'red',
};
const STATE_INK: Record<CommandState, InkRole> = {
  active: 'good', idle: 'soft', warn: 'warn', bad: 'bad',
};
const STATE_LABEL: Record<CommandState, string> = {
  active: 'Running', idle: 'Idle', warn: 'Check', bad: 'Urgent',
};

/** Refresh at a 15s resolution: nothing here changes faster than a queue. */
const REFRESH_MS = 15_000;

export function CommandTab() {
  useLanguage();
  const [eventsOpen, setEventsOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [contactCode, setContactCode] = useState<string | null>(null);
  const [worldQuery, setWorldQuery] = useState('');
  const navigation = useNavigation<any>();
  useScreenNow(REFRESH_MS);
  const rows = selectCommandBoard(useGameStore.getState());
  const attention = needsAttention(rows);

  const light = useSkinThemeName() === 'light';
  const divider = light ? s.dividerLight : s.dividerDark;

  const running = rows.filter(r => r.state === 'active').length;
  const urgent = rows.filter(r => r.state === 'bad').length;

  const claimedGoalIds = useGameStore(st => st.claimedGoalIds);
  const chapterInfo = getCurrentChapter(claimedGoalIds?.length ?? 0);

  return (
    <>
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <ControlNetworkBrief />
      <EventBrief onOpen={() => setEventsOpen(true)} />
      <WorldBrief onOpen={() => { setWorldQuery(''); setWorldOpen(true); }} />
      <RiskBrief />
      <OperationsBrief />

      {/* CEO Strategic Directives / Corporate Roadmap */}
      <Panel padding={14} elevation="lg" headerTone={chapterInfo.current.material}>
        <View style={s.chapterHead}>
          <Slot3D
            size={40}
            material={chapterInfo.current.material}
            icon={<Icon3D name={chapterInfo.current.glyph as GlyphName} size={20} material={glyphOn(chapterInfo.current.material)} />}
          />
          <View style={s.flex1}>
            <View style={s.rowBetween}>
              <BodyBold localize size={13}>{chapterInfo.current.title}</BodyBold>
              <ValueSm size={11} ink="good"><GameLocalizedMessage message="{{count}} goals" values={{ count: claimedGoalIds?.length ?? 0 }} /></ValueSm>
            </View>
            <Caption localize size={10} ink="muted">{chapterInfo.current.codename}</Caption>
          </View>
        </View>

        <Well radius={8} contentStyle={s.directiveWellContent} style={s.directiveWell}>
          <Icon3D name="sparkle" size={14} material="gold" />
          <View style={s.flex1}>
            <Label localize size={8}>ACTIVE EXECUTIVE MANDATE</Label>
            <BodyBold localize size={11} numberOfLines={1}>{chapterInfo.current.perkDescription}</BodyBold>
          </View>
        </Well>

        {chapterInfo.next && (
          <View style={s.nextDirectiveWrap}>
            <View style={s.rowBetween}>
              <Caption size={10}><GameLocalizedMessage message="Next: {{title}}" values={{ title: translateLabel(chapterInfo.next.title) }} /></Caption>
              <Caption size={10} ink="soft">{claimedGoalIds?.length ?? 0} / {chapterInfo.next.requiredClaims}</Caption>
            </View>
            <Bar3D value={chapterInfo.progress} material={chapterInfo.next.material} height={8} style={s.directiveBar} />
            <Caption size={9} ink="muted"><GameLocalizedMessage message="Upcoming: {{effect}}" values={{ effect: translateLabel(chapterInfo.next.perkDescription) }} /></Caption>
          </View>
        )}
      </Panel>

      <Panel padding={14} elevation="lg">
        <Label localize>Operations</Label>
        <T3D localize variant="hero" size={30} ink={urgent > 0 ? 'bad' : attention.length ? 'warn' : 'good'}>
          {attention.length === 0 ? 'All clear' : <GameLocalizedMessage message="Attention needed: {{count}}" values={{count: attention.length}} />}
        </T3D>
        <Caption localize size={11}>
          {attention.length === 0
            ? 'Every system is running — nothing idle, nothing overdue'
            : 'Idle capacity earns nothing. Each row below names where to act.'}
        </Caption>

        <View style={s.totals}>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink="good">{running}</Value>
            <Label localize size={9} align="center">Running</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={attention.length ? 'warn' : 'muted'}>{attention.length}</Value>
            <Label localize size={9} align="center">Idle / check</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={16} ink={urgent ? 'bad' : 'muted'}>{urgent}</Value>
            <Label localize size={9} align="center">Urgent</Label>
          </Well>
        </View>
      </Panel>

      {/* Needs-you first: the whole point is that idle work is easy to miss. */}
      {attention.length > 0 && (
        <>
          <View style={s.sectionTitle}>
            <T3D localize variant="label" size={11} ink="warn">NEEDS YOU</T3D>
            <Caption size={11}>{attention.length}</Caption>
          </View>
          <Panel flush>
            {attention.map((r, i) => (
              <View key={r.id} style={i > 0 ? divider : undefined}>
                <CommandRowView row={r} />
              </View>
            ))}
          </Panel>
        </>
      )}

      <View style={s.sectionTitle}>
        <T3D localize variant="label" size={11} ink="soft">EVERY SYSTEM</T3D>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} tracked"} values={{v1: (rows.length)}} /></Caption>
      </View>
      <Panel flush>
        {rows.map((r, i) => (
          <View key={r.id} style={i > 0 ? divider : undefined}>
            <CommandRowView row={r} />
          </View>
        ))}
      </Panel>

      <Caption localize size={10} align="center" style={s.footnote}>
        Locked systems are hidden until you unlock them.
      </Caption>
    </ScrollView>
    {worldOpen && <WorldModal initialPlayerCode={worldQuery} onClose={() => setWorldOpen(false)}
      onContact={setContactCode} onOpenProfile={() => setProfileOpen(true)} />}
    {profileOpen && <ProfileModal visible onClose={() => setProfileOpen(false)}
      onOpenWorld={() => { setProfileOpen(false); setWorldQuery(''); setWorldOpen(true); }} />}
    {contactCode !== null && <CommsModal visible initialQuery={contactCode} initialContactCode={contactCode} onClose={() => setContactCode(null)}
      onOpenWorld={code => { setContactCode(null); setWorldQuery(code); setWorldOpen(true); }} />}
    {eventsOpen && <EventsModal visible onClose={() => setEventsOpen(false)} onNavigate={(tab, focus) => {
      if (tab === 'Dashboard') navigation.navigate('Dashboard',{view:'town'});
      else { requestFocus({ tab, focus }); navigation.navigate(tab); }
    }} />}
    </>
  );
}

function CommandRowView({ row }: { row: ReturnType<typeof selectCommandBoard>[number] }) {
  const mat = STATE_MATERIAL[row.state];
  return (
    <View style={s.rowWrap}>
      <View style={s.row}>
        <Icon3D name={row.glyph as GlyphName} size={26} material={mat} flat />
        <View style={s.rowBody}>
          <BodyBold localize size={13} numberOfLines={2}>{row.label}</BodyBold>
          <Caption localize size={10} numberOfLines={2}>{row.status}</Caption>
          <Caption localize size={9} ink="muted" numberOfLines={2}>{row.hint}</Caption>
        </View>
        <ValueSm localize size={10} ink={STATE_INK[row.state]}>{STATE_LABEL[row.state]}</ValueSm>
      </View>
      {row.fill != null && (
        <Bar3D value={row.fill} material={mat} height={9} style={s.bar} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  content: { padding: 12, paddingBottom: 28, gap: 10 },
  sectionTitle: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 4, marginTop: 2,
  },
  rowWrap: { paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  rowBody: { flex: 1, minWidth: 0, gap: 2 },
  bar: { marginHorizontal: 12 },
  totals: { flexDirection: 'row', gap: 8, marginTop: 12 },
  cell: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8 },
  flex1: { flex: 1 },
  footnote: { marginTop: 4 },
  chapterHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  directiveWell: { marginTop: 8 },
  directiveWellContent: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 },
  nextDirectiveWrap: { marginTop: 8, gap: 3 },
  directiveBar: { marginVertical: 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dividerDark:  { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: 'rgba(255,255,255,0.10)' },
  dividerLight: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: 'rgba(0,0,0,0.10)' },
});

export default CommandTab;
