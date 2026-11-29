/**
 * World › Recruit › "Send troops from home" — Phase C, step 1 of the one-army
 * plan. Troops trained in the home Barracks (paid with business cash, food,
 * materials and fuel) join the World army through `world_home_transfer`
 * (supabase/world_home_transfer.sql), within the server's own caps.
 *
 * Order of operations (the safety argument, same as BusinessFunding):
 *   1. transferIssue() refuses early anything the server would reject.
 *   2. The troops leave the home army locally.
 *   3. The command runs; retries reuse the same request id, so the server never
 *      adds twice.
 *   4. If the server refuses, the troops go back home (restoreTroopsFromWorld).
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Btn3D, Caption, ValueSm, Well } from '../ui3d';
import { t, translateLabel } from '../../i18n';
import { useGameStore } from '../../store/gameStore';
import type { WorldSnapshot } from '../../data/world';
import { TROOP_BY_ID } from '../../data/troops';
import { TRANSFERABLE, TRANSFER_DAILY, TRANSFER_PRESETS, WORLD_UNIT_BARRACKS, transferIssue } from '../../data/worldTransfer';
import type { MilitaryAction } from './WorldWarRoom';

const BLOCKER_LABEL = {
  amount: 'Choose an amount', too_many: 'Too many troops in one transfer',
  home: 'Not enough of these troops at home', barracks: 'Upgrade your World Barracks to receive this unit',
} as const;

export function HomeTroopTransfer({ snapshot, busy, onAction }: { snapshot?: WorldSnapshot; busy: boolean; onAction: MilitaryAction }) {
  const troops = useGameStore(s => s.troops);
  const [pick, setPick] = useState(0);
  const [preset, setPreset] = useState(1);
  const account = snapshot?.account;
  if (!snapshot?.home_transfer || !account) return null;

  const entry = TRANSFERABLE[pick] ?? TRANSFERABLE[0];
  const held = Math.floor(troops[entry.home] ?? 0);
  const count = Math.min(TRANSFER_PRESETS[preset] ?? TRANSFER_PRESETS[0], Math.max(held, 1));
  const issue = transferIssue({ world: entry.world, count, homeHeld: held, worldBarracks: account.barracks_level });
  const name = TROOP_BY_ID[entry.home].name;

  const send = async () => {
    const store = useGameStore.getState();
    if (issue !== 'none' || !store.releaseTroopsForWorld(entry.home, count)) return;
    const ok = await onAction('home_transfer', { troops: { [entry.world]: count } }, translateLabel('Troops sent to the World'));
    if (!ok) useGameStore.getState().restoreTroopsFromWorld(entry.home, count);
  };

  return <Well contentStyle={styles.body}>
    <ValueSm localize size={14}>Send troops from home</ValueSm>
    <Caption localize size={11}>Troops you trained in your home Barracks can join your World army. They leave home for good.</Caption>
    <View style={styles.row}>
      {TRANSFERABLE.map((e, i) => <Btn3D key={e.home} size="xs" material={i === pick ? 'teal' : 'slate'}
        label={`${TROOP_BY_ID[e.home].name} · ${Math.floor(troops[e.home] ?? 0).toLocaleString()}`}
        onPress={() => setPick(i)} />)}
    </View>
    <View style={styles.row}>
      {TRANSFER_PRESETS.map((n, i) => <Btn3D key={n} size="xs" material={i === preset ? 'teal' : 'slate'}
        label={n.toLocaleString()} onPress={() => setPreset(i)} />)}
    </View>
    {issue !== 'none' && <Caption size={11} ink="warn">{issue === 'barracks'
      ? t('Needs World Barracks {{v1}}', { v1: String(WORLD_UNIT_BARRACKS[entry.world]) })
      : translateLabel(BLOCKER_LABEL[issue])}</Caption>}
    <Btn3D label={t('Send {{v1}} {{v2}}', { v1: count.toLocaleString(), v2: name })} disabled={busy || issue !== 'none'}
      size="sm" fullWidth material={issue === 'none' ? 'green' : 'dim'} onPress={() => { void send(); }} />
    <Caption size={10} ink="muted">{t('Up to {{v1}} troops a day.', { v1: TRANSFER_DAILY.toLocaleString() })}</Caption>
  </Well>;
}

const styles = StyleSheet.create({
  body: { gap: 7, padding: 9 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
