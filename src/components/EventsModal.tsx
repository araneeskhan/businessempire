import React, { memo, useEffect, useMemo, useState } from 'react';
import { View, ScrollView, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { CalendarDays, CheckCircle2, ChevronRight, Clock3 } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { StoryDesk, OperationsRecord } from './EmpireOperations';
import { PROPERTY_CATALOG } from '../data/properties';
import { CEO_EVENT_MIN_INTERVAL_SEC, type CeoEventDef, type CeoOutcome } from '../data/ceoEvents';
import { EVENT_KINDS, EVENT_TYPES, eventKind, describeEventOutcome, eventChoiceBlocker,
  eligibleEmpireEvent, type EventChoice, type EventReport } from '../data/empireEvents';
import type { NotifTab, NotifFocus } from '../data/notifications';
import { useScreenNow } from '../context/ClockContext';
import { fmtTime } from '../theme/tokens';
import { useToast } from './ui';
import { Modal3D, Well, Btn3D, Tabs3D, Bar3D, Icon3D, Slot3D, Caption, Label, Value, ValueSm, glyphOn, useInk } from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { translateLabel, useLanguage } from '../i18n';


interface Props { visible: boolean; onClose: () => void; onNavigate?: (tab: NotifTab, focus?: NotifFocus) => void; }

export function EventsModal({ visible, onClose, onNavigate }: Props) {
  const { height } = useWindowDimensions();
  const [tab, setTab] = useState('briefing');
  const [filter, setFilter] = useState('all');
  const event = useGameStore(s => s.activeCeoEvent);
  const reports = useGameStore(s => s.eventReports);
  const career = useGameStore(s => s.eventCareer);
  const [latest, setLatest] = useState<EventReport | null>(null);
  const filtered = useMemo(() => reports.filter(r => filter === 'all' || r.kind === filter), [reports, filter]);
  useEffect(() => { if (visible) useGameStore.getState().tryFireCeoEvent(); }, [visible]);
  const openSystem = () => {
    if (!event || !onNavigate) return;
    const destination = EVENT_TYPES[eventKind(event)];
    onClose(); onNavigate(destination.tab, destination.focus);
  };
  return <Modal3D visible={visible} onClose={onClose} title="Empire Events"
    titleIcon={<CalendarDays size={19} color="#FFFFFF" />} maxWidth={560} maxBodyHeight={Math.max(90, Math.min(460, height - 200))} scrollable
    footer={<Tabs3D tabs={[{ key: 'briefing', label: 'Briefing' }, { key: 'stories', label: 'Stories' }, { key: 'history', label: `History (${reports.length})` }]}
      active={tab} onChange={setTab} material="blue" />}>
    <View style={styles.summary}>
      <View style={styles.flex}><Label localize size={9}>DECISIONS MADE</Label><Value size={22}>{career.resolved}</Value></View>
      <View style={styles.flex}><Label localize size={9}>SPECIALTIES</Label><Value size={22} ink="money">{EVENT_KINDS.filter(k => career.byType[k] >= 5).length}/6</Value></View>
      <View style={styles.flex}><Label localize size={9}>ON YOUR DESK</Label><Value size={22} ink={event ? 'good' : 'muted'}>{event ? '01' : '00'}</Value></View>
    </View>
    {tab === 'briefing' ? <>
      {event ? <ActiveBriefing event={event} onResolved={setLatest} /> : <>
        {latest && <View style={styles.result}><Label localize size={9}>DECISION RECORDED</Label><ReportView report={latest} /></View>}
        <NextBriefing />
      </>}
      {event && onNavigate && <Btn3D label={`Open ${EVENT_TYPES[eventKind(event)].label}`} material="blue" size="sm"
        fullWidth trailing={<ChevronRight size={14} color="#FFFFFF" />} onPress={openSystem} />}
      <View style={styles.typeStrip}>
        {EVENT_KINDS.map(kind => <View key={kind} style={styles.typeItem}>
          <Icon3D name={EVENT_TYPES[kind].glyph} material={EVENT_TYPES[kind].material} size={17} flat />
          <Caption localize size={9}>{EVENT_TYPES[kind].label}</Caption>
        </View>)}
      </View>
    </> : tab === 'stories' ? <><StoryDesk /><OperationsRecord /></> : <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filters}>
        <Tabs3D tabs={[{ key: 'all', label: 'All' }, ...EVENT_KINDS.map(kind => ({ key: kind, label: EVENT_TYPES[kind].label }))]}
          active={filter} onChange={setFilter} material="teal" />
      </ScrollView>
      {filtered.length ? filtered.map(report => <ReportView key={report.id} report={report} />)
        : <Well contentStyle={styles.empty}><Icon3D name="contract" size={32} material="blue" flat />
          <Value localize size={15}>No decisions recorded</Value><Caption localize size={12}>Your next chapter is still unwritten.</Caption></Well>}
    </>}
  </Modal3D>;
}

