import { CREW_CATALOG } from './crewMembers';

export type OperationId = 'dock_manifest' | 'data_broker' | 'syndicate_vault';
export type OperationApproach = 'patient' | 'direct';
export type OperationChoice = 'quiet' | 'push' | 'abort';
export type EvidenceTask = 'records' | 'witness' | 'counsel';
export type CasePlea = 'settle' | 'cooperate' | 'contest';

export const RISK_OPERATIONS = [
  { id: 'dock_manifest', name: 'The missing manifest', target: 'Harbor logistics', detail: 'A disputed cargo ledger exposes a narrow window at the docks.', stat: 'agility', required: 3, energy: 25, haul: 3.2, exposure: 20, heat: 12 },
  { id: 'data_broker', name: 'The broker exchange', target: 'Financial district', detail: 'Intercept a private data exchange before its security team rotates.', stat: 'iq', required: 8, energy: 35, haul: 4.1, exposure: 28, heat: 18 },
  { id: 'syndicate_vault', name: 'The syndicate reserve', target: 'Private clearing house', detail: 'A coordinated entry with a larger haul and a much stronger evidence trail.', stat: 'strength', required: 15, energy: 45, haul: 5, exposure: 36, heat: 24 },
] as const;

export const EVIDENCE_TASKS: ReadonlyArray<{ id: EvidenceTask; name: string; detail: string; defense: number; fee: number }> = [
  { id: 'records', name: 'Reconcile records', detail: 'Trace the transactions and document the legitimate activity.', defense: 15, fee: 0.15 },
  { id: 'witness', name: 'Interview witnesses', detail: 'Challenge inconsistent accounts through independent counsel.', defense: 25, fee: 0.25 },
  { id: 'counsel', name: 'Prepare your defense', detail: 'Build a procedural challenge with your legal team.', defense: 20, fee: 0.2 },
];
export const OPERATION_COOLDOWN_MS = 20 * 60_000;
export const OPERATION_RECON_MS = { patient: 180_000, direct: 90_000 } as const;
export const OPERATION_DECISION_MS = 150_000;
export const OPERATION_EXTRACTION_MS = 90_000;
export const CASE_PREPARATION_MS = 45_000;
export const CASE_DEADLINE_MS = 24 * 60_000;
export const CASE_THRESHOLD = 60;

export interface PlannedOperation {
  id: string;
  template: OperationId;
  approach: OperationApproach;
  crew: string[];
  phase: 'recon' | 'decision' | 'extraction';
  startedAt: number;
  stageEndsAt: number;
  decisionEndsAt: number;
  choice: 'quiet' | 'push' | null;
  budget: number;
  haul: number;
  chance: number;
  roll: number;
  exposure: number;
  heat: number;
}
export interface LegalCase {
  id: string;
  title: string;
  openedAt: number;
  deadlineAt: number;
  evidence: number;
  defense: number;
  liability: number;
  roll: number;
  completed: EvidenceTask[];
  preparation: { task: EvidenceTask; endsAt: number } | null;
}
export interface RiskReport {
  id: string;
  kind: 'operation' | 'case';
  title: string;
  detail: string;
  at: number;
  outcome: 'success' | 'warning' | 'failure';
  cash: number;
}
export interface RiskCareer {
  operations: number;
  successful: number;
  aborted: number;
  casesClosed: number;
  casesWon: number;
  legalCosts: number;
}
export function freshRiskCareer(): RiskCareer {
  return { operations: 0, successful: 0, aborted: 0, casesClosed: 0, casesWon: 0, legalCosts: 0 };
}
export function riskBudget(incomePerSecond: number): number {
  // Snapshot a bounded five-minute operating budget, never current wallet size.
  return Math.floor(Math.min(1e15, Math.max(500, Number.isFinite(incomePerSecond) ? incomePerSecond * 300 : 500)));
}
/** Empire HQ level that opens planned operations (the one progression spine). */
export const RISK_DESK_HQ_LEVEL = 5;
/** LEGACY XP level that used to open them — still honoured so no save loses access. */
export const RISK_DESK_LEGACY_XP_LEVEL = 10;
export function riskDeskOpen(hqLevel: number, xpLevel: number) {
  return (hqLevel ?? 1) >= RISK_DESK_HQ_LEVEL || xpLevel >= RISK_DESK_LEGACY_XP_LEVEL;
}

