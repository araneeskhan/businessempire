import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { ChevronLeft, ChevronRight, Flag, HeartPulse, Swords } from 'lucide-react-native';
import { Bar3D, Caption, IconBtn3D, Label, ValueSm, useInk } from '../ui3d';
import { battleDebrief } from '../../data/battleDebrief';
import type { WorldReport } from '../../data/world';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";



export function BattleDebrief({ report }: { report: WorldReport }) {
  const [step, setStep] = useState(0), ink = useInk(), data = battleDebrief(report);
  if (!data) return null;
  const Icon = step === 0 ? Flag : step === 1 ? Swords : HeartPulse;
  const maxPower = Math.max(1, data.attack, data.defense);
  return <View style={s.body}>
    <View style={s.row}><Icon size={20} color={step === 2 ? ink.good : ink.warn} /><View style={s.flex}>
      <Label localize size={8}><GameLocalizedMessage2 message={"RECORDED DEBRIEF / {{v1}} OF 3"} values={{v1: (step + 1)}} /></Label><ValueSm localize size={15}>{['Formation', 'Engagement', 'Recovery'][step]}</ValueSm></View>
      <IconBtn3D size={32} material="steel" accessibilityLabel="Previous debrief stage" disabled={step === 0} icon={<ChevronLeft size={17} color="#FFFFFF" />} onPress={() => setStep(n => Math.max(0, n - 1))} />
      <IconBtn3D size={32} material="teal" accessibilityLabel="Next debrief stage" disabled={step === 2} icon={<ChevronRight size={17} color="#FFFFFF" />} onPress={() => setStep(n => Math.min(2, n + 1))} />
    </View>
    <View style={s.stage}>
      {step === 0 && <>{data.factors.map(line => <Caption localize key={line} size={11}>{line}</Caption>)}
        {!data.factors.length && <Caption localize size={11}>This report includes final support values only.</Caption>}</>}
      {step === 1 && <><Caption size={11}>{report.kind === 'objective' ? 'Team support' : 'Attacking power'} / {data.attack}</Caption>
        <Bar3D value={data.attack / maxPower} material="blue" height={9} />
        <Caption size={11}>{report.kind === 'objective' ? 'Required support' : 'Defending power'} / {data.defense}</Caption>
        <Bar3D value={data.defense / maxPower} material="red" height={9} /><ValueSm localize size={12}>{data.summary}</ValueSm></>}
      {step === 2 && <><View style={s.row}><Stat label="CASUALTIES" value={data.casualties} /><Stat label="ADMITTED" value={data.wounded} /><Stat label="LOST" value={data.killed} /></View>
        <Caption localize size={11}>{data.returned === null ? 'Survivors remain in transit or were not recorded in this report.' : <GameLocalizedMessage message={"{{v1}} troops returned to the ready roster."} values={{v1: (data.returned)}} />}</Caption>
        <Caption localize size={11}>{report.loot_pending ? 'Credits arrive with the returning formation.' : 'Recorded settlement is complete.'}</Caption></>}
    </View>
    <Caption localize size={10}>{data.advice}</Caption>
  </View>;
}
function Stat({ label, value }: { label: string; value: number }) { return <View style={s.flex}><Label localize size={8}>{label}</Label><ValueSm size={18}>{value}</ValueSm></View>; }
const s = StyleSheet.create({ body: { gap: 10, paddingVertical: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1, minWidth: 0 }, stage: { minHeight: 140, gap: 9, justifyContent: 'center' } });
