/**
 * One inbox (Dragons of Atlantis' mailbox): battle and scout reports, player
 * messages and system mail (Vale) behind three tabs. It stores nothing of its
 * own — every row comes from a source that already exists, and tapping a row
 * opens the screen that owns it.
 */
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { listSocialThreads, type SocialThread } from '../lib/comms';
import { Btn3D, Caption, Icon3D, Label, Modal3D, Panel, Slot3D, Tabs3D, ValueSm, glyphOn, type GlyphName, type MaterialName } from './ui3d';
import { t } from '../i18n';
import { useWorldInbox } from '../store/worldStore';
import { WorldChatPanel } from './world/WorldChatPanel';
import { armyReportGroup, reportIsUnread } from '../data/armyReports';
import type { WorldReport } from '../data/world';

type Tab = 'reports' | 'messages' | 'chat' | 'system';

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

function ago(at: number) {
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  return m < 1 ? t('just now') : m < 60 ? t('{{v1}}m ago', { v1: m }) : m < 1440 ? t('{{v1}}h ago', { v1: Math.floor(m / 60) }) : t('{{v1}}d ago', { v1: Math.floor(m / 1440) });
}

export function InboxModal({ onClose, onOpenReports, onOpenThread, onOpenComms, onOpenAlliance }: {
  onClose: () => void; onOpenReports: () => void; onOpenThread: (code: string) => void; onOpenComms: () => void;
  /** Opens the Alliance tab on its chat. */
  onOpenAlliance?: () => void;
}) {
  const unread = useInboxUnread();
  const [tab, setTab] = useState<Tab>(unread.reports || !unread.system ? 'reports' : 'system');
  const { list: reports, readThrough } = useBattleReports();
  const inbox = useGameStore(s => s.nemesisInbox);
  const markNemesisInboxRead = useGameStore(s => s.markNemesisInboxRead);
  const userId = useAuthStore(s => s.user?.id);
  const openSignIn = useAuthStore(s => s.openGuestSignIn);
  const [threads, setThreads] = useState<SocialThread[] | null>(null);
  const [threadError, setThreadError] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let live = true;
    listSocialThreads().then(list => { if (live) { setThreads(list); setThreadError(false); } })
      .catch(() => { if (live) setThreadError(true); });
    return () => { live = false; };
  }, [userId]);
  // Reading the System tab is what marks Vale's mail read.
  useEffect(() => { if (tab === 'system' && unread.system) markNemesisInboxRead(); }, [tab, unread.system, markNemesisInboxRead]);

  const messagesUnread = (threads ?? []).reduce((n, th) => n + th.unread_count, 0);
  const sorted = reports.filter(r => armyReportGroup(r) === 'battle')
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 40);

  return (
    <Modal3D visible onClose={onClose} title="Inbox" titleIcon={<Icon3D name="ledger" size={18} material="paper" flat />} maxWidth={460}
      headerContent={<Tabs3D scrollable tabs={[
        { key: 'reports', label: 'Reports', badge: unread.reports || undefined },
        { key: 'messages', label: 'Messages', badge: messagesUnread || undefined },
        { key: 'chat', label: 'Chat' },
        { key: 'system', label: 'System', badge: unread.system || undefined },
      ]} active={tab} onChange={key => setTab(key as Tab)} />}>
      {tab === 'reports' && <Panel flush>
        {!sorted.length && <Panel.Row first><Caption localize>No reports yet. Raid, scout or send an expedition from the World map.</Caption></Panel.Row>}
        {sorted.map((r, index) => {
          const won = r.outcome === 'victory' || r.outcome === 'success' || r.outcome === 'won';
          const material: MaterialName = r.kind === 'spy' ? 'purple' : won ? 'green' : 'red';
          const glyph: GlyphName = r.kind === 'spy' ? 'spy' : r.perspective === 'defender' ? 'shield' : 'army';
          const unread = reportIsUnread(r, readThrough);
          return <Pressable key={r.id} accessibilityRole="button" onPress={() => { onClose(); onOpenReports(); }}>
            <Panel.Row first={index === 0} style={st.row}>
              <Slot3D size={36} material={material} icon={<Icon3D name={glyph} size={18} material={glyphOn(material)} />} />
              <View style={st.text}>
                <ValueSm size={13} numberOfLines={1}>{r.title}</ValueSm>
                <Caption size={10} numberOfLines={1} ink={r.kind === 'spy' ? 'soft' : won ? 'good' : 'bad'}>{r.detail}</Caption>
              </View>
              <View style={st.side}>
                {unread && <View style={st.dot} />}
                <Caption size={9}>{ago(Date.parse(r.created_at))}</Caption>
              </View>
            </Panel.Row>
          </Pressable>;
        })}
      </Panel>}

      {tab === 'messages' && (!userId ? <Panel padding={14}>
        <View style={st.stack}>
          <Caption localize>Sign in to message players and friends.</Caption>
          <Btn3D label="Sign in" material="blue" fullWidth onPress={() => { onClose(); openSignIn(); }} />
        </View>
      </Panel> : <Panel flush titleRight={undefined}>
        {threads === null && !threadError && <Panel.Row first><Caption localize>Loading messages...</Caption></Panel.Row>}
        {threadError && <Panel.Row first><Caption localize ink="warn">Messages are unavailable right now.</Caption></Panel.Row>}
        {threads?.length === 0 && <Panel.Row first><Caption localize>No conversations yet.</Caption></Panel.Row>}
        {threads?.map((th, index) => <Pressable key={th.thread_id} accessibilityRole="button" onPress={() => { onClose(); onOpenThread(th.player_code); }}>
          <Panel.Row first={index === 0} style={st.row}>
            <View style={st.avatar}><ValueSm size={14} style={st.avatarText}>{(th.username || '?').slice(0, 1).toUpperCase()}</ValueSm></View>
            <View style={st.text}>
              <ValueSm size={13} numberOfLines={1}>{th.username}</ValueSm>
              <Caption size={10} numberOfLines={1}>{th.last_kind === 'challenge' ? t('Sent a challenge') : th.last_body}</Caption>
            </View>
            <View style={st.side}>
              {th.unread_count > 0 && <Label size={10} ink="good">{String(th.unread_count)}</Label>}
              <Caption size={9}>{ago(Date.parse(th.last_at))}</Caption>
            </View>
          </Panel.Row>
        </Pressable>)}
        <Panel.Row><Btn3D label="Players & friends" material="teal" size="sm" fullWidth onPress={() => { onClose(); onOpenComms(); }} /></Panel.Row>
      </Panel>)}

      {tab === 'chat' && <View style={st.stack}>
        <WorldChatPanel />
        {onOpenAlliance && <Btn3D label="Alliance chat" material="blue" size="sm" fullWidth onPress={() => { onClose(); onOpenAlliance(); }} />}
      </View>}

      {tab === 'system' && <Panel flush>
        {!inbox.length && <Panel.Row first><Caption localize>No system mail.</Caption></Panel.Row>}
        {[...inbox].sort((a, b) => b.at - a.at).map((m, index) => <Panel.Row key={m.id} first={index === 0} style={st.row}>
          <Slot3D size={36} material="red" icon={<Icon3D name="mask" size={18} material={glyphOn('red')} />} />
          <View style={st.text}>
            <Label size={9}>{t('Cassian Vale · {{v1}}', { v1: ago(m.at) })}</Label>
            <Caption size={12} ink="primary">{m.body}</Caption>
          </View>
        </Panel.Row>)}
      </Panel>}
    </Modal3D>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  side: { alignItems: 'flex-end', gap: 4 },
  stack: { gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#E5533D' },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#3C7F8C', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF' },
});
