import React, { memo, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronLeft, ChevronRight, ClipboardList, Truck, UsersRound, BookOpen, CheckCircle2 } from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/gameStore';
import { dashboardSource, selectDashboardActivity, type DashboardDestination, type DashboardEntry } from '../../store/dashboardSelector';
import { useScreenNow } from '../../context/ClockContext';
import { rewardCountdown } from '../../data/rewardTiming';
import { Bar3D, Btn3D, Caption, Icon3D, IconBtn3D, Label, Panel, Tabs3D, ValueSm, useInk } from '../ui3d';
import { haptics } from '../../theme/haptics';
import { fmt } from '../../theme/tokens';
import { translateLabel, useLanguage } from '../../i18n';
import { LocalizedMessage } from '../../i18n/LocalizedText';

type DeskTab = 'decisions' | 'underway' | 'results';
export const DashboardActivity = memo(function DashboardActivity({ onOpen, pendingOnly = false }: { onOpen: (destination: DashboardDestination) => void; pendingOnly?: boolean }) {
  const source = useGameStore(useShallow(dashboardSource));
  const now = useScreenNow(5000);
  const activity = useMemo(() => selectDashboardActivity(source, now), [source, now]);
  const [selected, setSelected] = useState<DeskTab | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  const ink = useInk();
  const tab = selected ?? (activity.decisions.length ? 'decisions' : activity.underway.length ? 'underway' : 'results');
  const entries = activity[tab];
  const pages = Math.max(1, Math.ceil(entries.length / 6));
  const currentPage = Math.min(page, pages - 1);
  const visible = expanded ? entries.slice(currentPage * 6, (currentPage + 1) * 6) : entries.slice(0, 3);
  const hasProperties = Object.values(source.ownedProperties).some(p => p.count > 0);
  if (pendingOnly) return activity.decisions.length ? <View style={s.section}>
    <ValueSm localize size={16}>Decisions</ValueSm>
    <Panel padding={0}>{activity.decisions.map((entry, i) => <Panel.Row key={entry.id} first={i === 0}>
      <ActivityRow entry={entry} onOpen={onOpen} />
    </Panel.Row>)}</Panel>
  </View> : null;
  return <View style={s.section}>
    <View style={s.heading}>
      <View style={s.flex}><Label localize size={10}>OPERATIONS</Label><ValueSm localize size={18}>The daily desk</ValueSm></View>
      <Btn3D size="sm" material="steel" label="Record" icon={<ClipboardList size={15} color="#FFFFFF" />}
        onPress={() => onOpen({ kind: 'operations', section: 'record' })} />
    </View>
    <View style={s.metrics}>
      <Metric label="Decisions" value={String(activity.decisions.length)} tone={activity.decisions.length ? 'warn' : 'good'} />
      <Metric label="In progress" value={String(activity.underway.length)} />
      <Metric label="Leased occupancy" value={activity.occupancy === null ? 'No leases' : `${activity.occupancy}%`} />
    </View>
    <Tabs3D tabs={[{ key: 'decisions', label: 'Decisions', badge: activity.decisions.length },
      { key: 'underway', label: 'In progress' }, { key: 'results', label: 'Results' }]} active={tab}
      onChange={key => { setSelected(key as DeskTab); setExpanded(false); setPage(0); }} material="teal" />
    <Panel padding={0}>
      {visible.length ? visible.map((entry, i) => <Panel.Row key={entry.id} first={i === 0}>
        <ActivityRow entry={entry} onOpen={onOpen} />
      </Panel.Row>) : <View style={s.empty}>
        <CheckCircle2 size={26} color={ink.good} />
        <ValueSm localize size={14}>{tab === 'decisions' ? 'No open operations decisions' : tab === 'underway' ? 'Your next move starts here' : 'A new chapter awaits'}</ValueSm>
        <Caption localize align="center" size={12}>{tab === 'decisions' ? 'Tenant, freight and negotiation desks are clear.'
          : tab === 'underway' ? 'No venue, property or freight work is underway.' : 'Completed activities will appear in your record.'}</Caption>
        <Btn3D label={!hasProperties ? 'Find your first property' : tab === 'decisions' ? 'Visit the stadium' : 'Plan an activity'} size="sm" material="teal"
          onPress={() => onOpen(hasProperties ? { kind: 'venue', id: 'stadium' } : { kind: 'screen', tab: 'Empire', focus: 'properties' })} />
      </View>}
    </Panel>
    {entries.length > 3 && <Btn3D label={expanded ? 'Show less' : `Show more / ${entries.length} total`} material="steel" size="sm"
      onPress={() => { setExpanded(!expanded); setPage(0); }} />}
    {expanded && pages > 1 && <View style={s.pagination}>
      <IconBtn3D accessibilityLabel="Previous activity page" icon={<ChevronLeft size={18} color="#FFFFFF" />} size={36} material="steel"
        disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)} />
      <Caption size={11}>{currentPage + 1} / {pages}</Caption>
      <IconBtn3D accessibilityLabel="Next activity page" icon={<ChevronRight size={18} color="#FFFFFF" />} size={36} material="steel"
        disabled={currentPage === pages - 1} onPress={() => setPage(currentPage + 1)} />
    </View>}
    <View style={s.shortcuts}>
      <Btn3D label="Tenants" size="sm" material="blue" style={s.shortcut} icon={<UsersRound size={15} color="#FFFFFF" />}
        onPress={() => onOpen({ kind: 'operations', section: 'leases' })} />
      <Btn3D label="Freight" size="sm" material="teal" style={s.shortcut} icon={<Truck size={15} color="#FFFFFF" />}
        onPress={() => onOpen({ kind: 'operations', section: 'deliveries' })} />
      <Btn3D label="Stories" size="sm" material="gold" style={s.shortcut} icon={<BookOpen size={15} color="#FFFFFF" />}
        onPress={() => onOpen({ kind: 'operations', section: 'stories' })} />
    </View>
  </View>;
});

