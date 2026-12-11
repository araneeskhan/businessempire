import React, { memo, useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { requestFocus } from '../lib/navFocus';
import { fmt, fmtTime } from '../theme/tokens';
import { getPlayerLevel } from '../data/properties';
import { CREW_CATALOG } from '../data/crewMembers';
import { RISK_OPERATIONS, EVIDENCE_TASKS, CASE_THRESHOLD, caseWinChance, caseCharge, riskBudget, operationChance, operationRequirements, riskDeskOpen,
  OPERATION_EXTRACTION_MS, OPERATION_DECISION_MS, OPERATION_RECON_MS,
  type OperationApproach, type OperationId, type CasePlea } from '../data/riskDesk';
import type { RiskActionResult } from '../store/slices/riskDeskSlice';
import { Panel, Well, Btn3D, Tabs3D, T3D, Caption, Label, ValueSm, Bar3D, Icon3D, glyphOn } from './ui3d';
import { useToast } from './ui/Toast';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { AdvancedOptions } from './AdvancedOptions';
import { t } from '../i18n';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { toNumberSafe } from '../lib/num';



function useRiskFeedback() {
  const toast = useToast();
  return (result: RiskActionResult, title: string) => toast.show(result.ok
    ? { variant: 'success', title }
    : { variant: 'warning', title: result.reason });
}

function RiskMetrics({ items }: { items: Array<{ label: string; value: string; warning?: boolean }> }) {
  return <View style={s.metrics}>{items.map(item => <Well key={item.label} style={s.metric} contentStyle={s.metricContent}>
    <ValueSm size={16} ink={item.warning ? 'warn' : 'primary'} numberOfLines={1}>{item.value}</ValueSm>
    <Label localize size={9} align="center">{item.label}</Label>
  </Well>)}</View>;
}

export const RiskBrief = memo(function RiskBrief({ always = false }: { always?: boolean }) {
  const op = useGameStore(st => st.plannedOperation);
  const c = useGameStore(st => st.activeLegalCase);
  const exposure = useGameStore(st => st.caseExposure);
  const debt = useGameStore(st => st.legalDebt);
  const navigation = useNavigation<any>();
  const now = useScreenNow(5000);
  if (!always && !op && !c && debt <= 0 && exposure < 30) return null;
  const open = (legal: boolean) => {
    requestFocus({ tab: legal ? 'Legal' : 'Crime', focus: legal ? 'casework' : 'operations' });
    navigation.navigate(legal ? 'Legal' : 'Crime');
  };
  const due = c ? Math.max(0, c.deadlineAt - now) : 0;
  return <Panel padding={12} title="Risk & operations" headerTone={c || debt > 0 ? 'orange' : 'teal'}>
    <View style={s.head}><Icon3D name={c || debt > 0 ? 'legal' : 'spy'} size={26} material={c || debt > 0 ? 'orange' : 'teal'} />
      <View style={s.flex}><T3D localize variant="heading" size={14}>{c ? 'Legal response required' : debt > 0 ? 'Unpaid judgment' : op ? 'Operation in progress' : 'Evidence watch'}</T3D>
        <Caption localize size={11}>{c ? <GameLocalizedMessage message={"Filing closes in {{v1}}"} values={{v1: (fmtTime(due))}} /> : debt > 0 ? <GameLocalizedMessage message={"{{v1}} outstanding"} values={{v1: (fmt(debt))}} /> : op ? `${RISK_OPERATIONS.find(d => d.id === op.template)?.name} / ${op.phase}` : <GameLocalizedMessage message={"{{v1}} / {{v2}} evidence exposure"} values={{v1: (Math.round(exposure)), v2: (CASE_THRESHOLD)}} />}</Caption>
      </View>
    </View>
    <View style={s.buttons}>
      {(c || debt > 0 || !op) && <Btn3D label="Legal desk" size="sm" material="teal" style={s.flex} icon={<Icon3D name="legal" size={15} material={glyphOn('teal')} />} onPress={() => open(true)} />}
      {op && <Btn3D label={op.phase === 'decision' ? 'Decision due' : 'Operation'} size="sm" material={op.phase === 'decision' ? 'orange' : 'blue'} style={s.flex} icon={<Icon3D name="spy" size={15} material={glyphOn(op.phase === 'decision' ? 'orange' : 'blue')} />} onPress={() => open(false)} />}
    </View>
  </Panel>;
});

const RiskReports = memo(function RiskReports({ kind }: { kind: 'case' | 'operation' }) {
  const reports = useGameStore(st => st.riskReports);
  const entries = reports.filter(r => r.kind === kind).slice(0, 6);
  if (!entries.length) return null;
  return <View style={s.section}>
    <Label localize>Recent reports</Label>
    {entries.map(r => <Panel key={r.id} padding={12}>
      <View style={s.head}><Icon3D name={r.outcome === 'success' ? 'trophy' : 'warning'} size={18} material={r.outcome === 'success' ? 'green' : 'orange'} />
        <T3D localize variant="heading" size={13} style={s.flex}>{r.title}</T3D></View>
      <Caption localize size={11}>{r.detail}</Caption>
      <View style={s.between}><Caption size={10}>{new Date(r.at).toLocaleString()}</Caption>
        {r.cash !== 0 && <ValueSm size={11} ink={r.cash > 0 ? 'good' : 'bad'}>{r.cash > 0 ? '+' : '-'}{fmt(Math.abs(r.cash))}</ValueSm>}</View>
    </Panel>)}
  </View>;
});

/** `embedded`: rendered inside another screen's scroll (the Crime job list), so no ScrollView of its own. */
export function OperationBoard({ embedded = false }: { embedded?: boolean } = {}) {
  const now = useScreenNow(1000);
  const op = useGameStore(st => st.plannedOperation);
  const cooldown = useGameStore(st => st.operationCooldownAt);
  const hired = useGameStore(st => st.hiredCrew);
  const assigned = useGameStore(st => st.assignedCrew);
  const stats = useGameStore(st => st.crimeStats);
  const exposure = useGameStore(st => st.caseExposure);
  const energy = useGameStore(st => st.crimeEnergy);
  const deskOpen = useGameStore(st => riskDeskOpen(st.hqLevel, getPlayerLevel(st.xp)));
  const bustUntil = useGameStore(st => st.bustUntil);
  const debt = useGameStore(st => st.legalDebt);
  const heat = useGameStore(st => st.heat);
  const [approach, setApproach] = useState<OperationApproach>('patient');
  const [crew, setCrew] = useState<string[]>([]);
  const feedback = useRiskFeedback();
  const st = useGameStore.getState();
  const budget = riskBudget(toNumberSafe(st.incomePerSecond()));
  const selectedCrew = crew.filter(id => hired.includes(id) && !assigned[id]);
  const start = (id: OperationId) => feedback(st.startPlannedOperation(id, approach, selectedCrew), 'Reconnaissance started');
  const title = op ? RISK_OPERATIONS.find(d => d.id === op.template)?.name : undefined;
  const decision = op && (op.phase === 'decision' || op.phase === 'recon' && now >= op.stageEndsAt);
  const left = op ? Math.max(0, (decision ? op.decisionEndsAt : op.stageEndsAt) - now) : 0;
  const phaseProgress = op ? op.phase === 'extraction' ? 1 - left / OPERATION_EXTRACTION_MS : decision ? 1 - left / OPERATION_DECISION_MS : (now - op.startedAt) / (op.stageEndsAt - op.startedAt) : 0;
  const body = <>
    <Panel padding={14} title="Operations desk" headerTone="red">
      <Label localize>PLANNING / EXECUTION / CONSEQUENCES</Label>
      <RiskMetrics items={[{ label: 'Energy', value: String(Math.floor(energy)) }, { label: 'Exposure', value: `${Math.round(exposure)}/${CASE_THRESHOLD}`, warning: exposure >= 40 }, { label: 'Heat', value: `${Math.round(heat)}%`, warning: heat >= 60 }]} />
      <Caption localize size={11}>Every job spends clean cash and energy. Recovered funds are dirty; failed jobs still leave evidence.</Caption>
    </Panel>
    {op ? <Panel padding={14} title={title} headerTone={decision ? 'orange' : 'teal'}>
      <View style={s.between}><Label>{decision ? 'FIELD DECISION' : op.phase.toUpperCase()}</Label><ValueSm size={14} ink={decision ? 'warn' : 'soft'}>{fmtTime(left)}</ValueSm></View>
      <View style={s.stages}>{['RECON', 'DECISION', 'EXTRACTION'].map((stage, index) => <Label localize key={stage} size={9} ink={index === (op.phase === 'extraction' ? 2 : decision ? 1 : 0) ? 'good' : 'muted'} style={s.stage} align="center">{stage}</Label>)}</View>
      <Bar3D value={Math.max(0, Math.min(1, phaseProgress))} material={decision ? 'orange' : 'teal'} height={9} animate={false} />
      <RiskMetrics items={[{ label: 'Success', value: `${Math.round(op.chance * 100)}%` }, { label: 'At risk', value: fmt(op.budget) }, { label: 'Max haul', value: fmt(op.haul) }]} />
      <Caption size={11}>{op.crew.length ? `${op.crew.map(id => CREW_CATALOG.find(c => c.id === id)?.name).join(', ')} deployed.` : 'Solo operation.'} {decision ? 'Security has changed shifts. Commit to an extraction or withdraw.' : op.phase === 'extraction' ? `${op.choice === 'quiet' ? 'Quiet extraction' : 'Full extraction'} committed. Report follows at completion.` : 'Your team is assessing access and security.'}</Caption>
      {decision && <View style={s.section}>
        <Btn3D label="Quiet extraction" sublabel={`${fmt(op.haul * 0.65)} haul / half evidence / +6% success`} material="teal" size="md" fullWidth onPress={() => feedback(st.decidePlannedOperation('quiet'), 'Quiet extraction committed')} />
        <Btn3D label="Push the full haul" sublabel={`${fmt(op.haul)} haul / full evidence risk`} material="red" size="md" fullWidth onPress={() => feedback(st.decidePlannedOperation('push'), 'Full extraction committed')} />
      </View>}
      <Btn3D label="Withdraw crew" sublabel="Budget lost / no haul / limited evidence" material="slate" size="sm" fullWidth onPress={() => feedback(st.decidePlannedOperation('abort'), 'Crew withdrawn')} />
    </Panel> : <>
      {cooldown > now && <Well contentStyle={s.notice}><Icon3D name="clock" size={18} material="orange" /><Caption localize size={12}><GameLocalizedMessage2 message={"Team recovery: {{v1}}"} values={{v1: (fmtTime(cooldown - now))}} /></Caption></Well>}
      {debt > 0 && <RiskBrief always />}
      <View style={s.section}>
        <Label localize>Approach</Label>
        <Tabs3D tabs={[{ key: 'patient', label: 'Patient' }, { key: 'direct', label: 'Direct' }]} active={approach} onChange={key => setApproach(key as OperationApproach)} material="teal" />
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} reconnaissance. {{v2}}"} values={{v1: (fmtTime(OPERATION_RECON_MS[approach])), v2: (approach === 'patient' ? '+8% success before extraction.' : 'Faster entry, less preparation.')}} translateValues={["v2"]} /></Caption>
        <Label localize><GameLocalizedMessage2 message={"Available crew / {{v1}} of 2"} values={{v1: (selectedCrew.length)}} /></Label>
        <View style={s.crew}>{hired.filter(id => !assigned[id]).map(id => <Btn3D key={id} label={CREW_CATALOG.find(c => c.id === id)?.name ?? id} size="sm" material={selectedCrew.includes(id) ? 'green' : 'slate'}
          onPress={() => setCrew(previous => previous.includes(id) ? previous.filter(v => v !== id) : selectedCrew.length < 2 ? [...selectedCrew, id] : previous)} />)}</View>
        {!hired.filter(id => !assigned[id]).length && <Caption localize size={11}>No available crew. Solo entry remains possible.</Caption>}
      </View>
      {RISK_OPERATIONS.map(def => {
        const reason = operationRequirements(deskOpen, now, cooldown, bustUntil, energy, def.energy,
          stats[def.stat], def.required, st.money.gte(budget));
        return <Panel key={def.id} padding={14}>
        <View style={s.head}><Icon3D name="target" size={26} material="red" /><View style={s.flex}><T3D localize variant="heading" size={16}>{def.name}</T3D><Caption localize size={10}>{def.target}</Caption></View></View>
        <Caption localize size={12}>{def.detail}</Caption>
        <RiskMetrics items={[{ label: 'Budget', value: fmt(budget) }, { label: 'Max haul', value: fmt(budget * def.haul) }, { label: 'Energy', value: String(def.energy) }]} />
        <View style={s.between}><Caption size={11} ink={stats[def.stat] < def.required ? 'warn' : 'good'}>{def.stat.toUpperCase()} {stats[def.stat]} / {def.required}</Caption><Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}}% success / evidence +{{v2}}"} values={{v1: (Math.round(operationChance(def.id, approach, stats[def.stat], heat, selectedCrew) * 100)), v2: (def.exposure)}} /></Caption></View>
        <Btn3D label="Begin reconnaissance" sublabel={reason ?? undefined} size="md" material="red" fullWidth disabled={!!reason}
          onPress={() => start(def.id)} />
      </Panel>;
      })}
    </>}
    <RiskReports kind="operation" />
  </>;
  return embedded ? <View style={s.embedded}>{body}</View>
    : <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>{body}</ScrollView>;
}