function ActiveBriefing({ event, onResolved }: { event: CeoEventDef; onResolved: (report: EventReport) => void }) {
  useLanguage();
  const quotedIncome = useGameStore(s => s.ceoEventIncomeSnapshot);
  const meta = EVENT_TYPES[eventKind(event)];
  const image = PROPERTY_CATALOG.find(p => p.id === meta.property)?.image;
  if (quotedIncome <= 0) return <Caption localize size={12}>Preparing briefing...</Caption>;
  return <View style={styles.brief}>
    <View style={styles.briefHead}>
      <Slot3D size={56} material={meta.material}
        icon={image ? <Image source={image} style={styles.image} resizeMode="cover" /> : <Icon3D name={meta.glyph} size={28} material={glyphOn(meta.material)} />} />
      <View style={styles.flex}><Label size={9}><GameLocalizedMessage message="{{kind}} briefing" values={{ kind: translateLabel(meta.label) }} /></Label><Value localize size={18} numberOfLines={3}>{event.title}</Value></View>
    </View>
    <EventDeadline />
    <Caption localize size={13}>{event.situation}</Caption>
    <View style={styles.choices}>
      <ChoiceOption event={event} outcome={event.accept} choice={true} quotedIncome={quotedIncome} onResolved={onResolved} />
      {event.alternate && <ChoiceOption event={event} outcome={event.alternate} choice="alternate" quotedIncome={quotedIncome} onResolved={onResolved} />}
      <ChoiceOption event={event} outcome={event.decline} choice={false} quotedIncome={quotedIncome} onResolved={onResolved} />
    </View>
  </View>;
}

function EventDeadline() {
  const now = useScreenNow();
  const openedAt = useGameStore(s => s.ceoEventOpenedAt);
  const expiresAt = useGameStore(s => s.ceoEventExpiresAt);
  const left = Math.max(0, Math.min(expiresAt - openedAt, expiresAt - now));
  return <View style={styles.deadline}>
    <View style={styles.between}><Label localize size={9}>RESPONSE WINDOW</Label>
      <ValueSm localize size={12} ink={left <= 120_000 ? 'warn' : 'soft'}>{left ? fmtTime(left) : 'Offer closing'}</ValueSm></View>
    <Bar3D value={expiresAt > openedAt ? left / (expiresAt - openedAt) : 0} material={left <= 120_000 ? 'orange' : 'teal'} height={8} />
  </View>;
}

const ChoiceOption = memo(function ChoiceOption({ event, outcome, choice, quotedIncome, onResolved }: {
  event: CeoEventDef; outcome: CeoOutcome; choice: EventChoice; quotedIncome: number; onResolved: (report: EventReport) => void;
}) {
  const blocker = useGameStore(s => eligibleEmpireEvent(event, s) ? eventChoiceBlocker(s, outcome, quotedIncome) : 'Required assets no longer available');
  const toast = useToast();
  const effects = describeEventOutcome(outcome, quotedIncome);
  return <Well contentStyle={styles.choice}>
    <Value localize size={14}>{outcome.label}</Value>
    {effects.length ? effects.map((effect, index) => <Caption localize key={index} size={12} ink={effect.tone === 'good' ? 'good' : 'bad'}>{effect.text}</Caption>)
      : <Caption localize size={12}>No economic changes</Caption>}
    {!!outcome.flavour && <Caption localize size={11} ink="muted">{outcome.flavour}</Caption>}
    <Btn3D label={outcome.label} sublabel={blocker ?? 'Confirm decision'} material={choice === false ? 'blue' : 'green'}
      icon={<CheckCircle2 size={16} color="#FFFFFF" />} size="sm" fullWidth disabled={!!blocker}
      style={styles.confirm} onPress={() => {
        const ok = useGameStore.getState().respondToCeoEvent(choice, event.id);
        if (!ok) { toast.show({ variant: 'warning', title: 'Decision unavailable', subtitle: 'The offer expired or resources changed' }); return; }
        const report = useGameStore.getState().eventReports[0];
        if (report) onResolved(report);
        toast.show({ variant: 'success', title: 'Decision recorded', subtitle: outcome.label });
      }} />
  </Well>;
});

