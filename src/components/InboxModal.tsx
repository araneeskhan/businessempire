/**
 * Mail (Dragons-of-Atlantis mailbox): Messages · Reports · System behind three
 * top tabs, each with its own filters, a row per letter (envelope, sender,
 * date, subject, preview) and a footer with counts, Mark all read and Compose.
 *
 * It stores nothing of its own — every row comes from a source that already
 * exists (player threads, World battle reports, Vale's letters), and tapping a
 * row opens the screen that owns it.
 */
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mail, MailOpen, MessageSquareText, PenSquare, X } from 'lucide-react-native';
import { GameModal } from './GameModal';
import { ToastPortal } from './ui/Toast';
import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { listSocialThreads, markSocialRead, type SocialThread } from '../lib/comms';
import { Btn3D, Caption, IconBtn3D, Label, SurfaceProvider, T3D, Tabs3D, ValueSm, Well } from './ui3d';
import { t } from '../i18n';
import { readWorldReports, useWorldInbox } from '../store/worldStore';
import { armyReportGroup, latestArmyReportTime, reportIsUnread } from '../data/armyReports';
import type { WorldReport } from '../data/world';

type Tab = 'messages' | 'reports' | 'system';
type ReportFilter = 'all' | 'attack' | 'defense' | 'scout';
type MessageFilter = 'all' | 'unread';

const NO_REPORTS: WorldReport[] = [];
/** The one army's battle reports (World raids, defenses, scouting), newest first. */
function useBattleReports(): { list: readonly WorldReport[]; readThrough: string } {
  const userId = useAuthStore(s => s.user?.id);
  const list = useWorldInbox(s => (userId && s.userId === userId ? s.snapshot?.reports : null) ?? NO_REPORTS);
  const readThrough = useWorldInbox(s => s.readThrough);
  return { list, readThrough };
}

/** Unread mail (battle reports + Vale) — primitives only, safe to select. */
export function useInboxUnread() {
  const userId = useAuthStore(s => s.user?.id);
  const reports = useWorldInbox(s => (userId && s.userId === userId ? s.snapshot?.reports ?? [] : [])
    .reduce((n, r) => n + (armyReportGroup(r) === 'battle' && reportIsUnread(r, s.readThrough, s.activityReadThrough) ? 1 : 0), 0));
  const system = useGameStore(s => (s.nemesisInbox ?? []).reduce((n, m) => n + (m.read ? 0 : 1), 0));
  return { reports, system, total: reports + system };
}