export function CaseworkBoard() {
  const now = useScreenNow(1000);
  const c = useGameStore(st => st.activeLegalCase);
  const debt = useGameStore(st => st.legalDebt);
  const exposure = useGameStore(st => st.caseExposure);
  const money = useGameStore(st => st.money);
  const review = useGameStore(st => st.complianceReview);
  const cooldown = useGameStore(st => st.complianceCooldownAt);
  const suspicion = useGameStore(st => st.suspicionPoints);
  const authorityHold = useGameStore(st => st.authorityInvestigationEndsAt);
  const [pending, setPending] = useState<{ plea: CasePlea; caseId: string } | null>(null);
  const st = useGameStore.getState();
  const feedback = useRiskFeedback();
  const plea = (choice: CasePlea) => { if (c) setPending({ plea: choice, caseId: c.id }); };
  return <View style={s.flex}><ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
    <Panel padding={14}>
      <T3D localize variant="heading" size={18}>{c ? c.title : debt > 0 ? 'Outstanding judgment' : 'No open inquiry'}</T3D>
      <Caption localize size={12}>{c ? 'Choose how to respond before the filing deadline.' : debt > 0 ? 'Pay what you can from your cash balance.' : 'Crimes and crew jobs accumulate evidence. Heat reduction does not erase an existing dossier.'}</Caption>
      <RiskMetrics items={[{ label: 'Exposure', value: `${Math.round(exposure)}/${CASE_THRESHOLD}`, warning: exposure >= 40 }, { label: 'Judgment debt', value: fmt(debt), warning: debt > 0 }]} />
      <Bar3D value={exposure / CASE_THRESHOLD} material={exposure >= 40 ? 'orange' : 'teal'} height={10} />
      {debt > 0 && <>
        <Caption localize size={11}>Pay in installments to keep cash available for your businesses.</Caption>
        <View style={s.crew}>{[25, 50, 100].map(percent => {
          const payment = Math.min(debt, Math.max(0, toNumberSafe(money)) * percent / 100);
          return <Btn3D key={percent} label={percent === 100 ? 'Pay maximum' : t('Use {{v1}}% of cash', { v1: percent })}
            sublabel={fmt(payment)} material={percent === 100 ? 'orange' : 'paper'} size="sm" disabled={payment <= 0}
            onPress={() => feedback(st.payLegalDebt(payment), 'Judgment balance reduced')} />;
        })}</View>
      </>}
    </Panel>
    {c && <>
      <Well contentStyle={s.notice}><Icon3D name="clock" size={20} material="orange" /><View style={s.flex}><T3D localize variant="heading" size={14}><GameLocalizedMessage2 message={"Filing deadline / {{v1}}"} values={{v1: (fmtTime(c.deadlineAt - now))}} /></T3D><Caption localize size={11}><GameLocalizedMessage2 message={"Default judgment: {{v1}}. Unpaid charges become debt."} values={{v1: (fmt(caseCharge(c, 'default').amount))}} /></Caption></View></Well>
      <RiskMetrics items={[{ label: 'Evidence', value: `${Math.round(c.evidence)}%`, warning: true }, { label: 'Defense', value: `${c.defense}/60` }, { label: 'Win chance', value: `${Math.round(caseWinChance(c) * 100)}%` }]} />
      <Label localize>File your response</Label>
      <View style={s.section}>
        <Btn3D label="Negotiate settlement" sublabel={`${fmt(caseCharge(c, 'settle').amount)} guaranteed / trust +1`} material="blue" size="md" fullWidth disabled={!!c.preparation} onPress={() => plea('settle')} />
        <Btn3D label="Cooperate with investigators" sublabel={`${fmt(caseCharge(c, 'cooperate').amount)} / trust +6 / reputation -6`} material="teal" size="md" fullWidth disabled={!!c.preparation} onPress={() => plea('cooperate')} />
        <Btn3D label="Contest in court" sublabel={`${Math.round(caseWinChance(c) * 100)}% win / ${fmt(caseCharge({ ...c, roll: 1 }, 'contest').amount)} if lost`} material="orange" size="md" fullWidth disabled={!!c.preparation} onPress={() => plea('contest')} />
      </View>
      <AdvancedOptions title="Prepare evidence" initiallyOpen={!!c.preparation}>
      {EVIDENCE_TASKS.map(task => {
        const done = c.completed.includes(task.id); const busy = c.preparation?.task === task.id;
        const fee = Math.floor(c.liability / 4 * task.fee);
        return <Panel key={task.id} padding={12}>
          <View style={s.between}><T3D localize variant="heading" size={14}>{task.name}</T3D><ValueSm localize size={12} ink={done ? 'good' : 'soft'}>{done ? 'FILED' : `+${task.defense}`}</ValueSm></View>
          <Caption localize size={11}>{task.detail}</Caption>
          <Btn3D label={done ? 'Evidence filed' : busy ? 'Preparing evidence' : 'Commission review'} sublabel={busy ? `${fmtTime(c.preparation!.endsAt - now)} remaining` : `${fmt(fee)} / 45 seconds`} material={done ? 'green' : 'teal'} size="sm" fullWidth disabled={done || !!c.preparation} muted={money.lt(fee)} onPress={() => feedback(st.prepareCaseEvidence(task.id), 'Counsel commissioned')} />
        </Panel>;
      })}
      </AdvancedOptions>
    </>}
    <Panel padding={12} title="Compliance program" headerTone="teal">
      <Caption localize size={11}>A records review reduces queued exposure by 15 and suspicion by 12, and releases authority income holds. Filed case evidence and tax audits remain unchanged.</Caption>
      <Btn3D label={review ? 'Review in progress' : 'Commission records review'}
        sublabel={review ? `${fmtTime(review.endsAt - now)} remaining` : cooldown > now ? `Team available in ${fmtTime(cooldown - now)}` : `${fmt(riskBudget(toNumberSafe(st.incomePerSecond())) * 0.35)} / 2 minutes / trust +3`}
        material="teal" size="md" fullWidth disabled={!!review || cooldown > now} muted={exposure <= 0 && suspicion <= 0 && authorityHold <= now}
        onPress={() => feedback(st.startComplianceReview(), 'Compliance review commissioned')} />
    </Panel>
    <RiskReports kind="case" />
  </ScrollView>
    <ConfirmDialog visible={!!pending} title={pending?.plea === 'contest' ? 'File a court challenge?' : 'Accept this agreement?'}
      description={c && pending ? pending.plea === 'contest'
        ? `${Math.round(caseWinChance(c) * 100)}% chance of dismissal. A loss costs ${fmt(caseCharge({ ...c, roll: 1 }, 'contest').amount)}. Your filing is final; unpaid charges become debt.`
        : `${fmt(caseCharge(c, pending.plea).amount)} will be charged. ${pending.plea === 'cooperate' ? 'Trust +6; reputation -6.' : 'Trust +1.'} Unpaid charges become debt. The agreement is final.` : 'This inquiry is no longer open.'}
      confirmLabel="File response" variant="warning" onCancel={() => setPending(null)} onConfirm={() => {
        if (!pending) return;
        const current = useGameStore.getState();
        feedback(current.activeLegalCase?.id === pending.caseId ? current.resolveLegalCase(pending.plea) : { ok: false, reason: 'This inquiry has already closed' }, 'Legal response filed');
        setPending(null);
      }} />
  </View>;
}

