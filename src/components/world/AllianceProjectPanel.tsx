import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { CalendarDays, Flag, RefreshCw, Shield, Trophy } from 'lucide-react-native';
import Svg from 'react-native-svg';
import { AllianceLandmarkArt, ALLIANCE_LANDMARK_NAMES } from './AllianceLandmarkArt';
import { useAllianceProjects } from '../../hooks/useAllianceProjects';
import { useAuthStore } from '../../store/authStore';
import { useScreenNow } from '../../context/ClockContext';
import { commandAllianceProject, type AllianceProjectAction } from '../../lib/allianceProjects';
import { worldRequestId } from '../../lib/world';
import type { WorldAccount } from '../../data/world';
import type { ObjectiveKind } from '../../data/worldObjectives';
import { Bar3D, Btn3D, Caption, IconBtn3D, Label, Panel, Tabs3D, ValueSm, useInk } from '../ui3d';
import { t } from '../../i18n';
import { ConfirmDialog, useToast } from '../ui';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";



const objectives: { key: ObjectiveKind; label: string }[] = [{ key: 'depot', label: 'Depot' }, { key: 'recon', label: 'Recon' },
  { key: 'extraction', label: 'Extraction' }, { key: 'escort', label: 'Escort' }, { key: 'sabotage', label: 'Sabotage' }];
