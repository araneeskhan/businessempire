import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowLeft, ChevronRight, HeartPulse, Shield, Swords } from 'lucide-react-native';
import { Surface3D } from '../ui3d';
import { useSkinTheme } from '../../theme/skinTheme';
import { t, useLanguage } from '../../i18n';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { armyRoster, MILITARY_UNIT_DETAILS, type TroopStateCounts } from '../../data/armyRoster';
import { WORLD_UNIT_RULES, WORLD_UNIT_SPEED, worldUnitsFor, type WorldAccount, type WorldJob, type WorldUnit } from '../../data/world';
import { attackMultiplier, defenseMultiplier, trainingQuote, WORLD_COMBAT_STATS, WORLD_UNIT_UNLOCK } from '../../data/worldMilitary';
import { WORLD_TERRAIN, worldTerrain } from '../../data/worldTactics';
import { WorldUnitPortrait } from '../world/WorldUnitPortrait';
import { ShowcaseCard } from '../ui3d/ShowcaseCard';
import { CommandButton, CommandCaption, CommandLabel, CommandTitle, CommandValue, useCommandPalette } from '../world/CommandUI';

const number = (n: number) => n.toLocaleString();
const states: { key: keyof TroopStateCounts; label: string }[] = [
  { key: 'ready', label: 'Ready' }, { key: 'marching', label: 'Deployed' }, { key: 'training', label: 'In training' },
  { key: 'wounded', label: 'Awaiting care' }, { key: 'healing', label: 'In treatment' },
];
const unitAccents: Record<WorldUnit, string> = { infantry:'#BDCB8C', armor:'#D6A46D', artillery:'#D89076',
  spy:'#B7ADC8', raider:'#D7B670', warden:'#8FC5B2' };
const counteredBy: Partial<Record<WorldUnit,WorldUnit>> = { infantry:'armor', armor:'artillery', artillery:'infantry', raider:'warden', warden:'artillery' };
export function ArmyRoster({ account, jobs, onSelect }: { account: WorldAccount; jobs: WorldJob[]; onSelect: (unit: WorldUnit) => void }) {
  const language = useLanguage();
  const theme = useSkinTheme(), palette = useCommandPalette();
  const roster = armyRoster(account, jobs);
  return <View style={s.section}>
    <View style={s.heading}><View style={s.flex}><CommandTitle localize size={18}>Army roster</CommandTitle>
      <CommandCaption size={11}>{number(account.power)} {t('Power')}</CommandCaption></View>
      <View style={s.total}><CommandValue size={22}>{number(roster.living)}</CommandValue><CommandLabel localize>Total living</CommandLabel></View>
    </View>
    <Surface3D material={theme.panel} radius={10} depth={3} grow={false} contentStyle={s.list}>
      {worldUnitsFor(account).map((unit, index) => {
        const counts = roster.units[unit], locked = account.barracks_level < WORLD_UNIT_UNLOCK[unit];
        const extra = [
          counts.marching ? `${number(counts.marching)} ${t('Deployed').toLowerCase()}` : '',
          counts.wounded + counts.healing ? `${number(counts.wounded + counts.healing)} ${t('Recovery').toLowerCase()}` : '',
          counts.training ? `${number(counts.training)} ${t('In training').toLowerCase()}` : '',
        ].filter(Boolean).join(' · ');
        return <Pressable key={unit} testID={`troop-card-${unit}`} accessibilityRole="button" accessibilityLabel={t('Inspect {{unit}}', { unit: t(WORLD_UNIT_RULES[unit].name) })}
          onPress={() => onSelect(unit)} style={({ pressed }) => [s.unitRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.border }, pressed && { opacity: 0.7 }]}>
          <View style={[s.portrait, { borderColor: unitAccents[unit] }, locked && s.locked]}><WorldUnitPortrait unit={unit} size={50} /></View>
          <View style={s.flex}>
            <CommandTitle localize size={15} numberOfLines={1}>{WORLD_UNIT_RULES[unit].name}</CommandTitle>
            <CommandCaption localize size={10} numberOfLines={1}>{locked
              ? <LocalizedMessage message="Unlocks at barracks level {{level}}" values={{ level: WORLD_UNIT_UNLOCK[unit] }} />
              : MILITARY_UNIT_DETAILS[unit].counter}</CommandCaption>
            {!!extra && <CommandCaption size={10} ink="muted" numberOfLines={1}>{extra}</CommandCaption>}
          </View>
          <View style={s.ready}><CommandValue size={18} ink={counts.ready ? 'good' : 'primary'}>{number(counts.ready)}</CommandValue>
            <CommandLabel localize size={9}>Ready</CommandLabel></View>
          <ChevronRight size={16} color={palette.soft} style={language.rtl ? { transform: [{ rotate: '180deg' }] } : undefined} />
        </Pressable>;
      })}
    </Surface3D>
  </View>;
}