function NextBriefing() {
  const now = useScreenNow(5_000);
  const last = useGameStore(s => s.lastCeoEventTime);
  const left = Math.max(0, last + CEO_EVENT_MIN_INTERVAL_SEC * 1000 - now);
  const ink = useInk();
  return <Well contentStyle={styles.empty}>
    <Clock3 size={28} color={ink.soft} />
    <Value localize size={15}>Your desk is clear</Value>
    <Caption localize size={12}>{left > 0 ? <GameLocalizedMessage message={"Next opportunity window in {{v1}}"} values={{v1: (fmtTime(left))}} /> : 'Watching for the next empire opportunity'}</Caption>
  </Well>;
}

const ReportView = memo(function ReportView({ report }: { report: EventReport }) {
  const language = useLanguage();
  const meta = EVENT_TYPES[report.kind];
  return <View style={styles.report}>
    <View style={styles.briefHead}>
      <Icon3D name={meta.glyph} material={meta.material} size={22} flat />
      <View style={styles.flex}><ValueSm localize size={13}>{report.title}</ValueSm><Caption size={10}>
        {new Date(report.at).toLocaleString(language.code, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
      </Caption></View>
    </View>
    <ValueSm localize size={12} ink={report.outcome === 'passed' ? 'muted' : 'good'}>{report.choice}</ValueSm>
    {report.outcome === 'passed' ? <Caption localize size={11}>No resources spent and no automatic penalty.</Caption>
      : report.effects.map((effect, index) => <Caption localize key={index} size={11} ink={effect.tone === 'good' ? 'good' : 'bad'}>{effect.text}</Caption>)}
  </View>;
});

export const EventBrief = memo(function EventBrief({ onOpen }: { onOpen: () => void }) {
  useLanguage();
  const event = useGameStore(s => s.activeCeoEvent);
  if (!event) return null;
  const meta = EVENT_TYPES[eventKind(event)];
  return <Btn3D material="blue" fullWidth block onPress={onOpen} contentStyle={styles.briefHead}>
    <Icon3D name={meta.glyph} material="paper" size={24} flat />
    <View style={styles.flex}><Label size={9}><GameLocalizedMessage message="{{kind}} event" values={{ kind: translateLabel(meta.label) }} /></Label><ValueSm localize size={14}>{event.title}</ValueSm>
      <Caption localize size={11}>{event.alternate ? 'Three decisions on your desk' : 'Two decisions on your desk'}</Caption></View>
    <ChevronRight size={18} color="#FFFFFF" />
  </Btn3D>;
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 4 },
  summary: { flexDirection: 'row', gap: 12, paddingBottom: 14 },
  brief: { gap: 12, marginBottom: 14 },
  briefHead: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  image: { width: 54, height: 54, borderRadius: 6 },
  deadline: { gap: 6 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  choices: { gap: 10, marginTop: 2 },
  choice: { padding: 12, gap: 5 },
  confirm: { marginTop: 6 },
  empty: { padding: 20, alignItems: 'center', gap: 10 },
  typeStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 },
  typeItem: { flexDirection: 'row', gap: 4, alignItems: 'center' },
  filters: { marginBottom: 12 },
  report: { gap: 5, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(128,128,128,0.25)' },
  result: { marginBottom: 12 },
});
