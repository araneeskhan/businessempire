import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Package, Truck, Users } from 'lucide-react-native';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { useScreenNow } from '../../context/ClockContext';
import type { WorldAccount, WorldEstate, WorldJob, WorldSnapshot } from '../../data/world';
import { CONVOY_RULES, CONVOY_MAX_CARGO, CONVOY_MAX_ESCORT, CONVOY_UNITS, convoyAvailable, convoyEscortCount, suggestedConvoy, supplyConvoyIssue, supplyConvoyQuote } from '../../data/worldConvoys';
import { planMissionGeneral, type MissionGeneral } from '../../data/worldGenerals';
import { MissionGeneralPicker } from './MissionGeneralPicker';
import { Btn3D, Well } from '../ui3d';
import { CommandCaption, CommandPanel, CommandValue, useCommandPalette } from './CommandUI';
import { militaryTime, WorldQuantity, type MilitaryAction } from './WorldWarRoom';

export function SupplyConvoy({ account, target, jobs, offset, busy, reinforcement = false, snapshot, onAction, onClose }: {
  account: WorldAccount; target: WorldEstate; jobs: WorldJob[]; offset: number; busy: boolean;
  reinforcement?: boolean; snapshot?: WorldSnapshot; onAction: MilitaryAction; onClose: () => void;
}) {
  const palette = useCommandPalette();
  const now = useScreenNow(1000) + offset;
  const available = convoyAvailable(account);
  const [army, setArmy] = useState(() => suggestedConvoy(account, reinforcement));
  const [cargo, setCargo] = useState(reinforcement ? 0 : 10);
  const [generalChoice, setGeneralChoice] = useState<MissionGeneral>(undefined);
  const plan = planMissionGeneral(account, snapshot, generalChoice);
  const count = convoyEscortCount(army);
  const quote = supplyConvoyQuote(plan.account, target, army, cargo);
  const issue = supplyConvoyIssue(plan.account, target, jobs, army, cargo, now, reinforcement);
  const cooldown = Math.max(0, (Date.parse(account.next_convoy_at ?? '') - now) / 1000);
  return <CommandPanel titleIcon={<Truck size={20} color={palette.good} />} title={reinforcement ? 'Reinforce ally' : 'Supply convoy'} headerTone="teal">
    <CommandCaption localize>{reinforcement
      ? 'This ally must accept reinforcements in Home Defense. Your troops support their garrison for 30 minutes, then return safely.'
      : 'Send military supplies to this ally. Your escort returns with anything their warehouse cannot hold.'}</CommandCaption>
    {!reinforcement && <View style={styles.row}>
      <Package size={18} color={palette.good} />
      <View style={styles.grow}><CommandValue localize size={13}>Supplies to send</CommandValue>
        <CommandCaption size={10}><LocalizedMessage message="{{v1}} cargo capacity" values={{v1: quote.capacity}} /></CommandCaption></View>
      <WorldQuantity label="Supplies to send" value={cargo} max={CONVOY_MAX_CARGO} onChange={setCargo} />
    </View>}
    <CommandValue localize size={13}>{reinforcement ? 'Formation' : 'Escort'}</CommandValue>
    {CONVOY_UNITS.filter(unit => (!reinforcement || (unit !== 'logistics_crew' && unit !== 'cargo_carrier')) &&
      ((available[unit] ?? 0) > 0 || (army[unit] ?? 0) > 0)).map(unit => <View key={unit} style={styles.row}>
      <Users size={16} color={palette.muted} />
      <View style={styles.grow}><CommandValue localize size={12}>{CONVOY_RULES[unit].name}</CommandValue>
        <CommandCaption size={10}><LocalizedMessage message={reinforcement ? '{{v1}} available' : '{{v1}} available · carries {{v2}} each'} values={{v1: available[unit] ?? 0, v2: CONVOY_RULES[unit].carry}} /></CommandCaption></View>
      <WorldQuantity label={`${CONVOY_RULES[unit].name} escort`} value={army[unit] ?? 0}
        max={Math.min(available[unit] ?? 0, Math.max(0, CONVOY_MAX_ESCORT - count + (army[unit] ?? 0)))}
        onChange={quantity => setArmy(current => ({ ...current, [unit]: quantity }))} />
    </View>)}
    {!!account.campaign_version && <MissionGeneralPicker generals={snapshot?.generals} busy={plan.busy} choice={generalChoice}
      selected={plan.selected} issue={plan.issue} disabled={busy} onChange={setGeneralChoice} />}
    <Well contentStyle={styles.row}>
      <View style={styles.grow}><CommandCaption localize size={10}>Arrival</CommandCaption><CommandValue size={13}>{militaryTime(quote.outbound)}</CommandValue></View>
      <View style={styles.grow}><CommandCaption localize size={10}>Round trip</CommandCaption><CommandValue size={13}>{militaryTime(quote.outbound * 2 + (reinforcement ? 1800 : 0))}</CommandValue></View>
      <View style={styles.grow}><CommandCaption localize size={10}>Travel supplies</CommandCaption><CommandValue size={13}>{quote.travelSupplies}</CommandValue></View>
    </Well>
    <CommandCaption size={11}><LocalizedMessage message="{{v1}} total supplies leave your stockpile." values={{v1: quote.totalSupplies}} /></CommandCaption>
    {!!issue && <CommandCaption localize ink="warn" size={11}>{issue}</CommandCaption>}
    {cooldown > 0 && <CommandCaption size={11}><LocalizedMessage message="Next support mission in {{v1}}" values={{v1: militaryTime(cooldown)}} /></CommandCaption>}
    <View style={styles.row}>
      <Btn3D label="Cancel" material="steel" size="sm" onPress={onClose} disabled={busy} />
      <Btn3D label={reinforcement ? 'Send reinforcements' : 'Send convoy'} material="teal" style={styles.grow} size="sm" disabled={busy || !!issue || !!plan.issue} onPress={() => {
        if (busy || plan.issue || supplyConvoyIssue(plan.account, target, jobs, army, cargo, Date.now() + offset, reinforcement)) return;
        void onAction('transport', { target_code: target.player_code, supplies: cargo, army, ...(reinforcement ? { mode: 'reinforce' } : {}),
          ...(account.campaign_version && generalChoice !== undefined ? { general_id: generalChoice } : {}) },
          reinforcement ? 'Reinforcements dispatched' : 'Supply convoy dispatched')
          .then(sent => { if (sent) onClose(); });
      }} />
    </View>
  </CommandPanel>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1, minWidth: 0 },
});
