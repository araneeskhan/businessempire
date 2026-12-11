import React, { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Anchor, ArrowRight, Check, ChevronDown, ChevronUp, Clock3, Factory, Flag, Landmark, Megaphone, Package, Plane, ShieldAlert, TrainFront, Zap, Rocket } from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { PROJECT_OPPOSITION, type MegaProjectDef, type MegaProjectState } from '../../data/megaProjects';
import { commissionedPhases, projectConstruction, projectMaterialPlan, projectPerks } from '../../data/megaProjectPlanning';
import { FINISHED_GOODS, RAW_MATERIALS } from '../../data/industry';
import { fmt, fmtTime } from '../../theme/tokens';
import { ConfirmDialog, useToast } from '../ui';
import { DeskButton, DeskCaption, DeskLabel, DeskPanel, DeskProgress, DeskTabs, DeskTitle, DeskValue, useDeskPalette } from '../ui/ManagementUI';
import type { ProtestResponse } from '../../store/slices/megaProjectsSlice';
import { toNumberSafe } from '../../lib/num';

export type ProjectStatus = 'Available' | 'Building' | 'Blocked' | 'Ready' | 'Secured';
const projectIcons = { deepwater_cargo_port: Anchor, metro_airport_terminal: Plane, highspeed_maglev_rail: TrainFront, clean_energy_supergrid: Zap, orbital_launch_complex: Rocket };
const pct = (value: number) => Number(value.toFixed(1)) + '%';
interface CardProps {
  def: MegaProjectDef; status: ProjectStatus; expanded: boolean;
  onToggle: (id: string) => void; onOpenIndustry?: () => void;
}
export const MegaProjectCard = memo(function MegaProjectCard({ def, status, expanded, onToggle, onOpenIndustry }: CardProps) {
  const project = useGameStore(s => s.megaProjects[def.id]), palette = useDeskPalette();
  const phases = commissionedPhases(def, project), ProjectIcon = projectIcons[def.id as keyof typeof projectIcons] ?? Landmark;
  const totalCost = def.stages.reduce((sum, stage) => sum + stage.cashCost, 0);
  const totalTime = def.stages.reduce((sum, stage) => sum + stage.durationMs, 0);
  return <DeskPanel>
    <Pressable accessibilityRole="button" accessibilityLabel={'Review ' + def.name} accessibilityState={{ expanded }}
      onPress={() => onToggle(def.id)} style={s.heading}>
      <View style={[s.mark, { backgroundColor: palette.inset }]}><ProjectIcon size={24} color={status === 'Secured' ? palette.good : palette.blue} /></View>
      <View style={s.flex}><DeskTitle size={16}>{def.name}</DeskTitle><DeskCaption size={10}>{def.authority}</DeskCaption></View>
      {expanded ? <ChevronUp size={17} color={palette.soft} /> : <ChevronDown size={17} color={palette.soft} />}
    </Pressable>
    <View style={s.heading}><DeskLabel>{phases} / {def.stages.length} PHASES COMMISSIONED</DeskLabel>
      <DeskLabel ink={status === 'Blocked' ? 'warn' : status === 'Ready' || status === 'Secured' ? 'good' : 'soft'}>{status.toUpperCase()}</DeskLabel></View>
    <View style={s.phaseTrack}>{def.stages.map((stage, index) => <View key={stage.stageNumber} style={s.flex}>
      <DeskProgress value={index < phases ? 1 : 0} tone="blue" height={5} /></View>)}</View>
    {project?.status === 'constructing' && <ConstructionStatus def={def} project={project} />}
    <DeskCaption size={11}>Full concession / {def.perkSummary}</DeskCaption>
    {!expanded ? <View style={s.heading}><DeskCaption size={10}>{fmt(totalCost)} total capital / {fmtTime(totalTime)} base build time</DeskCaption>
      <DeskCaption size={10} ink="muted">Full-concession benefits</DeskCaption></View> :
      <ProjectDetail def={def} project={project} onOpenIndustry={onOpenIndustry} />}
  </DeskPanel>;
});
const ConstructionStatus = memo(function ConstructionStatus({ def, project }: { def: MegaProjectDef; project: MegaProjectState }) {
  const now = useScreenNow(1000), live = projectConstruction(def, project, now);
  return <View style={s.heading}><DeskCaption size={11} ink={live.paused ? 'warn' : live.ready ? 'good' : 'soft'}>
    {live.paused ? 'Construction paused / ' + fmtTime(live.waitMs) + ' blockade remaining' : live.ready ? 'Phase ready to commission' : !live.valid ? 'Construction record needs recovery' : fmtTime(live.remainingMs) + ' until phase completion'}
  </DeskCaption><DeskValue size={12}>{Math.round(live.progress * 100)}%</DeskValue></View>;
});
function ProjectDetail({ def, project, onOpenIndustry }: { def: MegaProjectDef; project?: MegaProjectState; onOpenIndustry?: () => void }) {
  const phases = commissionedPhases(def, project);
  const [phase, setPhase] = useState(Math.min(phases, def.stages.length - 1));
  useEffect(() => setPhase(Math.min(phases, def.stages.length - 1)), [phases, def.stages.length]);
  const perks = projectPerks(def, phases);
  return <View style={s.detail}>
    <DeskCaption size={11}>{def.desc}</DeskCaption>
    <View style={s.heading}><View style={s.flex}><DeskLabel>OPERATIONAL BENEFIT</DeskLabel></View><DeskLabel style={s.number}>ACTIVE</DeskLabel><DeskLabel style={s.number}>{phases < def.stages.length ? 'NEXT PHASE' : 'MAXIMUM'}</DeskLabel></View>
    {perks.map(perk => <View key={perk.key} style={s.heading}><DeskCaption size={11} style={s.flex}>{perk.name}</DeskCaption>
      <DeskValue size={12} ink={perk.active ? 'good' : 'muted'} style={s.number}>{perk.sign}{pct(perk.active)}</DeskValue>
      <DeskValue size={12} style={s.number}>{perk.sign}{pct(perk.next)}</DeskValue></View>)}
    <DeskTabs tabs={def.stages.map((stage, index) => ({ key: String(index), label: 'Phase ' + stage.stageNumber,
      icon: index < phases ? <Check size={13} color="#247B59" /> : undefined }))} active={String(phase)} onChange={key => setPhase(Number(key))} />
    <PhasePlan key={phase} def={def} project={project} phase={phase} onOpenIndustry={onOpenIndustry} />
  </View>;
}
function PhasePlan({ def, project, phase, onOpenIndustry }: { def: MegaProjectDef; project?: MegaProjectState; phase: number; onOpenIndustry?: () => void }) {
  const stage = def.stages[phase], phases = commissionedPhases(def, project), palette = useDeskPalette(), toast = useToast();
  const [award, setAward] = useState(false), [planning, setPlanning] = useState(false);
  const state = useGameStore(useShallow(s => ({ stock: s.warehouseStock, facilities: s.facilities, capacity: s.getWarehouseCapacity(),
    enoughCash: s.money.gte(stage.cashCost), cashGap: Math.max(0, stage.cashCost - toNumberSafe(s.money)) })));
  const plan = projectMaterialPlan(stage, state.stock, state.facilities), complete = phase < phases;
  const current = phase === phases, constructing = current && project?.status === 'constructing';
  const opposition = PROJECT_OPPOSITION[def.id]?.[stage.stageNumber], enough = state.enoughCash && plan.ready;
  const submit = () => {
    setAward(false);
    if ((useGameStore.getState().megaProjects[def.id]?.currentStage ?? 0) !== phase) {
      toast.show({ variant: 'warning', title: 'Project phase changed', subtitle: 'Review the current contract before awarding' }); return;
    }
    const result = useGameStore.getState().startProjectStage(def.id);
    toast.show(result.success ? { variant: 'success', title: 'Phase ' + stage.stageNumber + ' construction started', subtitle: fmt(stage.cashCost) + ' and materials committed' }
      : { variant: 'warning', title: 'Contract not awarded', subtitle: result.reason });
  };
  return <View style={s.detail}>
    <View style={s.heading}><View style={s.flex}><DeskTitle size={15}>{stage.name}</DeskTitle><DeskCaption size={11}>{stage.desc}</DeskCaption></View></View>
    <View style={s.heading}><DeskValue size={16}>{fmt(stage.cashCost)}</DeskValue><View style={s.row}><Clock3 size={13} color={palette.muted} /><DeskCaption size={11}>{fmtTime(stage.durationMs)} base construction</DeskCaption></View></View>
    {complete ? <View style={s.row}><Check size={18} color={palette.good} /><DeskValue size={13} ink="good">Phase commissioned / Benefits active</DeskValue></View> :
      constructing && project ? <ConstructionDesk def={def} project={project} /> : <>
        {!current && <DeskCaption size={11} ink="warn">Preview only / Commission earlier phases first</DeskCaption>}
        {current && !!state.cashGap && <DeskCaption size={11} ink="warn">{fmt(state.cashGap)} more construction capital needed</DeskCaption>}
        <DeskLabel>MATERIAL MANIFEST / WAREHOUSE AVAILABLE</DeskLabel>
        {plan.goods.map(good => <View key={good.goodId} style={[s.material, { borderColor: palette.border }]}>
          <View style={s.heading}><Package size={15} color={good.missing ? palette.warn : palette.good} /><View style={s.flex}><DeskValue size={12}>{good.name}</DeskValue></View>
            <DeskValue size={12} ink={good.missing ? 'warn' : 'good'}>{good.held.toLocaleString()} / {good.qty.toLocaleString()}</DeskValue></View>
          <DeskProgress value={good.held / good.qty} height={4} tone={good.missing ? 'blue' : 'good'} />
          <DeskCaption size={10}>{good.missing ? good.missing.toLocaleString() + ' units missing / ' + good.factory.name : 'Allocation ready'}</DeskCaption>
          {planning && good.missing > 0 && <>
            <DeskCaption size={10} ink={!good.facility || !good.retains || !good.facility.active ? 'warn' : 'soft'}>
              {!good.facility ? 'Commission factory / Tycoon level ' + good.factory.unlockLevel : !good.facility.active ? 'Production paused' : !good.retains ? 'Switch to a goods-retaining output route' : 'Retaining output / Level ' + good.facility.level}
            </DeskCaption>
            <DeskCaption size={10}>{good.batches} base batches / {fmtTime(good.productionMs)} production time</DeskCaption>
            <DeskCaption size={10}>{good.inputUnits} {RAW_MATERIALS[good.factory.inputMaterial].name} consumed / {fmt(good.inputCost)} base input cost</DeskCaption>
          </>}
        </View>)}
        {plan.requiredPallets > state.capacity && <DeskCaption size={11} ink="warn">Phase manifest needs {plan.requiredPallets.toLocaleString()} pallets together. Current warehouse capacity is {state.capacity.toLocaleString()}.</DeskCaption>}
        {plan.missingUnits > 0 && <View style={s.actions}>
          <DeskButton label={planning ? 'Hide production plan' : 'Production plan'} tone="secondary" icon={<Factory size={14} color={palette.blue} />} onPress={() => setPlanning(open => !open)} style={s.action} />
          {onOpenIndustry && <DeskButton label="Heavy Industry" tone="secondary" icon={<ArrowRight size={14} color={palette.soft} />} onPress={onOpenIndustry} style={s.action} />}
        </View>}
        {opposition && <View style={[s.risk, { borderColor: palette.border }]}><View style={s.row}><ShieldAlert size={16} color={palette.warn} /><DeskLabel ink="warn">SCHEDULE RISK / {opposition.title.toUpperCase()}</DeskLabel></View>
          <DeskCaption size={11}>{opposition.desc}</DeskCaption><DeskCaption size={10}>At {Math.round(opposition.triggerPct * 100)}% progress / Up to {fmtTime(opposition.delayMs)} delay. Early settlement {fmt(opposition.prCost)} or {opposition.pacCost} political capital.</DeskCaption></View>}
        {current && <DeskButton label={'Award phase ' + stage.stageNumber} disabled={!enough} icon={<Flag size={15} color="#FFFFFF" />} onPress={() => setAward(true)} />}
        {current && !enough && <DeskCaption size={10} ink="muted">Capital and all manifest goods are committed together.</DeskCaption>}
      </>}
    <ConfirmDialog visible={award} variant="warning" title={'Award phase ' + stage.stageNumber + '?'} confirmLabel="Award contract" onCancel={() => setAward(false)} onConfirm={submit}
      description={fmt(stage.cashCost) + ' plus ' + stage.goods.map(req => req.qty + ' ' + FINISHED_GOODS[req.goodId].name).join(', ') + ' will be consumed. Construction takes ' + fmtTime(stage.durationMs) + ' before possible blockades. This award is not refundable.'} />
  </View>;
}
function ConstructionDesk({ def, project }: { def: MegaProjectDef; project: MegaProjectState }) {
  const now = useScreenNow(1000), live = projectConstruction(def, project, now), toast = useToast(), palette = useDeskPalette();
  return <View style={s.detail}>
    <View style={s.heading}><DeskLabel>PHASE CONSTRUCTION</DeskLabel><DeskValue size={15}>{Math.round(live.progress * 100)}%</DeskValue></View>
    <DeskProgress value={live.progress} tone={live.paused ? 'warn' : 'blue'} />
    <DeskCaption size={11}>Contract capital and materials are already committed.</DeskCaption>
    {live.paused ? <ProtestDesk def={def} project={project} waitMs={live.waitMs} /> :
      <><DeskCaption size={12} ink={live.ready ? 'good' : 'soft'}>{!live.valid ? 'Invalid schedule / Commissioning unavailable' : live.ready ? 'Construction complete / Awaiting commissioning' : fmtTime(live.remainingMs) + ' remaining'}</DeskCaption>
        <DeskButton label="Commission phase" disabled={!live.ready} icon={<Check size={16} color="#FFFFFF" />} onPress={() => {
          const ok = useGameStore.getState().claimCompletedStage(def.id);
          toast.show(ok ? { variant: 'success', title: project.currentStage + 1 === def.stages.length ? 'Concession secured' : 'Phase commissioned', subtitle: 'Operational benefits updated across your empire' }
            : { variant: 'warning', title: 'Phase not ready', subtitle: 'Review the construction schedule and any blockade' });
        }} /></>}
    {live.paused && <View style={s.row}><Clock3 size={14} color={palette.warn} /><DeskCaption size={11} ink="warn">Phase progress is frozen until access resumes.</DeskCaption></View>}
  </View>;
}
function ProtestDesk({ def, project, waitMs }: { def: MegaProjectDef; project: MegaProjectState; waitMs: number }) {
  const opposition = PROJECT_OPPOSITION[def.id]?.[project.currentStage + 1], palette = useDeskPalette(), toast = useToast();
  const [response, setResponse] = useState<Exclude<ProtestResponse, 'ignore'> | null>(null);
  const state = useGameStore(useShallow(s => ({ canPay: s.money.gte(opposition?.prCost ?? Infinity), capital: s.politicalCapital, heat: s.heat })));
  if (!opposition) return null;
  const description = response === 'pr' ? fmt(opposition.prCost) + ' clean cash will fund a community settlement.'
    : response === 'pac' ? opposition.pacCost + ' political capital will fund mediation.'
      : '+' + opposition.heatCost + ' heat and legal case exposure. High heat can trigger wider enforcement.';
  return <View style={[s.risk, { borderColor: palette.warn }]}>
    <View style={s.row}><ShieldAlert size={18} color={palette.warn} /><DeskTitle size={14}>{opposition.title}</DeskTitle></View>
    <DeskCaption size={11}>{opposition.desc}</DeskCaption><DeskCaption size={11}>Resumes automatically in {fmtTime(waitMs)}. Waiting is free; lost construction time is not recovered.</DeskCaption>
    <DeskCaption size={10}>Political capital {state.capital} / Heat {Math.round(state.heat)} of 100</DeskCaption>
    <View style={s.responses}>
      <DeskButton label={'Community settlement / ' + fmt(opposition.prCost)} tone="secondary" disabled={!state.canPay} icon={<Megaphone size={14} color={palette.blue} />} onPress={() => setResponse('pr')} />
      <DeskButton label={'Political mediation / ' + opposition.pacCost + ' capital'} tone="secondary" disabled={state.capital < opposition.pacCost} icon={<Landmark size={14} color={palette.soft} />} onPress={() => setResponse('pac')} />
      <DeskButton label={'Force access / +' + opposition.heatCost + ' heat'} tone="gold" disabled={state.heat + opposition.heatCost > 100} icon={<ShieldAlert size={14} color="#FFFFFF" />} onPress={() => setResponse('heat')} />
    </View>
    <ConfirmDialog visible={!!response} variant="warning" title="Resume construction?" confirmLabel="Confirm response" description={description + ' The phase resumes now, preserving time already spent on hold.'}
      onCancel={() => setResponse(null)} onConfirm={() => {
        const choice = response; setResponse(null);
        const s = useGameStore.getState(), samePhase = s.megaProjects[def.id]?.currentStage === project.currentStage;
        const ok = !!choice && samePhase && s.resolveProtest(def.id, choice);
        toast.show(ok ? { variant: 'success', title: 'Construction access restored', subtitle: 'Schedule updated / Phase work resumed' }
          : { variant: 'warning', title: 'Response not applied', subtitle: 'Funds, political capital or blockade status changed' });
      }} />
  </View>;
}
const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  mark: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 6 },
  phaseTrack: { flexDirection: 'row', gap: 5 }, detail: { gap: 12 }, number: { width: 66, textAlign: 'right' },
  material: { gap: 7, paddingVertical: 10, borderTopWidth: 1 }, risk: { borderLeftWidth: 3, paddingLeft: 12, gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, action: { flexGrow: 1, flexBasis: 125 }, responses: { gap: 8 },
});