function stamp(at: number) {
  if (!Number.isFinite(at)) return '';
  const d = new Date(at), today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const reportKind = (r: WorldReport): Exclude<ReportFilter, 'all'> =>
  r.kind === 'spy' ? 'scout' : r.perspective === 'defender' ? 'defense' : 'attack';
const SENDER: Record<Exclude<ReportFilter, 'all'>, string> = { attack: 'War Room', defense: 'City Guard', scout: 'Spymaster' };

interface Letter { key: string; unread: boolean; sender: string; at: number; subject: string; preview: string; tone: 'good' | 'bad' | 'soft' | 'warn'; onPress?: () => void }

export function InboxModal({ onClose, onOpenReports, onOpenThread, onOpenComms, onOpenChat }: {
  onClose: () => void; onOpenReports: () => void; onOpenThread: (code: string) => void; onOpenComms: () => void;
  /** Opens the chat window (Global · Alliance · Private). */
  onOpenChat?: () => void;
  /** Kept for older callers; the alliance room lives in the chat window now. */
  onOpenAlliance?: () => void;
}) {
  const unread = useInboxUnread();
  const [tab, setTab] = useState<Tab>(unread.reports ? 'reports' : unread.system ? 'system' : 'messages');
  // Counts can arrive after the mailbox opens (the World snapshot loads late):
  // follow them once, until the player picks a tab themselves.
  const touched = useRef(false);
  useEffect(() => {
    if (touched.current) return;
    const next: Tab = unread.reports ? 'reports' : unread.system ? 'system' : 'messages';
    setTab(prev => (prev === next ? prev : next));
  }, [unread.reports, unread.system]);
  const pickTab = useCallback((next: Tab) => { touched.current = true; setTab(next); }, []);
  const [reportFilter, setReportFilter] = useState<ReportFilter>('all');
  const [messageFilter, setMessageFilter] = useState<MessageFilter>('all');
  const { list: reports, readThrough } = useBattleReports();
  const inbox = useGameStore(s => s.nemesisInbox);
  const markNemesisInboxRead = useGameStore(s => s.markNemesisInboxRead);
  const userId = useAuthStore(s => s.user?.id);
  const [threads, setThreads] = useState<SocialThread[] | null>(null);
  const [threadError, setThreadError] = useState(false);

  const loadThreads = useCallback(async () => {
    try { setThreads(await listSocialThreads()); setThreadError(false); }
    catch { setThreadError(true); }
  }, []);
  useEffect(() => { if (userId) void loadThreads(); }, [userId, loadThreads]);
  // Reading the System tab is what marks Vale's mail read.
  useEffect(() => { if (tab === 'system' && unread.system) markNemesisInboxRead(); }, [tab, unread.system, markNemesisInboxRead]);

  const liveThreads = useMemo(() => (threads ?? []).filter(th => !th.blocked), [threads]);
  const messagesUnread = liveThreads.reduce((n, th) => n + th.unread_count, 0);
  const battle = useMemo(() => reports.filter(r => armyReportGroup(r) === 'battle')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 60), [reports]);

  const letters: Letter[] = useMemo(() => {
    if (tab === 'messages') return liveThreads.filter(th => messageFilter === 'all' || th.unread_count > 0).map(th => ({
      key: th.thread_id, unread: th.unread_count > 0, sender: th.username, at: Date.parse(th.last_at),
      subject: th.last_kind === 'challenge' ? t('Friendly challenge') : t('Private message'),
      preview: th.last_kind === 'challenge' ? t('Sent a challenge') : th.last_body, tone: 'soft',
      onPress: () => { onClose(); onOpenThread(th.player_code); },
    }));
    if (tab === 'reports') return battle.filter(r => reportFilter === 'all' || reportKind(r) === reportFilter).map(r => {
      const won = r.outcome === 'victory' || r.outcome === 'success' || r.outcome === 'won';
      return { key: r.id, unread: reportIsUnread(r, readThrough), sender: t(SENDER[reportKind(r)]), at: Date.parse(r.created_at),
        subject: r.title, preview: r.detail, tone: r.kind === 'spy' ? 'soft' : won ? 'good' : 'bad',
        onPress: () => { onClose(); onOpenReports(); } } satisfies Letter;
    });
    return [...inbox].sort((a, b) => b.at - a.at).map(m => ({
      key: m.id, unread: !m.read, sender: 'Cassian Vale', at: m.at, subject: t('A message from your rival'), preview: m.body, tone: 'warn' as const,
    }));
  }, [tab, liveThreads, messageFilter, battle, reportFilter, readThrough, inbox, onClose, onOpenThread, onOpenReports]);

  const unreadHere = letters.filter(l => l.unread).length;
  const markAll = async () => {
    if (tab === 'reports' && userId) {
      const latest = latestArmyReportTime(reports, 'battle');
      if (latest) readWorldReports(userId, latest, 'battle');
    } else if (tab === 'messages') {
      await Promise.all(liveThreads.filter(th => th.unread_count > 0).map(th => markSocialRead(th.thread_id).catch(() => {})));
      void loadThreads();
    } else markNemesisInboxRead();
  };

  return <GameModal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
    <SurfaceProvider material="steel">
      <SafeAreaView style={st.root} edges={['top', 'bottom', 'left', 'right']}>
        <View style={st.header}>
          <View style={st.headerSide}>
            {onOpenChat && <IconBtn3D size={38} shape="circle" material="steel" accessibilityLabel="Open chat"
              icon={<MessageSquareText size={17} color="#F6D899" />} onPress={onOpenChat} />}
          </View>
          <T3D localize variant="heading" size={20} color="#FFF2D6">Mail</T3D>
          <View style={[st.headerSide, st.headerEnd]}>
            <IconBtn3D size={38} shape="circle" material="red" accessibilityLabel="Close mail" icon={<X size={18} color="#FFFFFF" />} onPress={onClose} />
          </View>
        </View>
        <View style={st.tabs}>
          <Tabs3D active={tab} material="gold" onChange={key => pickTab(key as Tab)} tabs={[
            { key: 'messages', label: 'Messages', badge: messagesUnread || undefined },
            { key: 'reports', label: 'Reports', badge: unread.reports || undefined },
            { key: 'system', label: 'System', badge: unread.system || undefined },
          ]} />
        </View>
        {tab !== 'system' && <View style={st.filters}>
          {tab === 'reports'
            ? (['all', 'attack', 'defense', 'scout'] as const).map(key => <FilterChip key={key} active={reportFilter === key}
              label={key === 'all' ? 'All' : key === 'attack' ? 'Attacks' : key === 'defense' ? 'Defense' : 'Scouting'} onPress={() => setReportFilter(key)} />)
            : (['all', 'unread'] as const).map(key => <FilterChip key={key} active={messageFilter === key}
              label={key === 'all' ? 'All' : 'Unread'} onPress={() => setMessageFilter(key)} />)}
        </View>}

        {tab === 'messages' && !userId ? <Well style={st.notice} contentStyle={st.noticePad}>
          <Caption localize>Sign in to message players and friends.</Caption>
        </Well> : <FlatList data={letters} keyExtractor={l => l.key} style={st.list} contentContainerStyle={st.listPad}
          initialNumToRender={12} windowSize={7}
          renderItem={({ item }) => <LetterRow letter={item} />}
          ListHeaderComponent={tab === 'messages' && threadError ? <Caption localize ink="warn" style={st.inline}>Messages are unavailable right now.</Caption>
            : tab === 'messages' && threads === null ? <Caption localize style={st.inline}>Loading messages...</Caption> : null}
          ListEmptyComponent={tab === 'messages' && threads === null ? null : <Well contentStyle={st.noticePad}>
            <Caption localize align="center">{tab === 'reports' ? 'No reports yet. Raid, scout or send an expedition from the World map.'
              : tab === 'system' ? 'No system mail.' : messageFilter === 'unread' ? 'No unread messages.' : 'No conversations yet.'}</Caption>
          </Well>} />}

        <View style={st.footer}>
          <View style={st.counts}>
            <Caption size={10}>{t('{{v1}} letters', { v1: letters.length })}</Caption>
            <Caption size={10} ink={unreadHere ? 'warn' : 'muted'}>{t('{{v1}} unread', { v1: unreadHere })}</Caption>
          </View>
          <Btn3D label="Mark all read" size="sm" material={unreadHere ? 'blue' : 'dim'} disabled={!unreadHere} onPress={() => { void markAll(); }} />
          {tab === 'messages' && <Btn3D label="Compose" icon={<PenSquare size={14} color="#FFFFFF" />} size="sm" material="teal"
            onPress={() => { onClose(); onOpenComms(); }} />}
          {tab === 'reports' && <Btn3D label="All reports" size="sm" material="teal" onPress={() => { onClose(); onOpenReports(); }} />}
        </View>
      </SafeAreaView>
    </SurfaceProvider>
    <ToastPortal />
  </GameModal>;
}

