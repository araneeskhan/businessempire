import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View, ScrollView, StyleSheet, Pressable } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Flag, UsersRound, Send, RefreshCw, ChevronDown, UserPlus } from 'lucide-react-native';
import { useAuthStore } from '../../store/authStore';
import { WORLD_UNIT_RULES, emptyWorldArmy, worldArmyCount, worldUnitCount, type WorldArmy, type WorldAccount, type WorldJob } from '../../data/world';
import { readWorldOperations, commandWorldOperations, type AllianceAction, type AllianceSnapshot, type WorldObjective } from '../../lib/worldOperations';
import { blockSocialPlayer } from '../../lib/comms';
import { worldRequestId } from '../../lib/world';
import { WorldQuantity } from './WorldWarRoom';
import { WorldFormationPresets } from './WorldFormationPresets';
import { OBJECTIVE_RULES, OBJECTIVE_TITLES, objectivePower, objectiveFormationIssue, objectiveUnitsFor } from '../../data/worldObjectives';
import { AllianceProjectPanel } from './AllianceProjectPanel';
import { AllianceDiscovery } from './AllianceDiscovery';
import { WorldChatPanel } from './WorldChatPanel';
import { FriendsPanel } from './FriendsPanel';
import { AllianceHelpPanel } from './AllianceHelpPanel';
import { useChatNudge } from '../../hooks/useChatNudge';
import { allianceChatTopic, chatPollMs } from '../../data/worldChat';
import { Tabs3D, Panel, Well, Bar3D, Input3D, Value, ValueSm, Caption, Label, Btn3D, IconBtn3D, useInk } from '../ui3d';
import { StatStrip } from '../ui/StatStrip';
import { Cell, Chip } from '../army/armyShared';
import { useToast, ConfirmDialog } from '../ui';
import { useScreenNow } from '../../context/ClockContext';
import { reserveIssue } from '../../data/worldTactics';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { t } from '../../i18n';


const NO_JOBS: WorldJob[] = [];

/**
 * Two destinations share one snapshot and one command path:
 *  · 'operations' — Joint operations: shared objectives and the World chat room.
 *  · 'alliance'   — the Alliance hub: members, help, projects & rallies, alliance chat.
 */
const TABS = {
  operations: [{ key: 'objectives', label: 'Objectives' }, { key: 'world', label: 'World chat' }],
  alliance: [{ key: 'alliance', label: 'Members' }, { key: 'help', label: 'Help' }, { key: 'projects', label: 'Projects & rallies' }, { key: 'chat', label: 'Chat' }],
} as const;

