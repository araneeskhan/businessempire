/**
 * Alliance help (Phase D step 2). Server: supabase/world_alliance_help.sql.
 * Client rules: data/allianceHelp.ts.
 *
 * Three short lists: your running World jobs you can ask help for, members'
 * requests you can help with, and your own open requests. A help takes time
 * off a job and nothing else; the panel states the exact amount on the button.
 * Reads every HELP_POLL_MS while on screen, focused and the app is active.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Btn3D, Caption, Label, ValueSm } from '../ui3d';
import { useToast } from '../ui';
import { t, translateLabel } from '../../i18n';
import { useScreenNow } from '../../context/ClockContext';
import { WORLD_UNIT_RULES, type WorldJob, type WorldUnit } from '../../data/world';
import {
  HELP_MAX_PER_REQUEST, HELP_POLL_MS, askableJobs, helpBlocker, helpSeconds,
  type AllianceHelpRequest,
} from '../../data/allianceHelp';
import { askAllianceHelp, giveAllianceHelp, readAllianceHelp } from '../../lib/allianceHelp';
import { fmtDuration } from '../../utils/formatDuration';

function jobTitle(kind: string, unit: string | null | undefined, count: number | null | undefined, upgrade: string | null | undefined) {
  const unitName = unit && unit in WORLD_UNIT_RULES ? WORLD_UNIT_RULES[unit as WorldUnit].name : '';
  if (kind === 'upgrade') return t('Building {{v1}}', { v1: translateLabel(upgrade ? upgrade[0].toUpperCase() + upgrade.slice(1) : 'Upgrade') });
  return t(kind === 'heal' ? 'Healing {{v1}} {{v2}}' : 'Training {{v1}} {{v2}}', { v1: count ?? 0, v2: translateLabel(unitName) });
}

export function AllianceHelpPanel({ jobs, inAlliance, offset, refreshWorld }: {
  jobs: readonly WorldJob[]; inAlliance: boolean; offset: number; refreshWorld: () => Promise<void>;
}) {
  const toast = useToast(), focused = useIsFocused();
  const now = useScreenNow(5000) + offset;
  const [list, setList] = useState<AllianceHelpRequest[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const reading = useRef(false), acting = useRef(false);

  const refresh = useCallback(async () => {
    if (reading.current || !inAlliance) return;
    reading.current = true;
    try { const feed = await readAllianceHelp(); setList(feed.requests ?? []); setError(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Connection unavailable'); }
    finally { reading.current = false; }
  }, [inAlliance]);

  useEffect(() => {
    if (!focused || !inAlliance) return;
    void refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, HELP_POLL_MS);
    return () => clearInterval(timer);
  }, [focused, inAlliance, refresh]);

  // One action at a time; a ref closes the same-tick double-tap a state flag cannot.
  const act = async (id: string, run: () => Promise<string>) => {
    if (acting.current) return;
    acting.current = true; setBusy(id);
    try { toast.show({ variant: 'success', title: await run() }); await refresh(); await refreshWorld().catch(() => undefined); }
    catch (e) { toast.show({ variant: 'warning', title: translateLabel('Action not confirmed'), subtitle: e instanceof Error ? e.message : undefined }); }
    finally { acting.current = false; setBusy(null); }
  };

  const asked = useMemo(() => new Set(list.filter(r => r.mine).map(r => r.job_id)), [list]);
  const askable = askableJobs(jobs, asked, now);
  const mine = list.filter(r => r.mine);
  const others = list.filter(r => !r.mine);

  if (!inAlliance) return <Caption localize>Join an alliance to ask members for help and to help them.</Caption>;
  return <View style={s.wrap}>
    <Caption localize size={11}>Each help takes time off a member's training, healing or construction. Helpers earn nothing; it is a favour.</Caption>
    {!!error && <Caption ink="warn">{translateLabel(error)}</Caption>}

    <ValueSm localize size={13}>Members need help</ValueSm>
    {!others.length && <Caption localize>No open requests right now.</Caption>}
    {others.map(r => {
      const blocker = helpBlocker(r, now);
      return <View key={r.job_id} style={s.item}>
        <Label>{r.owner} / {jobTitle(r.kind, r.unit, r.count, r.upgrade_key)}</Label>
        <Caption size={11}>{t('{{v1}} left / {{v2}} of {{v3}} helps', { v1: fmtDuration(Math.max(0, Date.parse(r.due_at) - now)), v2: r.helps, v3: HELP_MAX_PER_REQUEST })}</Caption>
        <Btn3D size="sm" material={blocker ? 'dim' : 'green'} disabled={!!blocker || !!busy}
          label={blocker === 'helped' ? t('Helped') : blocker === 'full' ? t('Fully helped') : blocker === 'done' ? t('Finished') : t('Help: −{{v1}}', { v1: fmtDuration(r.help_seconds * 1000) })}
          onPress={() => { void act(r.job_id, async () => { const res = await giveAllianceHelp(r.job_id); return res.helped ? translateLabel('Help sent') : translateLabel('Already helped'); }); }} />
      </View>;
    })}

    <ValueSm localize size={13}>Ask for help</ValueSm>
    {!askable.length && <Caption localize>None of your running training, healing or construction needs asking.</Caption>}
    {askable.map(j => {
      const base = Math.max(1, Math.ceil((Date.parse(j.due_at) - Date.parse(j.started_at)) / 1000));
      return <View key={j.id} style={s.item}>
        <Label>{jobTitle(j.kind, j.unit, j.count, j.upgrade_key)}</Label>
        <Caption size={11}>{t('Each help: −{{v1}}, up to {{v2}} helps', { v1: fmtDuration(helpSeconds(base) * 1000), v2: HELP_MAX_PER_REQUEST })}</Caption>
        <Btn3D size="sm" material="teal" disabled={!!busy} label={t('Ask alliance')}
          onPress={() => { void act(j.id, async () => { await askAllianceHelp(j.id); return translateLabel('Request sent'); }); }} />
      </View>;
    })}

    {!!mine.length && <ValueSm localize size={13}>Your requests</ValueSm>}
    {mine.map(r => <View key={r.job_id} style={s.item}>
      <Label>{jobTitle(r.kind, r.unit, r.count, r.upgrade_key)}</Label>
      <Caption size={11} ink={r.helps ? 'good' : undefined}>{t('{{v1}} of {{v2}} helps / {{v3}} left', { v1: r.helps, v2: HELP_MAX_PER_REQUEST, v3: fmtDuration(Math.max(0, Date.parse(r.due_at) - now)) })}</Caption>
    </View>)}
  </View>;
}

const s = StyleSheet.create({
  wrap: { gap: 10, paddingVertical: 8 },
  item: { gap: 4, paddingVertical: 4 },
});
