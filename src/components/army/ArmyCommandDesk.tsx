import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { TROOP_CATALOG, COMBAT_CLASSES } from '../../data/troops';
import { ARMY_CAMPAIGNS } from '../../data/warlords';
import { DEFENSE_POSTURES, type DefensePosture } from '../../data/armyDoctrine';
import { HERO_BY_ID, MAX_ACTIVE_HEROES } from '../../data/heroes';
import { Bar3D, Btn3D, Caption, Divider3D, HeroPortrait, Icon3D, Label, Tabs3D, ValueSm } from '../ui3d';
import { useToast } from '../ui';
import { networkTroops } from '../../data/controlNetwork';
import { compositionTotal } from '../../data/combat';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";



type Destination = 'barracks' | 'hospital' | 'research' | 'heroes' | 'campaigns' | 'spy' | 'reports';

export function ArmyCommandDesk({ onOpen }: { onOpen: (destination: Destination) => void }) {
  const troops = useGameStore(s => s.troops);
  const training = useGameStore(s => s.trainingQueue);
  const hospital = useGameStore(s => s.hospital);
  const healing = useGameStore(s => s.activeHealing);
  const activeMarch = useGameStore(s => s.activeMarch);
  const additionalMarches = useGameStore(s => s.additionalMarches);
  const spies = useGameStore(s => s.spyMissions);
  const controlSites = useGameStore(s => s.controlSites);
  const controlConvoys = useGameStore(s => s.controlConvoys);
  const controlIntel = useGameStore(s => s.controlIntel);
  const commanders = useGameStore(s => s.activeHeroIds);
  const wins = useGameStore(s => s.armyCampaignWins);
  const posture = useGameStore(s => s.armyDefensePosture);
  const setPosture = useGameStore(s => s.setArmyDefensePosture);
  const supply = useGameStore(s => s.supplies);
  const production = useGameStore(s => s.suppliesPerSec);
  const upkeep = useGameStore(s => s.armyUpkeepPerSec);
  const toast = useToast();
  const now = useScreenNow(5_000);
  const marches = activeMarch ? [activeMarch, ...additionalMarches] : additionalMarches;
  const garrison = TROOP_CATALOG.reduce((sum, def) => sum + (troops[def.id] ?? 0), 0);
  const deployed = marches.reduce((sum, march) => sum + COMBAT_CLASSES.reduce((n, id) => n + march.army[id], 0), 0)
    + spies.reduce((sum, mission) => sum + mission.spies, 0)
    + compositionTotal(networkTroops(controlSites, controlConvoys)) + Number(!!controlIntel);
  const wounded = COMBAT_CLASSES.reduce((sum, id) => sum + hospital[id], 0);
  const net = production() - upkeep();
  const runway = net < 0 ? Math.floor(supply / -net / 60) : null;
  const completions = [...training.map(batch => ({ t: batch.completesAt, text: `${batch.count} ${batch.classId} ready` })),
    ...healing.map(batch => ({ t: batch.readyAt, text: `${batch.count} ${batch.classId} recovered` })),
    ...marches.map(march => ({ t: march.returnsAt, text: `${march.targetName} returns` })),
    ...spies.map(mission => ({ t: mission.returnsAt, text: `${mission.targetName} intel returns` }))]
    .sort((a, b) => a.t - b.t).slice(0, 3);
  const cleared = ARMY_CAMPAIGNS.filter(mission => wins[mission.id] > 0).length;

  return <View style={styles.desk}>
    <View style={styles.row}>
      <Icon3D name="shield" size={22} material="teal" />
      <ValueSm localize size={16}>Garrison Readiness</ValueSm>
    </View>
    <View style={styles.stats}>
      <Figure label="At home" value={garrison.toLocaleString()} />
      <Figure label="Deployed" value={deployed.toLocaleString()} />
      <Figure label="Awaiting care" value={wounded.toLocaleString()} />
    </View>
    <Caption localize size={11} ink={net < 0 ? 'warn' : 'good'}>
      {runway === null ? 'Supply production covers current upkeep' : <GameLocalizedMessage message={"Supply runway: {{v1}} min at current strength"} values={{v1: (runway)}} />}
    </Caption>
    <Label localize size={10}>HOME DEFENSE</Label>
    <Tabs3D tabs={Object.entries(DEFENSE_POSTURES).map(([key, rule]) => ({ key, label: rule.label }))}
      active={posture} material="teal" onChange={key => {
        if (setPosture(key as DefensePosture)) toast.show({ variant: 'success', title: `${DEFENSE_POSTURES[key as DefensePosture].label} defense`, subtitle: 'Home garrison updated' });
      }} />
    <Caption localize size={11}>
      {posture === 'fortified' ? '+20% defense / -10% attack / -10% initiative'
        : posture === 'mobile' ? '+10% attack / +15% initiative / -10% defense' : 'Standard attack, defense and initiative'}
    </Caption>
    <Divider3D horizontal />
    <View style={styles.row}>
      <Label localize size={10}><GameLocalizedMessage2 message={"COMMANDERS {{v1}}/{{v2}}"} values={{v1: (commanders.length), v2: (MAX_ACTIVE_HEROES)}} /></Label>
      <View style={styles.portraits}>
        {commanders.map(id => HERO_BY_ID[id] && <HeroPortrait key={id} hero={id} size={32} />)}
      </View>
    </View>
    <Caption size={11}>{commanders.map(id => HERO_BY_ID[id]?.name ?? id).join(' / ') || 'No commanders assigned'}</Caption>
    <View style={styles.actions}>
      <Btn3D label="Commanders" material="gold" size="sm" style={styles.action} onPress={() => onOpen('heroes')} />
      <Btn3D label="Research" material="purple" size="sm" style={styles.action} onPress={() => onOpen('research')} />
    </View>
    <Divider3D horizontal />
    <View style={styles.row}><Icon3D name="medal" size={20} material="gold" /><ValueSm localize size={15}>District Liberation</ValueSm></View>
    <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}}/{{v2}} chapters cleared"} values={{v1: (cleared), v2: (ARMY_CAMPAIGNS.length)}} /></Caption>
    <Bar3D value={cleared / ARMY_CAMPAIGNS.length} material="teal" height={10} />
    <View style={styles.actions}>
      <Btn3D label="Campaign" material="red" size="sm" style={styles.action} onPress={() => onOpen('campaigns')} />
      <Btn3D label="Intelligence" material="teal" size="sm" style={styles.action} onPress={() => onOpen('spy')} />
    </View>
    {completions.length > 0 && <>
      <Divider3D horizontal />
      <Label localize size={10}>IN THE PIPELINE</Label>
      {completions.map((item, i) => <View key={`${item.t}:${i}`} style={styles.pipeline}>
        <Caption size={11} containerStyle={styles.flex}>{item.text}</Caption>
        <ValueSm localize size={11}>{item.t <= now ? 'Resolving' : <GameLocalizedMessage message={"{{v1}} min"} values={{v1: (Math.ceil((item.t - now) / 60_000))}} />}</ValueSm>
      </View>)}
    </>}
  </View>;
}

function Figure({ label, value }: { label: string; value: string }) {
  return <View style={styles.flex}><Label localize size={9} numberOfLines={1}>{label}</Label>
    <ValueSm size={18} numberOfLines={1} adjustsFontSizeToFit>{value}</ValueSm></View>;
}

const styles = StyleSheet.create({
  desk: { gap: 10, paddingVertical: 14 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  stats: { flexDirection: 'row', gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { flex: 1, minWidth: 120 },
  portraits: { flexDirection: 'row', gap: 6 },
  pipeline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1, minWidth: 0 },
});