export function WorldOperations({ account, refreshWorld, onFindEstate, mode = 'operations', onOpenOperations, onContact, jobs = NO_JOBS }: {
  account: WorldAccount; refreshWorld: () => Promise<void>; onFindEstate?: (code: string) => void; jobs?: readonly WorldJob[];
  mode?: 'operations' | 'alliance'; onOpenOperations?: () => void;
  /** Opens a DM thread (or the player finder with ''). */
  onContact?: (code: string) => void;
}) {
  const [room, setRoom] = useState<'alliance' | 'world' | 'friends'>('alliance');
  const userId = useAuthStore(s => s.user?.id), focused = useIsFocused();
  const [data, setData] = useState<AllianceSnapshot | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<string>(TABS[mode][0].key), [name, setName] = useState(''), [code, setCode] = useState(''), [message, setMessage] = useState('');
  const [openMember, setOpenMember] = useState<string | null>(null), [openMessage, setOpenMessage] = useState<number | null>(null);
  const [selected, setSelected] = useState<WorldObjective | null>(null), [army, setArmy] = useState<WorldArmy>(emptyWorldArmy);
  const [confirmation, setConfirmation] = useState<{ action: AllianceAction; payload: Record<string, unknown>; title: string; description: string; success: string } | null>(null);
  const live = useRef(0), reading = useRef(false), readAgain = useRef(false), sending = useRef(false), offset = useRef(0), unavailable = useRef(false);
  const pending = useRef<{ signature: string; id: string; payload: Record<string, unknown> } | null>(null);
  const ink = useInk(), toast = useToast(), clock = useScreenNow(5000), now = clock + offset.current;
  const refresh = useCallback(async () => {
    if (!userId) return;
    if (reading.current) { readAgain.current = true; return; }
    const ticket = live.current; reading.current = true;
    try {
      do {
        readAgain.current = false;
        try { const snapshot = await readWorldOperations(); if (ticket === live.current) { offset.current = Date.parse(snapshot.server_now) - Date.now(); setData(snapshot); setError(''); unavailable.current = false; } }
        catch (e) { if (ticket === live.current) { const message = e instanceof Error ? e.message : 'Connection unavailable'; setError(message); unavailable.current = message.includes('not been installed'); } }
      } while (ticket === live.current && readAgain.current);
    }
    finally { if (ticket === live.current) reading.current = false; }
  }, [userId]);
  useEffect(() => {
    live.current++; reading.current = false; readAgain.current = false; sending.current = false; pending.current = null; setData(null); setBusy(false);
    setSelected(null); setConfirmation(null); setName(''); setCode(''); setMessage(''); setError('');
    if (!userId || !focused) return;
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active' && !unavailable.current) void refresh(); }, 15_000);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { live.current++; clearInterval(timer); sub.remove(); };
  }, [userId, focused, refresh]);
  // Alliance chat: a live Realtime nudge (supabase/world_chat_live.sql) re-reads at once;
  // the poll underneath slows to a safety net while the channel is live.
  const allianceId = data?.alliance?.id ?? null;
  const chatLive = useChatNudge(allianceId ? allianceChatTopic(allianceId) : null, !!userId && focused && tab === 'chat', () => { void refresh(); });
  useEffect(() => {
    if (!userId || !focused || tab !== 'chat') return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active' && !unavailable.current && !reading.current) void refresh();
    }, chatPollMs(chatLive));
    return () => clearInterval(timer);
  }, [userId, focused, tab, refresh, chatLive]);

  const command = async (action: AllianceAction, payload: Record<string, unknown>, title: string) => {
    if (sending.current || !userId) return false;
    const signature = JSON.stringify([action, payload]);
    if (!pending.current || pending.current.signature !== signature || Date.now() + offset.current - Date.parse(String(pending.current.payload.requested_at)) > 86_400_000)
      pending.current = { signature, id: worldRequestId(), payload: { ...payload, requested_at: new Date(Date.now() + offset.current).toISOString() } };
    const ticket = live.current; sending.current = true; setBusy(true);
    try {
      await commandWorldOperations(action, pending.current.payload, pending.current.id);
      if (ticket !== live.current) return false;
      pending.current = null; toast.show({ variant: 'success', title });
      await refresh();
      try { await refreshWorld(); }
      catch { if (ticket === live.current) toast.show({ variant: 'warning', title: 'Action completed', subtitle: 'The latest army data could not be refreshed. Refresh to try again.' }); }
      return true;
    } catch (e) { if (ticket === live.current) toast.show({ variant: 'warning', title: 'Action not confirmed', subtitle: e instanceof Error ? e.message : 'Retry shortly' }); return false; }
    finally { if (ticket === live.current) { sending.current = false; setBusy(false); } }
  };
  const blockPlayer = async (playerCode: string) => {
    if (sending.current || !userId) return;
    const ticket = live.current; sending.current = true; setBusy(true);
    try {
      await blockSocialPlayer(playerCode);
      if (ticket !== live.current) return;
      toast.show({ variant: 'success', title: 'Player blocked' });
      await refresh();
    } catch { if (ticket === live.current) toast.show({ variant: 'warning', title: 'Could not block player' }); }
    finally { if (ticket === live.current) { sending.current = false; setBusy(false); } }
  };
  const power = selected ? objectivePower(selected.kind, army, account) : 0;
  const supplyCost = data?.free_objectives ? 0 : Math.max(5, Math.ceil(worldArmyCount(army) * (1 - account.logistics_level * 0.05)));
  return <><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    {mode !== 'alliance' && <View style={s.row}><Value localize size={18} style={s.flex}>Joint operations</Value><IconBtn3D icon={<RefreshCw size={16} color="#FFFFFF" />} accessibilityLabel="Refresh joint operations" size={34} onPress={() => { unavailable.current = false; void refresh(); }} /></View>}
    <Tabs3D scrollable tabs={[...TABS[mode]]} active={tab} onChange={setTab} />
    {tab === 'projects' && <AllianceProjectPanel account={account} role={data?.alliance?.role} refreshWorld={refreshWorld} onObjectives={() => onOpenOperations?.()} />}
    {!!error && <Caption localize ink="warn">{unavailable.current ? 'Alliance service unavailable. Refresh to try again.' : error}</Caption>}
    {!data && !error && <Caption localize>Connecting to the operations desk...</Caption>}
    {tab === 'objectives' && data?.objectives.map(o => {
      const secs = Math.max(0, Math.ceil((Date.parse(o.ends_at) - now) / 1000));
      const met = o.support_power >= o.required_power;
      return <Panel key={o.id} title={OBJECTIVE_TITLES[o.kind]} titleIcon={<Flag size={16} color="#FFFFFF" />} headerTone={met ? 'green' : 'teal'}>
        <View style={s.stack}>
          <StatStrip>
            <Cell value={`${o.support_power}/${o.required_power}`} label={o.kind === 'recon' ? 'Operatives' : 'Power'} ink={met ? 'good' : 'warn'} />
            <Cell value={String(o.reward)} label="Credits pool" ink="money" />
            <Cell value={secs >= 60 ? `${Math.ceil(secs / 60)}m` : `${secs}s`} label="Ends in" />
          </StatStrip>
          <Bar3D value={o.required_power > 0 ? o.support_power / o.required_power : 0} material={met ? 'green' : 'teal'} height={12} />
          <Caption localize size={11}>{o.kind === 'escort' && (account.campaign_version ?? 0) >= 2
            ? 'Enforcers 5, Juggernauts 10, Sharpshooters 2, Raiders 4 and Wardens 7 support. Logistics adds 5% per level. Bring at least one Enforcer.'
            : OBJECTIVE_RULES[o.kind].description}</Caption>
          <Caption localize size={10}><GameLocalizedMessage message={"Casualties {{v1}}% if secured, {{v2}}% if not"} values={{v1: (OBJECTIVE_RULES[o.kind].victoryLoss), v2: (OBJECTIVE_RULES[o.kind].defeatLoss)}} /></Caption>
          {selected?.id === o.id && !o.enlisted ? <Well contentStyle={s.wellPad}>
            {objectiveUnitsFor(o.kind,(account.campaign_version ?? 0) >= 2).map(unit => <View key={unit} style={s.row}><Caption localize style={s.flex}>{WORLD_UNIT_RULES[unit].name}</Caption><WorldQuantity label={WORLD_UNIT_RULES[unit].name} value={worldUnitCount(army,unit)} max={Math.min(250 - worldArmyCount(army) + worldUnitCount(army,unit), worldUnitCount(account.troops,unit))} onChange={n => setArmy(a => ({ ...a, [unit]: n }))} /></View>)}
            {o.kind !== 'recon' && o.kind !== 'sabotage' && <WorldFormationPresets owner={account.player_code} army={army}
              available={Object.assign(emptyWorldArmy(), Object.fromEntries(objectiveUnitsFor(o.kind,(account.campaign_version ?? 0) >= 2)
                .map(unit => [unit, worldUnitCount(account.troops,unit)])))} onLoad={setArmy} />}
            <StatStrip>
              <Cell value={String(power)} label="Contribution" ink="good" />
              <Cell value={String(worldArmyCount(army))} label="Troops" />
              {supplyCost > 0 && <Cell value={String(supplyCost)} label="Supplies" ink={account.supplies < supplyCost ? 'bad' : 'primary'} />}
            </StatStrip>
            {!!objectiveFormationIssue(o.kind, army) && <Caption localize ink="warn">{objectiveFormationIssue(o.kind, army)}</Caption>}
            {!!reserveIssue(account, army) && <Caption localize ink="warn">{reserveIssue(account, army)}</Caption>}
            <View style={s.row}>
              <Btn3D label="Cancel" material="steel" size="sm" onPress={() => setSelected(null)} />
              <View style={s.flex}><Btn3D label="Commit troops" material="gold" size="sm" fullWidth disabled={busy || !!reserveIssue(account, army) || !!objectiveFormationIssue(o.kind, army) || account.supplies < supplyCost} onPress={() => { void command('objective', { id: o.id, army }, 'Formation committed').then(ok => { if (ok) setSelected(null); }); }} /></View>
            </View>
          </Well>
          : <Btn3D label={o.enlisted ? 'Formation committed' : 'Send troops'} material={o.enlisted ? 'slate' : 'teal'} size="sm" fullWidth muted={o.enlisted} disabled={busy || o.enlisted || Date.parse(o.ends_at) < now + 60_000} onPress={() => { setSelected(o); setArmy(emptyWorldArmy()); }} />}
        </View>
      </Panel>;
    })}
    {tab === 'alliance' && data && <View style={s.stack}>
      {data.alliance && <Panel title={data.alliance.name} titleIcon={<UsersRound size={16} color="#FFFFFF" />} headerTone="teal">
        <View style={s.stack}>
          <StatStrip>
            <Cell value={`${data.members.length}/12`} label="Members" />
            <Cell value={t(data.alliance.role)} label="Your role" ink="good" />
            <Cell value={String(Math.max(0, 12 - data.members.length))} label="Open seats" />
          </StatStrip>
          {data.version >= 2 && <Caption localize size={11}>Members pool troops on shared objectives and can't raid or spy on each other.</Caption>}
        </View>
      </Panel>}
      <AllianceDiscovery member={!!data.alliance} allianceId={data.alliance?.id} role={data.alliance?.role} offset={offset.current} onChanged={refresh} />
      {data.alliance ? <>
        <Panel flush title="Members" titleRight={<Label size={10}>{`${data.members.length}/12`}</Label>}>
          {data.members.map((member, index) => {
            const open = openMember === member.code, me = member.code === account.player_code;
            return <View key={member.code}>
              <Pressable accessibilityRole="button" accessibilityLabel={member.name} onPress={() => setOpenMember(open ? null : member.code)}>
                <Panel.Row first={index === 0} style={s.memberRow}>
                  <View style={[s.avatar, { backgroundColor: member.role === 'leader' ? '#C8932B' : member.role === 'officer' ? '#3C7F8C' : '#5E6B78' }]}>
                    <ValueSm size={14} ink="primary" style={s.avatarText}>{(member.name || '?').slice(0, 1).toUpperCase()}</ValueSm>
                  </View>
                  <View style={s.flex}>
                    <ValueSm size={14} numberOfLines={1}>{me ? `${member.name} (${t('you')})` : member.name}</ValueSm>
                    <Caption size={10} numberOfLines={1}>{member.code}</Caption>
                  </View>
                  <Chip label={member.role.toUpperCase()} material={member.role === 'leader' ? 'gold' : member.role === 'officer' ? 'teal' : 'slate'} compact />
                  {!me && <ChevronDown size={16} color={ink.muted} style={open ? s.flip : undefined} />}
                </Panel.Row>
              </Pressable>
              {open && !me && <View style={s.memberActions}>
                {data.version >= 2 && (account.supply_convoy_version && onFindEstate ?
                  <Btn3D label="Find on map" size="sm" material="teal" disabled={busy} onPress={() => onFindEstate(member.code)} />
                  : <Btn3D label="Send 25 supplies" size="sm" material="teal" disabled={busy || account.supplies < 25}
                    onPress={() => setConfirmation({ action: 'supply', payload: { code: member.code, count: 25 },
                      title: `Support ${member.name}?`, description: 'Transfer 25 of your military supplies. The transfer is final and requires free storage at the recipient.', success: 'Supplies delivered' })} />)}
                {data.alliance?.role === 'leader' && <>
                  <Btn3D label={member.role === 'officer' ? 'Demote' : 'Make officer'} size="sm" material="steel" disabled={busy} onPress={() => { void command('role', { code: member.code, role: member.role === 'officer' ? 'member' : 'officer' }, 'Role updated'); }} />
                  <Btn3D label="Make leader" size="sm" material="gold" disabled={busy} onPress={() => setConfirmation({ action: 'role', payload: { code: member.code, role: 'leader' }, title: `Transfer command to ${member.name}?`, description: 'You will become a regular member and lose leadership permissions.', success: 'Leadership transferred' })} />
                </>}
                {data.alliance?.role !== 'member' && member.role === 'member' && <Btn3D label="Remove" size="sm" material="red" disabled={busy} onPress={() => setConfirmation({ action: 'kick', payload: { code: member.code }, title: `Remove ${member.name}?`, description: 'Their committed reinforcements must return first. They will need a new invitation to rejoin.', success: 'Member removed' })} />}
              </View>}
            </View>;
          })}
        </Panel>
        {data.alliance.role !== 'member' && <Panel title="Invite a friend" titleIcon={<UserPlus size={16} color="#FFFFFF" />}>
          <View style={s.composer}>
            <Input3D style={[s.input, s.flex]} value={code} onChangeText={setCode} placeholder={t('Friend player ID')} maxLength={32} autoCapitalize="characters" accessibilityLabel={t('Friend player ID')} />
            <Btn3D label="Invite" material="teal" size="sm" disabled={busy || !code.trim()} onPress={() => { void command('invite', { code }, 'Invitation sent').then(ok => { if (ok) setCode(''); }); }} />
          </View>
        </Panel>}
        <Btn3D label="Leave alliance" material="steel" size="sm" disabled={busy} onPress={() => setConfirmation({ action: 'leave', payload: {}, title: 'Leave this alliance?', description: 'Committed reinforcements must return first. Transfer leadership if other members remain. Landmark contributions are not refunded; the landmark is removed if the alliance dissolves.', success: 'Alliance left' })} />
      </> : <>
        {data.invites.length > 0 && <Panel flush title="Invitations" headerTone="gold">
          {data.invites.map((invite, index) => <Panel.Row key={invite.id} first={index === 0} style={s.memberRow}>
            <ValueSm size={14} style={s.flex} numberOfLines={1}>{invite.name}</ValueSm>
            <Btn3D label="Join" material="green" size="sm" disabled={busy} onPress={() => { void command('join', { id: invite.id }, 'Alliance joined'); }} />
          </Panel.Row>)}
        </Panel>}
        <Panel title="Found an alliance" titleIcon={<Flag size={16} color="#FFFFFF" />}>
          <View style={s.stack}>
            <Input3D style={s.input} value={name} onChangeText={setName} placeholder={t('Alliance name')} maxLength={32} accessibilityLabel={t('Alliance name')} />
            <Btn3D label="Create alliance" sublabel={t('{{v1}} credits', { v1: 500 })} size="md" fullWidth material={name.trim().length >= 3 && account.credits >= 500 ? 'teal' : 'dim'} disabled={busy || name.trim().length < 3 || account.credits < 500} onPress={() => { void command('create', { name }, 'Alliance charter signed'); }} />
          </View>
        </Panel>
      </>}
    </View>}
    {tab === 'help' && data && <AllianceHelpPanel jobs={jobs} inAlliance={!!data.alliance} offset={offset.current} refreshWorld={refreshWorld} />}
    {tab === 'world' && <WorldChatPanel />}
    {tab === 'chat' && <Tabs3D tabs={[{ key: 'alliance', label: 'Alliance' }, { key: 'world', label: 'World' }, { key: 'friends', label: 'Friends' }]}
      active={room} onChange={key => setRoom(key as typeof room)} material="teal" />}
    {tab === 'chat' && room === 'world' && <WorldChatPanel />}
    {tab === 'chat' && room === 'friends' && <FriendsPanel onMessage={onContact} />}
    {tab === 'chat' && room === 'alliance' && data && <View style={s.stack}>
      {!data.alliance ? <Panel title="Alliance chat" titleIcon={<UsersRound size={16} color="#FFFFFF" />}>
        <View style={s.stack}>
          <Caption localize>Join an alliance to talk with its members.</Caption>
          <Btn3D label="Find an alliance" size="sm" material="teal" fullWidth onPress={() => setTab('alliance')} />
        </View>
      </Panel> : <>
        {chatLive && <Caption localize size={10} ink="good">Live: new messages appear as they are sent.</Caption>}
        {!data.messages.length && <Well contentStyle={s.wellPad}><Caption localize align="center">No messages yet. Say hello to your alliance.</Caption></Well>}
        {data.messages.map(m => {
          const mine = m.sender_code === account.player_code;
          return <View key={m.id} style={[s.bubbleWrap, mine && s.bubbleMine]}>
            <Pressable disabled={mine || !m.sender_code} onLongPress={() => setOpenMessage(openMessage === m.id ? null : m.id)} onPress={() => setOpenMessage(openMessage === m.id ? null : m.id)}>
              <Well style={s.bubble} contentStyle={s.bubblePad}>
                <View style={s.row}>
                  <Label size={10} ink={mine ? 'good' : 'primary'} style={s.flex} numberOfLines={1}>{mine ? t('You') : (m.sender ?? t('Former member'))}</Label>
                  <Caption size={9}>{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Caption>
                </View>
                <Caption size={13} ink="primary">{m.body}</Caption>
              </Well>
            </Pressable>
            {openMessage === m.id && !mine && m.sender_code && <View style={s.row}>
              <Btn3D label="Report" size="sm" material="steel" disabled={busy} onPress={() => { void command('report', { message_id: m.id, reason: 'abuse' }, 'Report submitted'); }} />
              <Btn3D label="Block" size="sm" material="steel" disabled={busy} onPress={() => { void blockPlayer(m.sender_code!); }} />
            </View>}
          </View>;
        })}
        <View style={s.composer}>
          <Input3D style={[s.input, s.flex]} value={message} onChangeText={setMessage} placeholder={t('Message your alliance')} maxLength={500} multiline accessibilityLabel={t('Alliance message')} />
          <IconBtn3D icon={<Send size={16} color="#FFFFFF" />} accessibilityLabel={t('Send')} material="teal" size={44} disabled={busy || !message.trim()} onPress={() => {
            const sentMessage = message;
            void command('message', { body: sentMessage }, 'Message sent').then(ok => { if (ok) setMessage(current => current === sentMessage ? '' : current); });
          }} />
        </View>
      </>}
    </View>}
  </ScrollView>
    <ConfirmDialog visible={!!confirmation} title={confirmation?.title ?? ''} description={confirmation?.description ?? ''} confirmLabel="Confirm" onCancel={() => setConfirmation(null)} onConfirm={() => {
      const decision = confirmation; setConfirmation(null);
      if (decision) void command(decision.action, decision.payload, decision.success);
    }} />
  </>;
}
const s = StyleSheet.create({
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: 10 },
  wellPad: { padding: 12, gap: 10 },
  input: { minHeight: 44 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  memberActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 12 },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'rgba(255,255,255,0.55)' },
  avatarText: { color: '#FFFFFF' },
  flip: { transform: [{ rotate: '180deg' }] },
  bubbleWrap: { alignSelf: 'flex-start', maxWidth: '86%', gap: 6 },
  bubbleMine: { alignSelf: 'flex-end' },
  bubble: { minWidth: 120 },
  bubblePad: { paddingHorizontal: 12, paddingVertical: 8, gap: 3 },
});
