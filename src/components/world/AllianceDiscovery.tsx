import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Search, Shield } from 'lucide-react-native';
import { useAuthStore } from '../../store/authStore';
import { commandAllianceApplication, readAllianceDirectory, type AllianceApplicationAction, type AllianceDirectory } from '../../lib/worldOperations';
import { worldRequestId } from '../../lib/world';
import { t } from '../../i18n';
import { Btn3D, Caption, IconBtn3D, Input3D, Label, Panel, ValueSm } from '../ui3d';
import { StatStrip } from '../ui/StatStrip';
import { Cell } from '../army/armyShared';
import { useToast } from '../ui';
import { userMessage } from '../../lib/userMessage';

export function AllianceDiscovery({ member, allianceId, role, offset, onChanged, onOwnPower }: {
  member: boolean; allianceId?: string; role?: string; offset: number; onChanged: () => Promise<void>;
  /** When given, the caller shows the alliance's power in its own header instead of a separate strip here. */
  onOwnPower?: (power: number | null) => void;
}) {
  const userId = useAuthStore(s => s.user?.id), toast = useToast();
  const [query, setQuery] = useState(''), [term, setTerm] = useState(''), [data, setData] = useState<AllianceDirectory | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const generation = useRef(0), reading = useRef(false), sending = useRef(false);
  const pending = useRef<{ signature: string; id: string; payload: Record<string, unknown> } | null>(null);
  const refresh = useCallback(async () => {
    if (!userId || reading.current) return;
    const ticket = generation.current; reading.current = true;
    try {
      const result = await readAllianceDirectory(term);
      if (ticket === generation.current && useAuthStore.getState().user?.id === userId) { setData(result); setError(''); }
    } catch (e) {
      if (ticket === generation.current) setError(userMessage(e, 'Alliance directory unavailable'));
    } finally { if (ticket === generation.current) reading.current = false; }
  }, [term, userId]);
  useEffect(() => {
    const ticket = ++generation.current; reading.current = false; pending.current = null; sending.current = false; setBusy(false); setData(null); setError('');
    if (!userId) return;
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, 30_000);
    // Invalidate requests from this effect without invalidating a newer session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => { if (generation.current === ticket) generation.current++; clearInterval(timer); };
  }, [userId, refresh]);
  const run = async (action: AllianceApplicationAction, payload: Record<string, unknown>) => {
    if (!userId || sending.current) return;
    const signature = JSON.stringify([action, payload]), now = Date.now() + offset;
    if (!pending.current || pending.current.signature !== signature || now - Date.parse(String(pending.current.payload.requested_at)) >= 86_400_000)
      pending.current = { id: worldRequestId(), signature, payload: { ...payload, requested_at: new Date(now).toISOString() } };
    const ticket = generation.current; sending.current = true; setBusy(true);
    try {
      await commandAllianceApplication(action, pending.current.payload, pending.current.id);
      if (ticket !== generation.current || useAuthStore.getState().user?.id !== userId) return;
      pending.current = null;
      toast.show({ variant: 'success', title: action === 'apply' ? 'Application sent' : action === 'cancel' ? 'Application withdrawn' : action === 'accept' ? 'Member accepted' : 'Application declined' });
      await refresh(); await onChanged();
    } catch (e) {
      if (ticket === generation.current) toast.show({ variant: 'warning', title: 'Action not confirmed', subtitle: userMessage(e, 'Retry shortly') });
    } finally { if (ticket === generation.current) { sending.current = false; setBusy(false); } }
  };
  const officers = role === 'leader' || role === 'officer';
  const ownAlliance = member ? data?.alliances.find(alliance => alliance.id === allianceId) : undefined;
  const ownPower = ownAlliance && Number.isFinite(Number(ownAlliance.power)) ? Number(ownAlliance.power) : null;
  useEffect(() => { onOwnPower?.(ownPower); }, [onOwnPower, ownPower]);
  const search = () => { const next = query.trim(); if (next === term) void refresh(); else setTerm(next); };
  return <View style={s.section} testID="alliance-discovery">
    {ownAlliance && !onOwnPower && <StatStrip>
      <Cell value={Number(ownAlliance.power).toLocaleString()} label="Alliance power" ink="good" />
    </StatStrip>}
    {officers && <Panel flush title="Applications" titleRight={data?.requests.length ? <Label size={10}>{String(data.requests.length)}</Label> : undefined}>
      {data && !data.requests.length && <Panel.Row first><Caption localize>No pending applications.</Caption></Panel.Row>}
      {data?.requests.map((request, index) => <Panel.Row key={request.code} first={index === 0} style={s.request}>
        <View style={s.flex}><ValueSm size={13} numberOfLines={1}>{request.name}</ValueSm><Caption size={10}>{request.code}</Caption></View>
        <Btn3D label="Accept" material="green" size="sm" disabled={busy} onPress={() => { void run('accept', { code: request.code }); }} />
        <Btn3D label="Decline" material="steel" size="sm" disabled={busy} onPress={() => { void run('decline', { code: request.code }); }} />
      </Panel.Row>)}
    </Panel>}
    {!member && <Panel flush title="Find an alliance" titleIcon={<Search size={16} color="#FFFFFF" />} headerTone="teal">
      <Panel.Row first style={s.heading}>
        <Input3D value={query} onChangeText={setQuery} maxLength={32} placeholder={t('Search alliances')}
          accessibilityLabel={t('Search alliances')} onSubmitEditing={search} style={s.input} />
        <IconBtn3D icon={<Search size={16} color="#FFFFFF" />} accessibilityLabel={t('Search')} material="teal" size={44} onPress={search} />
      </Panel.Row>
      {data?.alliances.map(alliance => <Panel.Row key={alliance.id} style={s.request}>
        <View style={s.crest}><Shield size={18} color="#FFFFFF" /></View>
        <View style={s.flex}>
          <ValueSm size={13} numberOfLines={1}>{alliance.name}</ValueSm>
          <Caption size={10} numberOfLines={1}>{t('{{v1}}/12 members · {{v2}} power', { v1: alliance.member_count, v2: Number(alliance.power).toLocaleString() })}</Caption>
        </View>
        <Btn3D label={alliance.applied ? 'Withdraw' : alliance.member_count >= 12 ? 'Full' : 'Apply'}
          material={alliance.applied ? 'steel' : alliance.member_count >= 12 ? 'dim' : 'teal'} size="sm" disabled={busy || alliance.member_count >= 12 && !alliance.applied}
          onPress={() => { void run(alliance.applied ? 'cancel' : 'apply', { alliance_id: alliance.id }); }}/>
      </Panel.Row>)}
      {data && data.alliances.length >= 50 && <Panel.Row><Caption localize size={11}>Showing the first 50 alliances. Search by name to narrow the list.</Caption></Panel.Row>}
      {data && !data.alliances.length && <Panel.Row><Caption localize>No alliances found.</Caption></Panel.Row>}
    </Panel>}
    {!data && !error && <Caption localize>Loading alliances...</Caption>}
    {!!error && <><Caption ink="warn">{error.includes('not been installed') ? t('Alliance discovery is unavailable on this server.') : error}</Caption>
      <Btn3D label="Retry" material="steel" size="sm" onPress={() => { void refresh(); }}/></>}
  </View>;
}
const s = StyleSheet.create({ section: { gap: 12 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, flex: { flex: 1, minWidth: 0 },
  input: { flex: 1, minWidth: 0, minHeight: 44 },
  crest: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#3C7F8C', alignItems: 'center', justifyContent: 'center' },
  request: { flexDirection: 'row', alignItems: 'center', gap: 10 } });