function Metric({ label, value, tone = 'primary' }: { label: string; value: string; tone?: 'primary' | 'good' | 'warn' }) {
  return <View style={s.metric}><ValueSm localize size={17} ink={tone} numberOfLines={1} adjustsFontSizeToFit>{value}</ValueSm><Caption localize size={10}>{label}</Caption></View>;
}

const ActivityRow = memo(function ActivityRow({ entry, onOpen }: { entry: DashboardEntry; onOpen: (destination: DashboardDestination) => void }) {
  useLanguage();
  const ink = useInk();
  // dashboardSelector builds these fields from game catalogs and simulation reports,
  // not player profiles, chat, district identities or multiplayer listings.
  const category = translateLabel(entry.category), title = translateLabel(entry.title), detail = translateLabel(entry.detail);
  return <Pressable onPress={() => { haptics.tap(); onOpen(entry.destination); }}
    accessibilityRole="button" accessibilityLabel={`${category}: ${title}. ${detail}`}
    style={({ pressed }) => [s.entry, pressed && s.pressed]}>
    <View style={s.heading}>
      <Icon3D name={entry.glyph} size={23} material={entry.tone} />
      <View style={s.flex}><Label localize size={9} ink={entry.tone === 'red' ? 'bad' : 'soft'}>{category}</Label>
        <ValueSm localize size={14}>{title}</ValueSm></View>
      <ChevronRight size={18} color={ink.soft} />
    </View>
    <Caption localize size={11} numberOfLines={2}>{detail}</Caption>
    {entry.amount !== undefined && entry.amount !== 0 && <Caption size={11} ink={entry.amount < 0 ? 'warn' : 'good'}>
      {translateLabel(entry.amountLabel ?? '')} / {fmt(entry.amount)}
    </Caption>}
    {entry.dueAt !== undefined && <ActivityTime dueAt={entry.dueAt} startedAt={entry.startedAt} tone={entry.tone} />}
    {entry.at !== undefined && <ReportAge at={entry.at} />}
  </Pressable>;
});

function ActivityTime({ dueAt, startedAt, tone }: { dueAt: number; startedAt?: number; tone: DashboardEntry['tone'] }) {
  const now = useScreenNow();
  const remaining = dueAt - now;
  const timedWork = startedAt !== undefined;
  return <View style={s.timer}>
    {startedAt !== undefined && <Bar3D value={Math.max(0, Math.min(1, (now - startedAt) / Math.max(1, dueAt - startedAt)))} material={tone} height={7} />}
    <Caption localize size={10} ink={remaining > 0 && remaining <= 60_000 && !timedWork ? 'warn' : 'soft'}>
      {remaining <= 0 ? timedWork ? 'Finalizing...' : 'Decision window ended'
        : <LocalizedMessage message={timedWork ? '{{v1}} remaining' : '{{v1}} to respond'} values={{ v1: rewardCountdown(remaining) }} />}
    </Caption>
  </View>;
}
function ReportAge({ at }: { at: number }) {
  const now = useScreenNow(60_000);
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  return <Caption localize size={10}>{minutes < 1 ? 'Just completed' : minutes < 60 ? `${minutes}m ago`
    : minutes < 1440 ? `${Math.floor(minutes / 60)}h ago` : new Date(at).toLocaleDateString()}</Caption>;
}

const s = StyleSheet.create({
  section: { gap: 12, paddingVertical: 8 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0, gap: 3 }, metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, minWidth: 0, gap: 3 }, entry: { gap: 8, minHeight: 64 }, timer: { gap: 6 },
  empty: { padding: 20, alignItems: 'center', gap: 10 }, pressed: { opacity: 0.7 },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 18 },
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, shortcut: { flexGrow: 1, flexBasis: 96 },
});
