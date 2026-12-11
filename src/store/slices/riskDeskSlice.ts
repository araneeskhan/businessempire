import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import { getPlayerLevel } from '../../data/properties';
import { CREW_CATALOG } from '../../data/crewMembers';
import {
  RISK_OPERATIONS, EVIDENCE_TASKS, OPERATION_COOLDOWN_MS, CASE_DEADLINE_MS,
  OPERATION_RECON_MS, OPERATION_DECISION_MS, OPERATION_EXTRACTION_MS, CASE_PREPARATION_MS,
  CASE_THRESHOLD, riskBudget, caseCharge, freshRiskCareer, operationChance, operationRequirements, riskDeskOpen,
  type OperationId, type OperationApproach, type OperationChoice, type EvidenceTask,
  type CasePlea, type PlannedOperation, type LegalCase, type RiskReport, type RiskCareer,
} from '../../data/riskDesk';
import { toNumberSafe } from '../../lib/num';

export type RiskActionResult = { ok: true } | { ok: false; reason: string };
const fail = (reason: string): RiskActionResult => ({ ok: false, reason });
const ok: RiskActionResult = { ok: true };
const cap = (n: number) => Math.max(0, Math.min(100, n));

export interface RiskDeskSlice {
  plannedOperation: PlannedOperation | null;
  operationCooldownAt: number;
  caseExposure: number;
  activeLegalCase: LegalCase | null;
  legalDebt: number;
  riskReports: RiskReport[];
  riskCareer: RiskCareer;
  complianceReview: { endsAt: number; cost: number } | null;
  complianceCooldownAt: number;
  startComplianceReview: () => RiskActionResult;
  startPlannedOperation: (id: OperationId, approach: OperationApproach, crew: string[]) => RiskActionResult;
  decidePlannedOperation: (choice: OperationChoice) => RiskActionResult;
  recordCaseExposure: (amount: number) => void;
  prepareCaseEvidence: (id: EvidenceTask) => RiskActionResult;
  resolveLegalCase: (plea: CasePlea) => RiskActionResult;
  payLegalDebt: (amount?: number) => RiskActionResult;
  tickRiskDesk: () => void;
}

