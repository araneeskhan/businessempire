import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View, TextInput, ScrollView, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Flag, UsersRound, Send, RefreshCw } from 'lucide-react-native';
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
import { AllianceHelpPanel } from './AllianceHelpPanel';
import { useChatNudge } from '../../hooks/useChatNudge';
import { allianceChatTopic, chatPollMs } from '../../data/worldChat';
import { Tabs3D, Panel, Value, ValueSm, Caption, Label, Btn3D, IconBtn3D, useInk } from '../ui3d';
import { useToast, ConfirmDialog } from '../ui';
import { useScreenNow } from '../../context/ClockContext';
import { reserveIssue } from '../../data/worldTactics';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { t, useLanguage, localizedFont } from '../../i18n';


const NO_JOBS: WorldJob[] = [];

/**
 * Two destinations share one snapshot and one command path:
 *  · 'operations' — Joint operations: shared objectives and the World chat room.
 *  · 'alliance'   — the Alliance hub: members, help, projects & rallies, alliance chat.
 */
const TABS = {
  operations: [{ key: 'objectives', label: 'Objectives' }, { key: 'world', label: 'World chat' }],
  alliance: [{ key: 'alliance', label: 'Members' }, { key: 'help', label: 'Help' }, { key: 'projects', label: 'Projects & rallies' }, { key: 'chat', label: 'Alliance chat' }],
} as const;