const FilterChip = memo(function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
    style={[st.chip, active && st.chipActive]}>
    <Label localize size={11} color={active ? '#2A1E08' : '#E9E2CF'}>{label}</Label>
  </Pressable>;
});

const LetterRow = memo(function LetterRow({ letter }: { letter: Letter }) {
  const Icon = letter.unread ? Mail : MailOpen;
  return <Pressable disabled={!letter.onPress} onPress={letter.onPress} accessibilityRole={letter.onPress ? 'button' : undefined}
    style={({ pressed }) => [st.row, letter.unread && st.rowUnread, pressed && st.pressed]}>
    <View style={[st.envelope, letter.unread && st.envelopeUnread]}>
      <Icon size={20} color={letter.unread ? '#2A1E08' : '#BFC7C9'} />
    </View>
    <View style={st.text}>
      <View style={st.rowHead}>
        <ValueSm size={13} numberOfLines={1} style={st.flex} ink={letter.unread ? 'warn' : 'primary'}>{letter.sender}</ValueSm>
        <Caption size={9}>{stamp(letter.at)}</Caption>
      </View>
      <Caption size={12} ink="primary" numberOfLines={1} style={letter.unread ? st.bold : undefined}>{letter.subject}</Caption>
      <Caption size={11} ink={letter.tone} numberOfLines={2}>{letter.preview}</Caption>
    </View>
  </Pressable>;
});

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#142028' },
  flex: { flex: 1, minWidth: 0 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, gap: 8,
    backgroundColor: '#1E2E38', borderBottomWidth: 2, borderColor: '#B38A3F' },
  headerSide: { width: 44 },
  headerEnd: { alignItems: 'flex-end', marginStart: 'auto' },
  tabs: { paddingHorizontal: 10, paddingTop: 8 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 2 },
  chip: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(212,170,92,0.6)', backgroundColor: 'rgba(255,255,255,0.05)' },
  chipActive: { backgroundColor: '#E8C46F', borderColor: '#E8C46F' },
  list: { flex: 1 },
  listPad: { paddingHorizontal: 10, paddingVertical: 6, gap: 2, flexGrow: 1 },
  inline: { paddingHorizontal: 6, paddingVertical: 6 },
  notice: { margin: 12 },
  noticePad: { padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 10, paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.10)' },
  rowUnread: { backgroundColor: 'rgba(232,196,111,0.07)', borderRadius: 8 },
  pressed: { backgroundColor: 'rgba(255,255,255,0.07)' },
  envelope: { width: 38, height: 38, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  envelopeUnread: { backgroundColor: '#E8C46F', borderColor: '#F6DE9E' },
  text: { flex: 1, minWidth: 0, gap: 1 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bold: { fontFamily: 'Nunito_800ExtraBold' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8,
    borderTopWidth: 1, borderColor: 'rgba(212,170,92,0.45)', backgroundColor: '#1A2830' },
  counts: { flex: 1, minWidth: 0 },
});