export const createRiskDeskSlice: StateCreator<GameState, [], [], RiskDeskSlice> = (set, get) => {
  const report = (entry: RiskReport) => {
    const s = get();
    set({ riskReports: [entry, ...s.riskReports].slice(0, 24), legalNotifications: [{
      id: entry.id, type: 'risk_report', title: entry.title, body: entry.detail,
      t: entry.at, read: false, severity: entry.outcome === 'success' ? 'success' as const : entry.outcome === 'failure' ? 'danger' as const : 'warning' as const,
    }, ...s.legalNotifications].slice(0, 30) });
  };
  const closeCase = (plea: CasePlea | 'default', now: number) => {
    const s = get();
    const c = s.activeLegalCase;
    if (!c) return;
    const { amount, won } = caseCharge(c, plea);
    const paid = Math.min(amount, Math.max(0, toNumberSafe(s.money)));
    set({
      activeLegalCase: null, money: s.money.subtract(paid), legalDebt: s.legalDebt + amount - paid,
      govTrust: cap(s.govTrust + (won ? 8 : plea === 'cooperate' ? 6 : plea === 'settle' ? 1 : -8)),
      reputation: cap(s.reputation - (plea === 'cooperate' ? 6 : plea === 'default' ? 8 : won ? 0 : 3)),
      riskCareer: { ...s.riskCareer, casesClosed: s.riskCareer.casesClosed + 1, casesWon: s.riskCareer.casesWon + Number(won), legalCosts: s.riskCareer.legalCosts + amount },
    });
    report({ id: `${c.id}_closed`, kind: 'case', at: now, title: won ? 'Case dismissed' : plea === 'default' ? 'Default judgment' : 'Case resolved',
      detail: won ? 'Your prepared defense prevailed. No judgment payment.' : `${plea === 'cooperate' ? 'Cooperation agreement' : plea === 'settle' ? 'Settlement agreement' : 'Judgment'}: $${amount.toLocaleString()}.${amount > paid ? ' Unpaid balance recorded as legal debt.' : ''}`,
      outcome: won ? 'success' : plea === 'default' ? 'failure' : 'warning', cash: -amount });
  };
  const endOperation = (abort: boolean, now: number) => {
    const s = get();
    const op = s.plannedOperation;
    if (!op) return;
    const success = !abort && op.roll < op.chance;
    const payout = success ? Math.floor(op.haul * (op.choice === 'quiet' ? 0.65 : 1)) : 0;
    const exposure = abort ? 4 : Math.round(op.exposure * (op.choice === 'quiet' ? 0.5 : 1) * (success ? 1 : 1.5));
    const def = RISK_OPERATIONS.find(d => d.id === op.template)!;
    set({ plannedOperation: null, operationCooldownAt: now + OPERATION_COOLDOWN_MS,
      dirtyMoney: s.dirtyMoney + payout, totalDirtyEarned: s.totalDirtyEarned + payout,
      totalCrimeEarnings: s.totalCrimeEarnings + payout, totalEarned: s.totalEarned.add(payout),
      heat: cap(s.heat + (abort ? 2 : op.heat * (op.choice === 'quiet' ? 0.5 : 1))),
      wantedLevel: Math.min(5, s.wantedLevel + (abort ? 0 : success ? 0.3 : 0.7)),
      infamy: s.infamy + (success ? 5 : 0),
      xp: s.xp + (success ? def.required * 10 : 0),
      riskCareer: { ...s.riskCareer, operations: s.riskCareer.operations + Number(!abort), successful: s.riskCareer.successful + Number(success), aborted: s.riskCareer.aborted + Number(abort) },
    });
    get().recordCaseExposure(exposure);
    report({ id: `${op.id}_closed`, kind: 'operation', at: now, title: `${def.name}: ${abort ? 'withdrawn' : success ? 'completed' : 'compromised'}`,
      detail: `${abort ? 'Crew withdrawn; operating budget spent.' : success ? `$${payout.toLocaleString()} recovered as dirty funds.` : 'Security intercepted the operation. No haul recovered.'} Evidence exposure +${exposure}.`,
      outcome: abort ? 'warning' : success ? 'success' : 'failure', cash: payout - op.budget });
  };
  return {
    plannedOperation: null, operationCooldownAt: 0, caseExposure: 0, activeLegalCase: null,
    legalDebt: 0, riskReports: [], riskCareer: freshRiskCareer(),
    complianceReview: null, complianceCooldownAt: 0,
    startComplianceReview: () => {
      get().tickTaxOffice();
      get().tickRiskDesk();
      const s = get(); const now = Date.now();
      if (s.complianceReview || s.complianceCooldownAt > now) return fail('Compliance team is not available');
      if (s.activeLegalCase?.preparation) return fail('Counsel is already preparing case evidence');
      if (s.taxPeriod?.review && !s.taxPeriod.review.completed) return fail('Counsel is reconciling the tax filing');
      if (s.caseExposure <= 0 && s.suspicionPoints <= 0 && s.authorityInvestigationEndsAt <= now) return fail('No outstanding records exposure to review');
      const cost = Math.floor(riskBudget(toNumberSafe(s.incomePerSecond())) * 0.35);
      if (s.money.lt(cost)) return fail('Insufficient cash for compliance review');
      set({ money: s.money.subtract(cost), complianceReview: { endsAt: now + 120_000, cost },
        riskCareer: { ...s.riskCareer, legalCosts: s.riskCareer.legalCosts + cost } });
      return ok;
    },
    startPlannedOperation: (id, approach, crew) => {
      get().tickRiskDesk();
      const s = get(); const now = Date.now();
      const def = RISK_OPERATIONS.find(d => d.id === id);
      if (!def || !['patient', 'direct'].includes(approach)) return fail('Unknown operation plan');
      if (s.plannedOperation) return fail('Your operations team is not available');
      const budget = riskBudget(toNumberSafe(s.incomePerSecond()));
      const reason = operationRequirements(riskDeskOpen(s.hqLevel, getPlayerLevel(s.xp)), now, s.operationCooldownAt, s.bustUntil,
        s.crimeEnergy, def.energy, s.crimeStats[def.stat], def.required, s.money.gte(budget));
      if (reason) return fail(reason);
      const selected = [...new Set(crew)];
      if (selected.length > 2 || selected.some(id => !s.hiredCrew.includes(id) || s.assignedCrew[id] || !CREW_CATALOG.some(c => c.id === id))) return fail('Choose up to two available crew members');
      const chance = operationChance(id, approach, s.crimeStats[def.stat], s.heat, selected);
      const recon = OPERATION_RECON_MS[approach];
      set({ money: s.money.subtract(budget), crimeEnergy: s.crimeEnergy - def.energy,
        lastEnergyRegen: s.crimeEnergy === s.crimeMaxEnergy ? now : s.lastEnergyRegen,
        plannedOperation: { id: `op_${now}`, template: id, approach, crew: selected, phase: 'recon',
          startedAt: now, stageEndsAt: now + recon, decisionEndsAt: now + recon + OPERATION_DECISION_MS,
          choice: null, budget, haul: Math.floor(budget * def.haul), chance, roll: Math.random(), exposure: def.exposure, heat: def.heat } });
      return ok;
    },
    decidePlannedOperation: choice => {
      get().tickRiskDesk();
      const op = get().plannedOperation; const now = Date.now();
      if (!op) return fail('No active operation');
      if (choice === 'abort') { endOperation(true, now); return ok; }
      if (op.phase !== 'decision' || !['quiet', 'push'].includes(choice)) return fail('The decision window is not open');
      set({ plannedOperation: { ...op, phase: 'extraction', choice, chance: Math.min(0.95, op.chance + (choice === 'quiet' ? 0.06 : 0)), stageEndsAt: now + OPERATION_EXTRACTION_MS } });
      return ok;
    },
    recordCaseExposure: amount => {
      if (!Number.isFinite(amount) || amount < 0) return;
      const s = get(); const now = Date.now();
      const exposure = cap(s.caseExposure + amount);
      if (s.activeLegalCase) { set({ caseExposure: exposure }); return; }
      if (exposure < CASE_THRESHOLD) { if (amount > 0) set({ caseExposure: exposure }); return; }
      const c: LegalCase = { id: `case_${now}_${s.riskCareer.casesClosed}`, title: s.storyArc?.kind === 'litigation' ? 'Procurement dispute inquiry' : s.activeSmugRoutes.length || s.heat >= 40 ? 'Cargo manifest investigation' : Object.keys(s.tenantLeases).length ? 'Property conduct inquiry' : 'Financial conduct inquiry', openedAt: now, deadlineAt: now + CASE_DEADLINE_MS,
        evidence: cap(exposure + s.wantedLevel * 4 + Math.floor((100 - s.deliveryReputation) / 10)), defense: 0, liability: riskBudget(toNumberSafe(s.incomePerSecond())) * 2,
        roll: Math.random(), completed: [], preparation: null };
      set({ activeLegalCase: c, caseExposure: exposure - CASE_THRESHOLD });
      report({ id: `${c.id}_opened`, kind: 'case', at: now, title: 'Inquiry opened', detail: 'An evidence trail has reached the legal desk. Prepare your response before the filing deadline.', outcome: 'warning', cash: 0 });
    },
    prepareCaseEvidence: id => {
      get().tickTaxOffice();
      get().tickRiskDesk();
      const s = get(); const c = s.activeLegalCase;
      const task = EVIDENCE_TASKS.find(t => t.id === id);
      if (!c || !task) return fail('No open case or unknown evidence task');
      if (s.complianceReview) return fail('Compliance counsel must finish their current review');
      if (s.taxPeriod?.review && !s.taxPeriod.review.completed) return fail('Counsel must finish the tax records review');
      if (c.preparation || c.completed.includes(id)) return fail('This task is complete or counsel is occupied');
      const fee = Math.floor(c.liability / 4 * task.fee);
      if (s.money.lt(fee)) return fail('Insufficient cash for counsel');
      if (Date.now() + CASE_PREPARATION_MS >= c.deadlineAt) return fail('Not enough time to complete this preparation');
      set({ money: s.money.subtract(fee), activeLegalCase: { ...c, preparation: { task: id, endsAt: Date.now() + CASE_PREPARATION_MS } },
        riskCareer: { ...s.riskCareer, legalCosts: s.riskCareer.legalCosts + fee } });
      return ok;
    },
    resolveLegalCase: plea => {
      get().tickRiskDesk();
      const c = get().activeLegalCase;
      if (!c || !['settle', 'cooperate', 'contest'].includes(plea)) return fail('Case is no longer open');
      if (c.preparation) return fail('Wait for your evidence preparation to finish');
      closeCase(plea, Date.now()); return ok;
    },
    payLegalDebt: amount => {
      const s = get();
      const requested = amount === undefined ? s.legalDebt : amount;
      if (!Number.isFinite(requested) || requested <= 0) return fail('Choose a positive payment');
      const payment = Math.min(requested, s.legalDebt, Math.max(0, toNumberSafe(s.money)));
      if (!(payment > 0)) return fail('No payable balance or insufficient cash');
      set({ money: s.money.subtract(payment), legalDebt: Math.max(0, s.legalDebt - payment) });
      return ok;
    },
    tickRiskDesk: () => {
      const now = Date.now(); const s = get();
      if (s.complianceReview && now >= s.complianceReview.endsAt) {
        const releaseHold = s.authorityInvestigationEndsAt > now;
        set({ complianceReview: null, complianceCooldownAt: s.complianceReview.endsAt + 30 * 60_000,
          caseExposure: Math.max(0, s.caseExposure - 15), suspicionPoints: Math.max(0, s.suspicionPoints - 12), govTrust: cap(s.govTrust + 3),
          ...(releaseHold ? { authorityInvestigationEndsAt: 0, nextAuthorityInvestigationAt: now + 60 * 60_000 } : {}) });
        report({ id: `compliance_${s.complianceReview.endsAt}`, kind: 'case', title: 'Compliance review completed',
          detail: `Records reconciled. Queued exposure -15, suspicion -12, trust +3.${releaseHold ? ' Authority income hold released.' : ''} Filed case evidence is unchanged.`,
          at: now, outcome: 'success', cash: -s.complianceReview.cost });
      }
      const c = s.activeLegalCase;
      if (c && now >= c.deadlineAt) closeCase('default', now);
      else if (c?.preparation && now >= c.preparation.endsAt) {
        const task = EVIDENCE_TASKS.find(t => t.id === c.preparation!.task);
        if (task) set({ activeLegalCase: { ...c, defense: c.defense + task.defense, completed: [...c.completed, task.id], preparation: null } });
      }
      const op = get().plannedOperation;
      if (op?.phase === 'recon' && now >= op.stageEndsAt) {
        if (now >= op.decisionEndsAt) endOperation(true, op.decisionEndsAt);
        else set({ plannedOperation: { ...op, phase: 'decision' } });
      } else if (op?.phase === 'decision' && now >= op.decisionEndsAt) endOperation(true, op.decisionEndsAt);
      else if (op?.phase === 'extraction' && now >= op.stageEndsAt) endOperation(false, op.stageEndsAt);
      // Never discard a second evidence trail when another case is open.
      if (!get().activeLegalCase && get().caseExposure >= CASE_THRESHOLD) get().recordCaseExposure(0);
    },
  };
};