export function ArmyUnitDetails({ unit, account, jobs, busy, onBack, onTrain, onHeal, onDevelop }: {
  unit: WorldUnit; account: WorldAccount; jobs: WorldJob[]; busy: boolean;
  onBack: () => void; onTrain: () => void; onHeal: () => void; onDevelop: () => void;
}) {
  const language = useLanguage(), theme = useSkinTheme(), palette = useCommandPalette();
  const rule = WORLD_UNIT_RULES[unit], detail = MILITARY_UNIT_DETAILS[unit], counts = armyRoster(account, jobs).units[unit];
  const locked = account.barracks_level < WORLD_UNIT_UNLOCK[unit], quote = trainingQuote(account, unit, 1);
  const defense = defenseMultiplier(account) * WORLD_TERRAIN[worldTerrain(account.x, account.y)].defense;
  return <View style={s.section}>
    <CommandButton label="Back to army" tone="secondary" icon={<ArrowLeft size={17} color={palette.soft} style={language.rtl ? { transform: [{ rotate: '180deg' }] } : undefined} />} onPress={onBack} />
    <View style={s.detailHero}><ShowcaseCard title={rule.name} subtitle={detail.role} art={<WorldUnitPortrait unit={unit} size={142}/>} accent={unitAccents[unit]} testID="troop-detail-card" />
      <CommandCaption localize size={12}>{detail.counter}</CommandCaption>
      {!!counteredBy[unit]&&<CommandCaption size={12}>{`${t('Weak against')}: ${t(WORLD_UNIT_RULES[counteredBy[unit]!].name)}`}</CommandCaption>}
      <CommandValue size={26}>{number(counts.living)}</CommandValue><CommandCaption localize>Total living</CommandCaption>
    </View>
    <CommandTitle localize size={16}>Troop states</CommandTitle>
    <Surface3D material={theme.well} radius={8} depth={0} grow={false} contentStyle={s.stateList}>
      {states.map(state => <View key={state.key} style={s.stateRow}>
        <CommandCaption localize>{state.label}</CommandCaption><CommandValue>{number(counts[state.key])}</CommandValue>
      </View>)}
    </Surface3D>
    <CommandTitle localize size={16}>Battle contribution</CommandTitle>
    <View style={s.stats}>
      <DetailStat icon={<Swords size={18} color={palette.bad} />} label="Attack before counters" value={unit === 'spy' ? '0'
        : ((account.campaign_version ? WORLD_COMBAT_STATS[unit].attack : rule.power) * attackMultiplier(account, 'balanced')).toFixed(2)} />
      <DetailStat icon={<Shield size={18} color={palette.blue} />} label="Home defense modifier" value={'x' + defense.toFixed(2)} />
      {!!account.campaign_version && unit !== 'spy' && <>
        <DetailStat label="Base defense" value={String(WORLD_COMBAT_STATS[unit].defense)} />
        <DetailStat label="Health" value={String(WORLD_COMBAT_STATS[unit].health)} />
      </>}
      <DetailStat label="Base power" value={String(rule.power)} />
      <DetailStat label="Loot capacity per survivor" value={String(detail.carry)} />
      {(account.army_expansion_version??0)>=5 && <DetailStat label="March speed" value={`${WORLD_UNIT_SPEED[unit]}%`} />}
    </View>
    <CommandCaption localize size={11}>{account.campaign_version && unit !== 'spy'
      ? 'Higher health means fewer casualties at the same battle pressure. Terrain, counters and walls change the outcome.'
      : 'Terrain and enemy formations change battle strength. Walls apply only when defending.'}</CommandCaption>
    {(account.army_expansion_version??0)>=5 && <CommandCaption localize size={11}>Infantry speed is 100%. A formation marches at the speed of its slowest troop type.</CommandCaption>}
    {unit === 'spy' && <CommandCaption localize size={11}>Operatives gather intelligence. They do not fight in the frontline or carry raid loot.</CommandCaption>}
    <CommandTitle localize size={16}>Recruitment</CommandTitle>
    <View style={s.stats}><DetailStat label="Credits per recruit" value={number(quote.credits)} />
      <DetailStat label="Seconds per recruit" value={String(quote.seconds)} /></View>
    <CommandCaption localize size={11}>Batch duration and cost are quoted before you confirm recruitment.</CommandCaption>
    {locked && <CommandCaption localize ink="warn"><LocalizedMessage message="Unlocks at barracks level {{level}}" values={{ level: WORLD_UNIT_UNLOCK[unit] }} /></CommandCaption>}
    <CommandButton label={locked ? 'Expand barracks' : 'Recruit troops'} disabled={busy} onPress={locked ? onDevelop : onTrain} />
    {counts.wounded > 0 && <CommandButton label="Treat wounded" tone="secondary" disabled={busy} icon={<HeartPulse size={18} color={palette.good} />} onPress={onHeal} />}
  </View>;
}

function DetailStat({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  const palette = useCommandPalette();
  return <View style={[s.detailStat, { borderColor: palette.border }]}>
    <View style={s.statValue}>{icon}<CommandValue size={19}>{value}</CommandValue></View><CommandCaption localize size={11}>{label}</CommandCaption>
  </View>;
}
const s = StyleSheet.create({
  section: { gap: 12, minWidth: 0 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 16 }, flex: { flex: 1, minWidth: 0 },
  total: { alignItems: 'flex-end', gap: 3, maxWidth: '36%' }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { width: '48%', flexGrow: 1, minWidth: 0 }, single: { width: '100%' }, fill: { flexGrow: 1 },
  cardBody: { padding: 12, gap: 7 }, art: { height: 96, alignItems: 'center', justifyContent: 'center' },
  name: { minHeight: 42 }, role: { minHeight: 30 }, readyRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  cardStates: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 9, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { paddingVertical: 2 }, unitRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  portrait: { width: 56, height: 56, borderRadius: 28, borderWidth: 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  locked: { opacity: 0.55 }, ready: { alignItems: 'flex-end', minWidth: 48 },
  smallStat: { flexGrow: 1, flexBasis: 50, minWidth: 0, gap: 3 }, cardFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4, minHeight: 36 },
  detailHero: { alignItems: 'center', gap: 7, paddingVertical: 12 }, stateList: { padding: 12, gap: 12 },
  stateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }, stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  detailStat: { width: '47%', flexGrow: 1, paddingVertical: 10, borderTopWidth: 1, gap: 6 }, statValue: { flexDirection: 'row', alignItems: 'center', gap: 7 },
});