export const RiskCareerPanel = memo(function RiskCareerPanel() {
  const career = useGameStore(st => st.riskCareer);
  // A record of nothing ("0/0 jobs won") reads as a failure, not an absence.
  if (career.operations === 0 && career.casesClosed === 0 && career.aborted === 0) return null;
  return <Panel padding={12} title="Operational record" headerTone="teal">
    <RiskMetrics items={[{ label: 'Jobs won', value: `${career.successful}/${career.operations}` }, { label: 'Cases won', value: `${career.casesWon}/${career.casesClosed}` }]} />
    <View style={s.between}><Caption localize size={11}><GameLocalizedMessage2 message={"Withdrawals: {{v1}}"} values={{v1: (career.aborted)}} /></Caption><Caption localize size={11}><GameLocalizedMessage2 message={"Legal costs: {{v1}}"} values={{v1: (fmt(career.legalCosts))}} /></Caption></View>
  </Panel>;
});

const s = StyleSheet.create({
  content: { padding: 12, paddingBottom: 36, gap: 12 },
  embedded: { gap: 12 },
  section: { gap: 10 }, head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 }, metrics: { flexDirection: 'row', gap: 8, marginVertical: 10 },
  metric: { flex: 1, minWidth: 0 }, metricContent: { minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 4, padding: 8 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 12 }, crew: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  notice: { padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  stages: { flexDirection: 'row', marginVertical: 12, gap: 8 }, stage: { flex: 1, minWidth: 0 },
});
