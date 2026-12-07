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
import { fmt } from '../theme/tokens';

type Tab = 'reports' | 'messages' | 'system';

/** Unread local mail (reports + Vale) — primitives only, safe to select. */
export function useInboxUnread() {
  const reports = useGameStore(s => (s.battleReports ?? []).reduce((n, r) => n + (r.read ? 0 : 1), 0));
  const system = useGameStore(s => (s.nemesisInbox ?? []).reduce((n, m) => n + (m.read ? 0 : 1), 0));
  return { reports, system, total: reports + system };
}

function ago(at: number) {
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  return m < 1 ? t('just now') : m < 60 ? t('{{v1}}m ago', { v1: m }) : m < 1440 ? t('{{v1}}h ago', { v1: Math.floor(m / 60) }) : t('{{v1}}d ago', { v1: Math.floor(m / 1440) });
}

export function InboxModal({ onClose, onOpenReports, onOpenThread, onOpenComms }: {
  onClose: () => void; onOpenReports: () => void; onOpenThread: (code: string) => void; onOpenComms: () => void;
}) {
  const unread = useInboxUnread();
  const [tab, setTab] = useState<Tab>(unread.reports || !unread.system ? 'reports' : 'system');
  const reports = useGameStore(s => s.battleReports);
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
  const sorted = [...reports].sort((a, b) => b.t - a.t).slice(0, 40);

  return (
    <Modal3D visible onClose={onClose} title="Inbox" titleIcon={<Icon3D name="ledger" size={18} material="paper" flat />} maxWidth={460}
      headerContent={<Tabs3D tabs={[
        { key: 'reports', label: 'Reports', badge: unread.reports || undefined },
        { key: 'messages', label: 'Messages', badge: messagesUnread || undefined },
        { key: 'system', label: 'System', badge: unread.system || undefined },
      ]} active={tab} onChange={key => setTab(key as Tab)} />}>
      {tab === 'reports' && <Panel flush>
        {!sorted.length && <Panel.Row first><Caption localize>No reports yet. Attack or scout a target from the War Room.</Caption></Panel.Row>}
        {sorted.map((r, index) => {
          const material: MaterialName = r.kind === 'spy' ? 'purple' : r.victory ? 'green' : 'red';
          const glyph: GlyphName = r.kind === 'spy' ? 'spy' : r.kind === 'defense' ? 'shield' : 'army';
          const title = r.kind === 'spy' ? t('Scout report · {{v1}}', { v1: r.targetName })
            : r.kind === 'defense' ? t('Defense · {{v1}}', { v1: r.targetName }) : t('Attack · {{v1}}', { v1: r.targetName });
          return <Pressable key={r.id} accessibilityRole="button" onPress={() => { onClose(); onOpenReports(); }}>
            <Panel.Row first={index === 0} style={st.row}>
              <Slot3D size={36} material={material} icon={<Icon3D name={glyph} size={18} material={glyphOn(material)} />} />
              <View style={st.text}>
                <ValueSm size={13} numberOfLines={1}>{title}</ValueSm>
                <Caption size={10} numberOfLines={1} ink={r.kind === 'spy' ? 'soft' : r.victory ? 'good' : 'bad'}>
                  {r.kind === 'spy' ? (r.victory ? t('Intel gathered') : t('Team discovered'))
                    : r.victory ? (r.amount > 0 ? t('Victory · {{v1}}', { v1: fmt(r.amount) }) : t('Victory')) : (r.amount > 0 ? t('Defeat · lost {{v1}}', { v1: fmt(r.amount) }) : t('Defeat'))}
                </Caption>
              </View>
              <View style={st.side}>
                {!r.read && <View style={st.dot} />}
                <Caption size={9}>{ago(r.t)}</Caption>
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
