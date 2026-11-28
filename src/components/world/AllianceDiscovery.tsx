import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, TextInput, View } from 'react-native';
import { Search, Shield } from 'lucide-react-native';
import { useAuthStore } from '../../store/authStore';
import { commandAllianceApplication, readAllianceDirectory, type AllianceApplicationAction, type AllianceDirectory } from '../../lib/worldOperations';
import { worldRequestId } from '../../lib/world';
import { t, useLanguage, localizedFont } from '../../i18n';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { Btn3D, Caption, Panel, ValueSm, useInk } from '../ui3d';
import { useToast } from '../ui';

export function AllianceDiscovery({ member, allianceId, role, offset, onChanged }: {
  member: boolean; allianceId?: string; role?: string; offset: number; onChanged: () => Promise<void>;
}) {
  const userId = useAuthStore(s => s.user?.id), language = useLanguage(), ink = useInk(), toast = useToast();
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
      if (ticket === generation.current) setError(e instanceof Error ? e.message : 'Alliance directory unavailable');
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
      if (ticket === generation.current) toast.show({ variant: 'warning', title: 'Action not confirmed', subtitle: e instanceof Error ? e.message : 'Retry shortly' });
    } finally { if (ticket === generation.current) { sending.current = false; setBusy(false); } }
  };
  const officers = role === 'leader' || role === 'officer';
  const ownAlliance = member ? data?.alliances.find(alliance => alliance.id === allianceId) : undefined;
  const search = () => { const next = query.trim(); if (next === term) void refresh(); else setTerm(next); };
  return <View style={s.section} testID="alliance-discovery">
    {ownAlliance && <Panel padding={12}>
      <View style={s.heading}><Shield size={20} color={ink.good}/><View style={s.flex}><ValueSm>{ownAlliance.name}</ValueSm>
        <Caption><LocalizedMessage message="{{count}} / 12 members" values={{count: ownAlliance.member_count}} /></Caption></View></View>
      <Caption><LocalizedMessage message="Alliance power: {{power}}" values={{power: Number(ownAlliance.power).toLocaleString()}} /></Caption>
      <Caption localize size={10}>Combined current military power of members.</Caption>
    </Panel>}
    {officers && <Panel padding={12}>
      <ValueSm localize>Applications</ValueSm>
      {data && !data.requests.length && <Caption localize>No pending applications.</Caption>}
      {data?.requests.map(request => <View key={request.code} style={s.request}>
        <View style={s.flex}><ValueSm>{request.name}</ValueSm><Caption>{request.code}</Caption></View>
        <Btn3D label="Accept" material="teal" size="sm" disabled={busy} onPress={() => { void run('accept', { code: request.code }); }} />
        <Btn3D label="Decline" material="steel" size="sm" disabled={busy} onPress={() => { void run('decline', { code: request.code }); }} />
      </View>)}
    </Panel>}
    {!member && <>
      <View style={s.heading}><Search size={19} color={ink.good}/><ValueSm localize>Find an alliance</ValueSm></View>
      <Caption localize>Browse alliances in your world and apply to join.</Caption>
      <View style={s.heading}><TextInput value={query} onChangeText={setQuery} maxLength={32} placeholder={t('Search alliances')} placeholderTextColor={ink.muted}
        accessibilityLabel={t('Search alliances')} onSubmitEditing={search}
        style={[s.input, localizedFont(language.code), { color: ink.primary, borderColor: ink.muted }]} />
        <Btn3D label="Search" material="steel" size="sm" onPress={search}/></View>
      {data?.alliances.map(alliance => <Panel key={alliance.id} padding={12}>
        <View style={s.heading}><Shield size={20} color={ink.good}/><View style={s.flex}><ValueSm>{alliance.name}</ValueSm>
          <Caption><LocalizedMessage message="{{count}} / 12 members" values={{count: alliance.member_count}} /></Caption></View></View>
        <Caption><LocalizedMessage message="Alliance power: {{power}}" values={{power: Number(alliance.power).toLocaleString()}} /></Caption>
        <Caption localize size={10}>Combined current military power of members.</Caption>
        <Btn3D label={alliance.applied ? 'Withdraw application' : alliance.member_count >= 12 ? 'Alliance full' : 'Apply to join'}
          material={alliance.applied ? 'steel' : 'teal'} size="sm" disabled={busy || alliance.member_count >= 12 && !alliance.applied}
          onPress={() => { void run(alliance.applied ? 'cancel' : 'apply', { alliance_id: alliance.id }); }}/>
      </Panel>)}
      {data && data.alliances.length >= 50 && <Caption localize size={11}>Showing the first 50 alliances. Search by name to narrow the list.</Caption>}
      {data && !data.alliances.length && <Caption localize>No alliances found.</Caption>}
    </>}
    {!data && !error && <Caption localize>Loading alliances...</Caption>}
    {!!error && <><Caption ink="warn">{error.includes('not been installed') ? t('Alliance discovery is unavailable on this server.') : error}</Caption>
      <Btn3D label="Retry" material="steel" size="sm" onPress={() => { void refresh(); }}/></>}
  </View>;
}
const s = StyleSheet.create({ section: { gap: 10 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, flex: { flex: 1, minWidth: 0 },
  input: { flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, fontSize: 14 },
  request: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingVertical: 8 } });