export function operationRequirements(open: boolean, now: number, availableAt: number, bustedUntil: number,
  energy: number, neededEnergy: number, skill: number, neededSkill: number, canFund: boolean) {
  if (!open) return `Crime operations open at HQ level ${RISK_DESK_HQ_LEVEL}`;
  if (bustedUntil > now) return 'Available after police lockout';
  if (availableAt > now) return 'Your operations team is not available';
  if (skill < neededSkill) return 'Train the required skill to start';
  if (energy < neededEnergy) return 'Insufficient crime energy';
  if (!canFund) return 'Insufficient operating cash';
  return null;
}

export function caseWinChance(c: Pick<LegalCase, 'evidence' | 'defense'>): number {
  return Math.max(0.12, Math.min(0.85, 0.55 + c.defense * 0.006 - c.evidence * 0.004));
}
export function operationChance(id: OperationId, approach: OperationApproach, skill: number, heat: number, crew: string[]): number {
  const def = RISK_OPERATIONS.find(d => d.id === id);
  if (!def) return 0;
  const tier = id === 'dock_manifest' ? 'street' : id === 'data_broker' ? 'organized' : 'elite';
  const support = [...new Set(crew)].reduce((sum, id) => {
    const member = CREW_CATALOG.find(c => c.id === id);
    return sum + (member ? member.successBonus * (member.specialTiers.includes(tier) ? 2 : 1) : 0);
  }, 0);
  return Math.max(0.25, Math.min(0.88, 0.58 + Math.min(0.12, Math.max(0, skill - def.required) * 0.005) + Math.min(0.16, support) + (approach === 'patient' ? 0.08 : 0) - heat * 0.002));
}
export function caseCharge(c: LegalCase, plea: CasePlea | 'default'): { amount: number; won: boolean } {
  const won = plea === 'contest' && c.roll < caseWinChance(c);
  const multiplier = plea === 'settle' ? 0.65 : plea === 'cooperate' ? 0.45 : plea === 'default' ? 1.10 : won ? 0 : 1.10;
  return { amount: Math.floor(c.liability * multiplier), won };
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const nonnegative = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function isPlannedOperation(v: unknown): v is PlannedOperation {
  if (!record(v)) return false;
  return typeof v.id === 'string' && RISK_OPERATIONS.some(d => d.id === v.template)
    && (v.approach === 'patient' || v.approach === 'direct')
    && ['recon', 'decision', 'extraction'].includes(String(v.phase))
    && Array.isArray(v.crew) && v.crew.length <= 2 && new Set(v.crew).size === v.crew.length
    && v.crew.every(id => typeof id === 'string' && CREW_CATALOG.some(c => c.id === id))
    && ['startedAt', 'stageEndsAt', 'decisionEndsAt', 'budget', 'haul', 'chance', 'roll', 'exposure', 'heat'].every(k => nonnegative(v[k]))
    && (v.chance as number) <= 0.95 && (v.roll as number) < 1
    && (v.stageEndsAt as number) > (v.startedAt as number) && (v.decisionEndsAt as number) > (v.startedAt as number)
    && (v.phase === 'extraction' ? v.choice === 'quiet' || v.choice === 'push' : v.choice === null);
}
export function isLegalCase(v: unknown): v is LegalCase {
  if (!record(v)) return false;
  return typeof v.id === 'string' && typeof v.title === 'string'
    && ['openedAt', 'deadlineAt', 'evidence', 'defense', 'liability', 'roll'].every(k => nonnegative(v[k]))
    && (v.evidence as number) <= 100 && (v.defense as number) <= 60 && (v.roll as number) < 1
    && (v.deadlineAt as number) > (v.openedAt as number)
    && Array.isArray(v.completed) && v.completed.length <= 3 && new Set(v.completed).size === v.completed.length
    && v.completed.every(id => EVIDENCE_TASKS.some(t => t.id === id))
    && (v.preparation === null || record(v.preparation) && nonnegative(v.preparation.endsAt)
      && EVIDENCE_TASKS.some(t => t.id === (v.preparation as Record<string, unknown>).task)
      && !v.completed.includes(v.preparation.task));
}
export function normalizeRiskCareer(value: unknown): RiskCareer {
  const out = freshRiskCareer();
  if (record(value)) for (const key of Object.keys(out) as Array<keyof RiskCareer>) {
    if (nonnegative(value[key])) out[key] = value[key] as number;
  }
  return out;
}