export function AllianceProjectPanel({ account, role, refreshWorld, onObjectives }: {
  account: WorldAccount; role: string | undefined; refreshWorld: () => Promise<void>; onObjectives: () => void;
}) {
  const owner = useAuthStore(s => s.user?.id), { data, error, loading, refresh, offset } = useAllianceProjects();
  const [busy, setBusy] = useState(false), [kind, setKind] = useState<ObjectiveKind>('escort'), [minutes, setMinutes] = useState('30');
  const [contribution, setContribution] = useState<{ credits: number; supplies: number } | null>(null);
  const [tab, setTab] = useState('project'), ink = useInk(), toast = useToast(), clock = useScreenNow(5000);
  const now = clock + offset;
  const live = useRef(0), sending = useRef(false), pending = useRef<{ signature: string; payload: Record<string, unknown>; id: string } | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
  useEffect(() => { live.current++; sending.current = false; pending.current = null; setBusy(false); setContribution(null); return () => { live.current++; }; }, [owner]);
  const command = async (action: AllianceProjectAction, payload: Record<string, unknown>) => {
    if (!owner || sending.current) return;
    const ticket = live.current, signature = JSON.stringify([action, payload]);
    if (!pending.current || pending.current.signature !== signature || now - Date.parse(String(pending.current.payload.requested_at)) > 86_400_000)
      pending.current = { id: worldRequestId(), signature, payload: { ...payload, requested_at: new Date(now).toISOString() } };
    sending.current = true; setBusy(true);
    try {
      await commandAllianceProject(action, pending.current.payload, pending.current.id);
      if (ticket !== live.current || useAuthStore.getState().user?.id !== owner) return;
      pending.current = null; toast.show({ variant: 'success', title: action === 'contribute' ? 'Contribution recorded' : action === 'schedule' ? 'Rally scheduled' : 'Attendance updated', dismissAfter: 1500 });
      try { await refresh(); await refreshWorld(); }
      catch { if (ticket === live.current) toast.show({ variant: 'warning', title: 'Action completed', subtitle: 'The latest alliance data could not be refreshed. Refresh to try again.' }); }
    } catch (e) { if (ticket === live.current) toast.show({ variant: 'warning', title: 'Action not confirmed', subtitle: e instanceof Error ? e.message : 'Retry shortly' }); }
    finally { if (ticket === live.current) { sending.current = false; setBusy(false); } }
  };
  const p = data?.project;
  const credits = p ? Math.max(0, Math.min(100, p.daily_credits_left, account.credits, p.credit_goal - p.credits)) : 0;
  const supplies = p ? Math.max(0, Math.min(25, p.daily_supplies_left, account.supplies, p.supply_goal - p.supplies)) : 0;
  return <View style={s.body}>
    <View style={s.row}><Shield size={20} color={ink.good} /><ValueSm localize style={s.flex}>Alliance legacy</ValueSm><IconBtn3D icon={<RefreshCw size={16} color="#FFFFFF" />} accessibilityLabel="Refresh alliance projects" size={32} disabled={loading} onPress={() => { void refresh(); }} /></View>
    {!!error && <Caption ink="warn">{error.includes('not been installed') ? 'Alliance projects are not available on this server yet.' : error}</Caption>}
    {!data && loading && <Caption localize>Loading shared projects...</Caption>}
    {data && !p && <Caption localize>Join an alliance to contribute to its landmark and plan shared operations.</Caption>}
    {p && <>
      <Tabs3D tabs={[{ key: 'project', label: 'Landmark' }, { key: 'rallies', label: 'Rallies' }, { key: 'ledger', label: 'Contributions' }]} active={tab} onChange={setTab} />
      {tab === 'project' && <Panel title="Landmark" headerTone="gold"><View style={s.body}>
        <View style={s.row}><Svg width={100} height={100} viewBox="-55 -65 110 110"><AllianceLandmarkArt level={p.level} /></Svg>
          <View style={s.flex}><Label localize size={9}><GameLocalizedMessage message={"ALLIANCE LEVEL {{v1}}/3"} values={{v1: (p.level)}} /></Label><ValueSm size={16}>{ALLIANCE_LANDMARK_NAMES[p.level]}</ValueSm><Caption localize size={11}>Shared map landmark / No combat bonus</Caption></View></View>
        {p.level >= 3 ? <View style={s.row}><Trophy size={20} color={ink.warn} /><Caption localize ink="good">The alliance observatory is complete.</Caption></View> : p.completes_at ? <>
          <Caption localize ink="good"><GameLocalizedMessage message={"Construction underway / {{v1}}m remaining"} values={{v1: (Math.max(0, Math.ceil((Date.parse(p.completes_at) - now) / 60_000)))}} /></Caption>
          <Bar3D value={Math.max(0, Math.min(1, 1 - (Date.parse(p.completes_at) - now) / 3_600_000))} material="gold" height={8} />
        </> : <>
          <ValueSm localize size={13}><GameLocalizedMessage message={"Next: {{v1}}"} values={{v1: (ALLIANCE_LANDMARK_NAMES[p.level + 1])}} /></ValueSm>
          <Caption localize><GameLocalizedMessage message={"Military credits {{v1}}/{{v2}}"} values={{v1: (p.credits), v2: (p.credit_goal)}} /></Caption><Bar3D value={p.credits / p.credit_goal} material="gold" height={7} />
          <Caption localize><GameLocalizedMessage message={"Supplies {{v1}}/{{v2}}"} values={{v1: (p.supplies), v2: (p.supply_goal)}} /></Caption><Bar3D value={p.supplies / p.supply_goal} material="teal" height={7} />
          <Caption localize size={11}><GameLocalizedMessage message={"Daily allowance left: {{v1}} credits / {{v2}} supplies. Construction takes one hour after funding."} values={{v1: (p.daily_credits_left), v2: (p.daily_supplies_left)}} /></Caption>
          {!p.eligible && <Caption localize ink="warn">Requires 24 hours of membership and 20 trained troops.</Caption>}
          <View style={s.row}><Btn3D label={`Give ${credits} credits`} style={s.flex} material="gold" size="sm" disabled={busy || !p.eligible || !credits} onPress={() => setContribution({ credits, supplies: 0 })} />
            <Btn3D label={`Give ${supplies} supplies`} style={s.flex} material="teal" size="sm" disabled={busy || !p.eligible || !supplies} onPress={() => setContribution({ credits: 0, supplies })} /></View>
        </>}
      </View></Panel>}
      {tab === 'rallies' && <>
        <Panel flush title="Rallies" titleIcon={<Flag size={16} color="#FFFFFF" />} headerTone="teal">
          {data.rallies.map((r, index) => <Panel.Row key={r.id} first={index === 0}><View style={s.entry}>
            <View style={s.row}><View style={s.flex}><ValueSm localize size={13}><GameLocalizedMessage2 message={"{{v1}} rally"} values={{v1: (objectives.find(o => o.key === r.kind)?.label)}} /></ValueSm>
              <Caption size={10}>{new Date(r.starts_at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}</Caption></View>
              <ValueSm size={13} ink="good">{String(r.attendees)}</ValueSm></View>
            <View style={s.row}>
              <Btn3D label={r.attending ? 'Withdraw RSVP' : 'I can attend'} material={r.attending ? 'steel' : 'teal'} size="sm" disabled={busy} onPress={() => { void command('rsvp', { id: r.id, attending: !r.attending }); }} />
              {Date.parse(r.starts_at) <= now && <Btn3D label="Open live objectives" material="gold" size="sm" onPress={onObjectives} />}
            </View>
          </View></Panel.Row>)}
          {!data.rallies.length && <Panel.Row first><Caption localize>No rallies scheduled.</Caption></Panel.Row>}
        </Panel>
        <Caption localize size={10}>RSVP reserves no troops. Deployment remains your decision when the objective opens.</Caption>
        {(role === 'leader' || role === 'officer') && <><Tabs3D scrollable tabs={objectives} active={kind} onChange={v => setKind(v as ObjectiveKind)} />
          <Tabs3D tabs={['15', '30', '60'].map(key => ({ key, label: `In ${key}m+` }))} active={minutes} onChange={setMinutes} />
          <Btn3D label="Schedule rally" icon={<CalendarDays size={16} color="#FFFFFF" />} sublabel="Aligned to the next 15-minute operation round" material="blue" disabled={busy || data.rallies.length >= 3}
            onPress={() => { void command('schedule', { kind, minutes: Number(minutes) }); }} /></>}
      </>}
      {tab === 'ledger' && <Panel flush title="Contributions">{data.ledger.map((row, index) => <Panel.Row key={row.id} first={index === 0}><View style={s.row}>
        <View style={s.flex}><ValueSm size={13} numberOfLines={1}>{row.name}</ValueSm><Caption size={10}>{new Date(row.created_at).toLocaleDateString()}</Caption></View>
        <View style={s.side}>{row.credits > 0 && <ValueSm size={12} ink="money">{t('{{v1}} credits', { v1: row.credits })}</ValueSm>}
          {row.supplies > 0 && <ValueSm size={12} ink="good">{t('{{v1}} supplies', { v1: row.supplies })}</ValueSm>}</View>
      </View></Panel.Row>)}
        {!data.ledger.length && <Panel.Row first><Caption localize>No contributions recorded yet.</Caption></Panel.Row>}</Panel>}
    </>}
    <ConfirmDialog visible={!!contribution} title="Commit to the alliance landmark?" description={`${contribution?.credits ?? 0} military credits and ${contribution?.supplies ?? 0} supplies will be spent permanently. Contributions stay with the alliance if you leave.`}
      confirmLabel="Contribute" onCancel={() => setContribution(null)} onConfirm={() => { const value = contribution; setContribution(null); if (value) void command('contribute', value); }} />
  </View>;
}

const s = StyleSheet.create({ body: { gap: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 }, entry: { gap: 8 }, side: { alignItems: 'flex-end', gap: 2 } });