export function WorldOperations({ account, refreshWorld, onFindEstate, mode = 'operations', onOpenOperations, jobs = NO_JOBS }: {
  account: WorldAccount; refreshWorld: () => Promise<void>; onFindEstate?: (code: string) => void; jobs?: readonly WorldJob[];
  mode?: 'operations' | 'alliance'; onOpenOperations?: () => void;
}) {
  const language = useLanguage();
  const userId = useAuthStore(s => s.user?.id), focused = useIsFocused();
  const [data, setData] = useState<AllianceSnapshot | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<string>(TABS[mode][0].key), [name, setName] = useState(''), [code, setCode] = useState(''), [message, setMessage] = useState('');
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
  const inputStyle = [s.input, localizedFont(language.code), { color: ink.primary, borderColor: ink.muted }];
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
  const supplyCost = Math.max(5, Math.ceil(worldArmyCount(army) * (1 - account.logistics_level * 0.05)));
  return <><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={s.row}><Value localize size={18} style={s.flex}>{mode === 'alliance' ? (data?.alliance?.name ?? 'Alliance') : 'Joint operations'}</Value><IconBtn3D icon={<RefreshCw size={16} color="#FFFFFF" />} accessibilityLabel="Refresh joint operations" size={34} onPress={() => { unavailable.current = false; void refresh(); }} /></View>
    <Tabs3D scrollable tabs={[...TABS[mode]]} active={tab} onChange={setTab} />
    {tab === 'projects' && <AllianceProjectPanel account={account} role={data?.alliance?.role} refreshWorld={refreshWorld} onObjectives={() => onOpenOperations?.()} />}
    {!!error && <Caption localize ink="warn">{unavailable.current ? 'Alliance service unavailable. Refresh to try again.' : error}</Caption>}
    {!data && !error && <Caption localize>Connecting to the operations desk...</Caption>}
    {tab === 'objectives' && data?.objectives.map(o => <Panel key={o.id} padding={12}>
      <View style={s.row}><Flag size={17} color={ink.good} /><ValueSm localize style={s.flex}>{OBJECTIVE_TITLES[o.kind]}</ValueSm></View>
      <Caption localize><GameLocalizedMessage message={"{{v1}} {{v2}} / Team reward pool {{v3}} military credits"} values={{v1: (o.kind === 'recon' ? 'Operative support' : 'Formation power'), v2: (o.required_power), v3: (o.reward)}} translateValues={["v1"]} /></Caption>
      <Caption localize><GameLocalizedMessage message={"{{v1}}s to resolution / {{v2}}"} values={{v1: (Math.max(0, Math.ceil((Date.parse(o.ends_at) - now) / 1000))), v2: (data.alliance ? 'Alliance reinforcements pool their power' : 'Independent operation')}} translateValues={["v2"]} /></Caption>
      <Caption localize ink={o.support_power >= o.required_power ? 'good' : 'warn'}><GameLocalizedMessage message={"Committed support {{v1}} / {{v2}}"} values={{v1: (o.support_power), v2: (o.required_power)}} /></Caption>
      <Caption localize>{o.kind === 'escort' && (account.campaign_version ?? 0) >= 2
        ? 'Enforcers 5, Juggernauts 10, Sharpshooters 2, Raiders 4 and Wardens 7 support. Logistics adds 5% per level. Bring at least one Enforcer.'
        : OBJECTIVE_RULES[o.kind].description}</Caption>
      <Caption localize><GameLocalizedMessage message={"{{v1}}% casualties if secured; {{v2}}% if unsuccessful / Return 30s after resolution"} values={{v1: (OBJECTIVE_RULES[o.kind].victoryLoss), v2: (OBJECTIVE_RULES[o.kind].defeatLoss)}} /></Caption>
      <Btn3D label={o.enlisted ? 'Formation committed' : 'Prepare formation'} material="teal" size="sm" disabled={busy || o.enlisted || Date.parse(o.ends_at) < now + 60_000} onPress={() => { setSelected(o); setArmy(emptyWorldArmy()); }} />
      {selected?.id === o.id && !o.enlisted && <View style={s.section}>
        {objectiveUnitsFor(o.kind,(account.campaign_version ?? 0) >= 2).map(unit => <View key={unit} style={s.row}><Caption localize style={s.flex}>{WORLD_UNIT_RULES[unit].name}</Caption><WorldQuantity label={WORLD_UNIT_RULES[unit].name} value={worldUnitCount(army,unit)} max={Math.min(250 - worldArmyCount(army) + worldUnitCount(army,unit), worldUnitCount(account.troops,unit))} onChange={n => setArmy(a => ({ ...a, [unit]: n }))} /></View>)}
        {o.kind !== 'recon' && o.kind !== 'sabotage' && <WorldFormationPresets owner={account.player_code} army={army}
          available={Object.assign(emptyWorldArmy(), Object.fromEntries(objectiveUnitsFor(o.kind,(account.campaign_version ?? 0) >= 2)
            .map(unit => [unit, worldUnitCount(account.troops,unit)])))} onLoad={setArmy} />}
        <Caption localize><GameLocalizedMessage message={"Contribution {{v1}} / Supplies {{v2}} / {{v3}} troops"} values={{v1: (power), v2: (supplyCost), v3: (worldArmyCount(army))}} /></Caption>
        {!!objectiveFormationIssue(o.kind, army) && <Caption localize ink="warn">{objectiveFormationIssue(o.kind, army)}</Caption>}
        {!!reserveIssue(account, army) && <Caption localize ink="warn">{reserveIssue(account, army)}</Caption>}
        <Btn3D label="Commit reinforcements" material="gold" size="sm" disabled={busy || !!reserveIssue(account, army) || !!objectiveFormationIssue(o.kind, army) || account.supplies < supplyCost} onPress={() => { void command('objective', { id: o.id, army }, 'Formation committed').then(ok => { if (ok) setSelected(null); }); }} />
      </View>}
    </Panel>)}
    {tab === 'alliance' && data && <View style={s.section}>
      <View style={s.row}><UsersRound size={18} color={ink.good} /><ValueSm>{data.alliance?.name ?? 'Independent command'}</ValueSm></View>
      <AllianceDiscovery member={!!data.alliance} allianceId={data.alliance?.id} role={data.alliance?.role} offset={offset.current} onChanged={refresh} />
      {data.alliance ? <>
        <Caption localize><GameLocalizedMessage message={"{{v1}}/12 members / Your role: {{v2}}"} values={{v1: (data.members.length), v2: (data.alliance.role)}} /></Caption>
        {data.version >= 2 && <Caption localize>Shared objectives pool committed troops. Alliance members cannot raid or spy on each other. Supply transfers use your real military reserve.</Caption>}
        {data.members.map(member => <View key={member.code} style={s.section}><ValueSm>{member.name}</ValueSm><Caption>{member.code} / {member.role}</Caption>
          {data.version >= 2 && member.code !== account.player_code && (account.supply_convoy_version && onFindEstate ?
            <Btn3D label="Find estate on map" size="sm" material="teal" disabled={busy} sublabel="Plan a supply convoy" onPress={() => onFindEstate(member.code)} />
            : <Btn3D label="Send 25 supplies" size="sm" material="teal" disabled={busy || account.supplies < 25}
              sublabel="10-minute sender cooldown / No credit reward" onPress={() => setConfirmation({ action: 'supply', payload: { code: member.code, count: 25 },
                title: `Support ${member.name}?`, description: 'Transfer 25 of your military supplies. The transfer is final and requires free storage at the recipient.', success: 'Supplies delivered' })} />)}
          {data.alliance?.role !== 'member' && member.role === 'member' && <Btn3D label="Remove member" size="sm" material="steel" disabled={busy} onPress={() => setConfirmation({ action: 'kick', payload: { code: member.code }, title: `Remove ${member.name}?`, description: 'Their committed reinforcements must return first. They will need a new invitation to rejoin.', success: 'Member removed' })} />}
          {data.alliance?.role === 'leader' && member.code !== account.player_code && <View style={s.row}>
            <Btn3D label={member.role === 'officer' ? 'Demote' : 'Make officer'} size="sm" material="steel" disabled={busy} onPress={() => { void command('role', { code: member.code, role: member.role === 'officer' ? 'member' : 'officer' }, 'Role updated'); }} />
            <Btn3D label="Transfer command" size="sm" material="gold" disabled={busy} onPress={() => setConfirmation({ action: 'role', payload: { code: member.code, role: 'leader' }, title: `Transfer command to ${member.name}?`, description: 'You will become a regular member and lose leadership permissions.', success: 'Leadership transferred' })} />
          </View>}
        </View>)}
        {data.alliance.role !== 'member' && <><TextInput style={inputStyle} value={code} onChangeText={setCode} placeholder={t('Friend player ID')} placeholderTextColor={ink.muted} maxLength={32} autoCapitalize="characters" accessibilityLabel={t('Friend player ID')} />
          <Btn3D label="Invite friend" material="teal" size="sm" disabled={busy || !code.trim()} onPress={() => { void command('invite', { code }, 'Invitation sent').then(ok => { if (ok) setCode(''); }); }} /></>}
        <Btn3D label="Leave alliance" material="steel" size="sm" disabled={busy} onPress={() => setConfirmation({ action: 'leave', payload: {}, title: 'Leave this alliance?', description: 'Committed reinforcements must return first. Transfer leadership if other members remain. Landmark contributions are not refunded; the landmark is removed if the alliance dissolves.', success: 'Alliance left' })} />
      </> : <>
        {data.invites.map(invite => <Btn3D key={invite.id} label={`Join ${invite.name}`} material="teal" disabled={busy} onPress={() => { void command('join', { id: invite.id }, 'Alliance joined'); }} />)}
        <TextInput style={inputStyle} value={name} onChangeText={setName} placeholder={t('Alliance name')} placeholderTextColor={ink.muted} maxLength={32} accessibilityLabel={t('Alliance name')} />
        <Btn3D label="Create alliance / 500 credits" size="sm" material="teal" disabled={busy || name.trim().length < 3 || account.credits < 500} onPress={() => { void command('create', { name }, 'Alliance charter signed'); }} />
      </>}
    </View>}
    {tab === 'help' && data && <AllianceHelpPanel jobs={jobs} inAlliance={!!data.alliance} offset={offset.current} refreshWorld={refreshWorld} />}
    {tab === 'world' && <WorldChatPanel />}
    {tab === 'chat' && data && <View style={s.section}>
      {!data.alliance ? <><Caption localize>Alliance membership is required for this conversation.</Caption>
        <Btn3D label="Find an alliance" size="sm" material="teal" onPress={() => setTab('alliance')} /></> : <>
        {chatLive && <Caption localize size={10} ink="good">Live: new messages appear as they are sent.</Caption>}
        {!data.messages.length && <Caption localize>No messages yet.</Caption>}
        {data.messages.map(m => <View key={m.id} style={s.section}><Label>{m.sender ?? 'Former member'} / {new Date(m.created_at).toLocaleTimeString()}</Label><Caption>{m.body}</Caption>
          {m.sender_code && m.sender_code !== account.player_code && <View style={s.row}><Btn3D label="Report abuse" size="sm" material="steel" disabled={busy} onPress={() => { void command('report', { message_id: m.id, reason: 'abuse' }, 'Report submitted'); }} />
            <Btn3D label="Block" size="sm" material="steel" disabled={busy} onPress={() => { void blockPlayer(m.sender_code!); }} /></View>}
        </View>)}
        <TextInput style={inputStyle} value={message} onChangeText={setMessage} placeholder={t('Message your alliance')} placeholderTextColor={ink.muted} maxLength={500} multiline accessibilityLabel={t('Alliance message')} />
        <Btn3D label="Send" icon={<Send size={15} color="#FFFFFF" />} material="teal" size="sm" disabled={busy || !message.trim()} onPress={() => {
          const sentMessage = message;
          void command('message', { body: sentMessage }, 'Message sent').then(ok => { if (ok) setMessage(current => current === sentMessage ? '' : current); });
        }} />
      </>}
    </View>}
  </ScrollView>
    <ConfirmDialog visible={!!confirmation} title={confirmation?.title ?? ''} description={confirmation?.description ?? ''} confirmLabel="Confirm" onCancel={() => setConfirmation(null)} onConfirm={() => {
      const decision = confirmation; setConfirmation(null);
      if (decision) void command(decision.action, decision.payload, decision.success);
    }} />
  </>;
}
const s = StyleSheet.create({ content: { padding: 16, gap: 12, paddingBottom: 32 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, flex: { flex: 1 }, section: { gap: 10, paddingVertical: 8 }, input: { minHeight: 44, borderWidth: 1, borderRadius: 6, padding: 10, fontSize: 14 } });
