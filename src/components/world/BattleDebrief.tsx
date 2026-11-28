import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { ChevronLeft, ChevronRight, Flag, HeartPulse, Swords } from 'lucide-react-native';
import { Bar3D, Caption, IconBtn3D, Label, ValueSm, useInk } from '../ui3d';
import { battleDebrief, battleLossBreakdown } from '../../data/battleDebrief';
import { WORLD_UNIT_RULES, type WorldReport } from '../../data/world';
import { WORLD_GENERALS } from '../../data/worldGenerals';
import { t } from '../../i18n';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";



export function BattleDebrief({ report }: { report: WorldReport }) {
  const [step, setStep] = useState(0), ink = useInk(), data = battleDebrief(report);
  if (!data) return null;
  const Icon = step === 0 ? Flag : step === 1 ? Swords : HeartPulse;
  const maxPower = Math.max(1, data.attack, data.defense), losses = battleLossBreakdown(report);
  const noReturn = report.perspective === 'defender' ? 'Your surviving garrison remains at home.' : 'Survivors remain in transit or were not recorded in this report.';
  return <View style={s.body}>
    <View style={s.overview}>
      <ValueSm localize size={17}>{report.outcome}</ValueSm>
      <View style={s.row}><Stat label="ADMITTED" value={data.wounded}/><Stat label="LOST" value={data.killed}/><Stat label="RETURNED" value={data.returned ?? '—'}/></View>
      {data.returned===null&&<Caption localize size={10}>{noReturn}</Caption>}
      <Caption size={11}>{t('Loot')}: {report.loot.toLocaleString()}{report.loot_pending ? ` · ${t('pending')}` : ''}</Caption>
    </View>
    <View style={s.row}><Icon size={20} color={step === 2 ? ink.good : ink.warn} /><View style={s.flex}>
      <Label localize size={8}><GameLocalizedMessage2 message={"RECORDED DEBRIEF / {{v1}} OF 3"} values={{v1: (step + 1)}} /></Label><ValueSm localize size={15}>{['Formation', 'Engagement', 'Recovery'][step]}</ValueSm></View>
      <IconBtn3D size={32} material="steel" accessibilityLabel="Previous debrief stage" disabled={step === 0} icon={<ChevronLeft size={17} color="#FFFFFF" />} onPress={() => setStep(n => Math.max(0, n - 1))} />
      <IconBtn3D size={32} material="teal" accessibilityLabel="Next debrief stage" disabled={step === 2} icon={<ChevronRight size={17} color="#FFFFFF" />} onPress={() => setStep(n => Math.min(2, n + 1))} />
    </View>
    <View style={s.stage}>
      {step === 0 && <>{report.attacking_general_id&&WORLD_GENERALS[report.attacking_general_id]&&<Caption size={11}>{`${t('Attacking general')}: ${WORLD_GENERALS[report.attacking_general_id].name} · ${t('Rank')} ${report.attacking_general_rank??1}`}</Caption>}{data.factors.map(line => <Caption localize key={line} size={11}>{line}</Caption>)}
        {!data.factors.length && <Caption localize size={11}>This report includes final support values only.</Caption>}</>}
      {step === 1 && <><Caption size={11}>{report.kind === 'objective' ? 'Team support' : 'Attacking power'} / {data.attack}</Caption>
        <Bar3D value={data.attack / maxPower} material="blue" height={9} />
        <Caption size={11}>{report.kind === 'objective' ? 'Required support' : 'Defending power'} / {data.defense}</Caption>
        <Bar3D value={data.defense / maxPower} material="red" height={9} /><ValueSm localize size={12}>{data.summary}</ValueSm>
        {!!report.allied_defense_power && <Caption size={11}><GameLocalizedMessage
          message="Allied reinforcements added {{v1}} power before defense modifiers." values={{v1: report.allied_defense_power.toFixed(1)}} /></Caption>}</>}
      {step === 2 && <><View style={s.row}><Stat label="CASUALTIES" value={data.casualties} /><Stat label="ADMITTED" value={data.wounded} /><Stat label="LOST" value={data.killed} /></View>
        {losses.map(row => <View style={s.lossRow} key={row.unit}><Caption localize size={11} style={s.flex}>{WORLD_UNIT_RULES[row.unit].name}</Caption>
          <Caption size={10}>{`${t('Wounded')}: ${row.wounded ?? '—'} · ${t('Lost')}: ${row.lost ?? '—'}${row.returned !== null ? ` · ${t('Returned')}: ${row.returned}` : ''}`}</Caption></View>)}
        <Caption localize size={11}>{data.returned === null ? noReturn : <GameLocalizedMessage message={"{{v1}} troops returned to the ready roster."} values={{v1: (data.returned)}} />}</Caption>
        <Caption localize size={11}>{report.loot_pending ? 'Credits arrive with the returning formation.' : 'Recorded settlement is complete.'}</Caption></>}
    </View>
    <Caption localize size={10}>{data.advice}</Caption>
  </View>;
}
function Stat({ label, value }: { label: string; value: number | string }) { return <View style={s.flex}><Label localize size={8}>{label}</Label><ValueSm size={18}>{value}</ValueSm></View>; }
const s = StyleSheet.create({ body: { gap: 10, paddingVertical: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1, minWidth: 0 }, lossRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:8}, overview:{gap:8,padding:12,borderRadius:10,backgroundColor:'rgba(95,145,115,0.14)'},stage: { minHeight: 140, gap: 9, justifyContent: 'center' } });
