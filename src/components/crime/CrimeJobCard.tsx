import React, { memo, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { TIER_LABEL, type CrimeDef } from '../../data/crimes';
import { getItemById } from '../../data/crimeItems';
import { type planCrime } from '../../data/crimePlanning';
import { fmt } from '../../theme/tokens';
import { Panel, Slot3D, Icon3D, Value, ValueSm, Caption, Label, Bar3D, Btn3D, useInk, type MaterialName, type GlyphName } from '../ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";


type Plan = ReturnType<typeof planCrime>;
const TONE: Record<CrimeDef['tier'], MaterialName> = { petty: 'steel', street: 'gold', organized: 'red', elite: 'purple' };
const GLYPH: Record<CrimeDef['primaryStat'], GlyphName> = { strength: 'fist', iq: 'brain', agility: 'bolt', charisma: 'speech', mixed: 'star' };
const range = (min: number, max: number) => `${fmt(min)} - ${fmt(max)}`;

function BriefRow({ label, value, danger = false }: { label: string; value: string; danger?: boolean }) {
  return <View style={s.briefRow}>
    <Caption localize size={11} containerStyle={s.flex}>{label}</Caption>
    <ValueSm size={12} ink={danger ? 'bad' : 'primary'} containerStyle={s.briefValue}>{value}</ValueSm>
  </View>;
}

export const CrimeJobCard = memo(function CrimeJobCard({ crime, plan, onAttempt, onPrepare, recommended = false }: {
  crime: CrimeDef; plan: Plan; onAttempt: () => void; onPrepare: (target: 'overview' | 'training') => void; recommended?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const ink = useInk();
  const tone = TONE[crime.tier];
  const rateTone = plan.successRate >= 0.6 ? 'green' : plan.successRate >= 0.35 ? 'gold' : 'red';
  const cleanMin = plan.payoutMin - Math.floor(plan.payoutMin * crime.dirtyMoneyRatio);
  const cleanMax = plan.payoutMax - Math.floor(plan.payoutMax * crime.dirtyMoneyRatio);
  return <Panel padding={12} radius={8} headerTone={recommended ? 'teal' : tone}>
    <View style={s.header}>
      <Slot3D size={46} material={tone} image={crime.image}
        icon={<Icon3D name={GLYPH[crime.primaryStat]} size={23} material="paper" flat />} />
      <View style={s.flex}>
        <Label localize size={9} ink={recommended ? 'good' : 'muted'}>{recommended ? 'BEST FIT' : TIER_LABEL[crime.tier].toUpperCase()}</Label>
        <Value localize size={16} stroke={0}>{crime.name}</Value>
      </View>
      <View style={s.odds}>
        <Value size={19} ink={plan.successRate >= 0.6 ? 'good' : 'warn'} stroke={0}>{Math.round(plan.successRate * 100)}%</Value>
        <Label localize size={8}>SUCCESS</Label>
      </View>
    </View>
    <Bar3D value={plan.successRate} material={rateTone} height={5} style={s.bar} />
    <View style={s.metrics}>
      <ValueSm size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit containerStyle={s.payout}>{range(plan.payoutMin, plan.payoutMax)}</ValueSm>
      <View style={s.energy}>
        <Icon3D name="bolt" material="gold" size={14} flat />
        <ValueSm size={13}>{crime.energyCost}</ValueSm>
        <Caption localize size={10}>energy</Caption>
      </View>
    </View>
    <View style={s.metrics}>
      <Caption localize size={11}><GameLocalizedMessage message={"Success: +{{v1}} heat / +{{v2}} XP"} values={{v1: (plan.heatGain.toFixed(1)), v2: (crime.xpGain)}} /></Caption>
      <Caption localize size={11} ink={plan.arrestChance >= 0.25 ? 'bad' : 'muted'}><GameLocalizedMessage message={"{{v1}}% arrest risk"} values={{v1: (Math.round(plan.arrestChance * 100))}} /></Caption>
    </View>
    {expanded && <View style={s.brief}>
    <Caption localize size={12}>{crime.description}</Caption>
      <BriefRow label="HQ level needed" value={`${crime.minHQLevel}`} />
      <BriefRow label="Skills needed" value={`STR ${crime.minStrength} / IQ ${crime.minIQ} / AGI ${crime.minAgility} / CHA ${crime.minCharisma}`} />
      <BriefRow label="Energy capacity needed" value={`${crime.energyCost}`} />
      <BriefRow label="Clean cash" value={range(cleanMin, cleanMax)} />
      <BriefRow label="Dirty money" value={`${Math.round(crime.dirtyMoneyRatio * 100)}% of payout`} />
      <BriefRow label="Payout bonuses" value={`x${plan.payoutMult.toFixed(2)}`} />
      {plan.hqScale > 1 && <BriefRow label="HQ level pay" value={`x${plan.hqScale}`} />}
      <BriefRow label="Crew backing you" value={`${plan.validCrew.length}`} />
      <BriefRow label="Police intel" value={plan.intel === 0 ? 'No penalty' : `-${Math.round(Math.min(0.36, plan.intel * 0.06) * 100)} pts`} danger={plan.intel > 0} />
      <BriefRow label="Wanted penalty" value={`-${Math.round(plan.wantedPenalty * 100)} pts`} danger={plan.wantedPenalty > 0} />
      <BriefRow label="Fine if arrested" value={fmt(plan.arrestFine)} danger />
      <BriefRow label="Dirty cash seized" value={fmt(plan.dirtySeized)} danger />
      <BriefRow label="If you escape a failed job" value={fmt(plan.escapeCost)} danger />
      <BriefRow label="Custody" value={`${plan.cooldownMin} - ${plan.cooldownMax} min`} />
      <BriefRow label="Expected net / attempt" value={fmt(plan.expectedNet)} danger={plan.expectedNet < 0} />
      <Caption localize size={10}>Net estimate includes fines and seizures; excludes loot, witnesses and laundering fees.</Caption>
      {crime.lootTable.length > 0 && <View style={s.loot}>
        <Label localize size={9}>POSSIBLE LOOT</Label>
        {crime.lootTable.map(item => <BriefRow key={item.itemId} label={getItemById(item.itemId)?.name ?? item.itemId}
          value={`${Math.round(item.chance * 100)}%`} />)}
      </View>}
    </View>}
    {plan.blockedReason ? <View style={s.blocked}>
      <Caption size={11} ink="warn">{plan.blockedReason}{!plan.levelLocked && !plan.missingStats.length && plan.energyWaitMs > 0 ? ` / ~${Math.ceil(plan.energyWaitMs / 60_000)}m recovery` : ''}</Caption>
      {!plan.levelLocked && <Btn3D label={plan.missingStats.length ? 'Train skills' : plan.capacityShortfall > 0 ? 'Expand capacity' : 'Recovery'}
        accessibilityLabel={`Prepare for ${crime.name}`} material="blue" size="sm"
        onPress={() => onPrepare(plan.missingStats.length ? 'training' : 'overview')} />}
    </View> : null}
    {/* The brief toggle and the Run button share one footer row (UI redesign). */}
    <View style={s.footer}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${expanded ? 'Hide' : 'Show'} brief for ${crime.name}`}
      accessibilityState={{ expanded }} onPress={() => setExpanded(v => !v)} style={s.disclosure}>
      <Caption localize size={12} ink="primary">Job brief</Caption>
      {expanded ? <ChevronUp size={16} color={ink.primary} /> : <ChevronDown size={16} color={ink.primary} />}
    </Pressable>
      {!plan.blockedReason && <Btn3D label="Run job" accessibilityLabel={`Run ${crime.name}`} material="green" size="sm"
        icon={<Icon3D name="crime" material="paper" size={15} flat />} onPress={onAttempt} haptic="heavy" style={s.run} />}
    </View>
  </Panel>;
});

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  odds: { width: 58, alignItems: 'flex-end' }, bar: { marginVertical: 8 },
  metrics: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 6 },
  payout: { flex: 1, minWidth: 120 }, energy: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  disclosure: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 2 },
  run: { minWidth: 128 },
  brief: { gap: 7, paddingVertical: 8 }, briefRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  briefValue: { maxWidth: '55%', alignItems: 'flex-end' }, loot: { marginTop: 6, gap: 6 },
  blocked: { gap: 8, paddingTop: 4, alignItems: 'flex-start' },
});
