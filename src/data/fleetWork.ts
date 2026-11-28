import { FLEET_CATALOG, FLEET_SUB_UPGRADES, type FleetCategory, type FleetDef } from './transportation';
import { ADVISOR_CATALOG } from './advisors';
import { RESEARCH_CATALOG } from './research';
import { researchStrength } from './researchProgress';

interface FleetWorkBase {
  id: string;
  fleetId: string;
  startedAt: number;
  completesAt: number;
  cost: number;
  adRushed?: boolean;
}

export function workshopCreditUsed(durationMs: number, credit: number) {
  return Math.min(Math.max(0, credit), Math.max(0, durationMs - 15_000));
}

export function applyWorkshopCredit<T extends FleetUpgradeJob>(job: T, credit: number): { job: T; remaining: number } {
  const used = workshopCreditUsed(job.completesAt - job.startedAt, credit);
  return { job: used ? { ...job, completesAt: job.completesAt - used, adRushed: true } : job, remaining: credit - used };
}

export type FleetUpgradeJob = FleetWorkBase & (
  { kind: 'level'; fromLevel: number; toLevel: number }
  | { kind: 'equipment'; upgradeId: string }
);
export type FleetUpgradeReport = FleetUpgradeJob & { at: number };
export const MAX_FLEET_WORK_REPORTS = 20;
const MAX_FLEET_WORK_MS = 10 * 60_000;
const FLEET_BY_ID = new Map(FLEET_CATALOG.map(fleet => [fleet.id, fleet]));
const BASE_UPGRADE_SECONDS: Record<string, number> = {
  taxi: 30, rideshare: 35, delivery: 45, longhaultrucks: 60,
  commuter_rail: 75, freight_rail: 100, highspeed_rail: 120,
  ferry: 90, cargo_ship: 120, supertanker: 180,
  charter: 100, airline: 150, cargo_airline: 180,
};
const CATEGORY_SECONDS: Record<FleetCategory, number> = { road: 45, rail: 100, sea: 120, air: 150 };
const TEST_STAGES: Record<FleetCategory, string> = {
  road: 'Road testing...', rail: 'Track testing...', sea: 'Sea trials...', air: 'Flight checks...',
};

export function fleetUpgradeDurationMs(fleet: FleetDef, currentLevel: number, count: number, kind: FleetUpgradeJob['kind'] = 'level'): number {
  const base = BASE_UPGRADE_SECONDS[fleet.id] ?? CATEGORY_SECONDS[fleet.category];
  const level = Number.isFinite(currentLevel) ? Math.floor(currentLevel) : 0;
  const units = Number.isFinite(count) ? Math.max(1, count) : 1;
  const levelFactor = 1 + Math.max(0, Math.min(fleet.maxLevel - 1, level)) * 0.5;
  const sizeFactor = 1 + Math.min(0.5, Math.log2(units) * 0.05);
  const seconds = Math.ceil(base * levelFactor * sizeFactor * (kind === 'equipment' ? 0.6 : 1));
  return Math.min(MAX_FLEET_WORK_MS, Math.max(15, seconds) * 1000);
}

export function fleetCostDiscount(advisorIds: readonly string[], researchIds: readonly string[], boosts: Record<string, number>, now = Date.now()): number {
  const advisorDiscount = advisorIds.reduce((sum, id) => sum + (ADVISOR_CATALOG.find(a => a.id === id)?.fleetCostDiscount ?? 0), 0);
  const researchDiscount = researchIds.reduce((sum, id) => sum + (RESEARCH_CATALOG.find(r => r.id === id)?.fleetCostDiscount ?? 0) * researchStrength(boosts[id], now), 0);
  return Math.max(0, Math.min(0.8, advisorDiscount + researchDiscount));
}

export function fleetUpgradeLabel(job: FleetUpgradeJob): string {
  return job.kind === 'level' ? `Level ${job.toLevel}`
    : FLEET_SUB_UPGRADES.find(upgrade => upgrade.id === job.upgradeId && upgrade.fleetId === job.fleetId)?.name ?? 'Equipment';
}

export function fleetUpgradeStage(category: FleetCategory, progress: number): string {
  if (progress < 0.15) return 'Preparing the workshop...';
  if (progress < 0.75) return 'Installing upgrades...';
  if (progress < 0.92) return TEST_STAGES[category];
  return 'Signing off the refit...';
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function normalizeJob(value: unknown): FleetUpgradeJob | null {
  const raw = record(value);
  if (!raw || typeof raw.id !== 'string' || !raw.id || raw.id.length > 128 || typeof raw.fleetId !== 'string') return null;
  const fleet = FLEET_BY_ID.get(raw.fleetId);
  if (!fleet || typeof raw.startedAt !== 'number' || !Number.isSafeInteger(raw.startedAt) || raw.startedAt <= 0
    || typeof raw.completesAt !== 'number' || !Number.isSafeInteger(raw.completesAt)
    || raw.completesAt - raw.startedAt < 15_000 || raw.completesAt - raw.startedAt > MAX_FLEET_WORK_MS
    || typeof raw.cost !== 'number' || !Number.isFinite(raw.cost) || raw.cost < 0) return null;
  const base: FleetWorkBase = { id: raw.id, fleetId: raw.fleetId, startedAt: raw.startedAt, completesAt: raw.completesAt, cost: raw.cost,
    ...(raw.adRushed === true ? { adRushed: true } : {}) };
  if (raw.kind === 'level' && typeof raw.fromLevel === 'number' && Number.isSafeInteger(raw.fromLevel)
    && raw.fromLevel >= 0 && raw.fromLevel < fleet.maxLevel && raw.toLevel === raw.fromLevel + 1) {
    return { ...base, kind: 'level', fromLevel: raw.fromLevel, toLevel: raw.fromLevel + 1 };
  }
  if (raw.kind === 'equipment' && typeof raw.upgradeId === 'string'
    && FLEET_SUB_UPGRADES.some(upgrade => upgrade.id === raw.upgradeId && upgrade.fleetId === fleet.id)) {
    return { ...base, kind: 'equipment', upgradeId: raw.upgradeId };
  }
  return null;
}

export function normalizeFleetUpgradeJobs(value: unknown): Record<string, FleetUpgradeJob> {
  const source = record(value);
  const jobs: Record<string, FleetUpgradeJob> = {};
  if (!source) return jobs;
  for (const fleet of FLEET_CATALOG) {
    const job = normalizeJob(source[fleet.id]);
    if (job?.fleetId === fleet.id) jobs[fleet.id] = job;
  }
  return jobs;
}

export function normalizeFleetUpgradeReports(value: unknown): FleetUpgradeReport[] {
  if (!Array.isArray(value)) return [];
  const reports: FleetUpgradeReport[] = [];
  const seen = new Set<string>();
  for (const item of value.slice(0, MAX_FLEET_WORK_REPORTS)) {
    const raw = record(item);
    const job = normalizeJob(raw);
    if (!raw || !job || typeof raw.at !== 'number' || !Number.isSafeInteger(raw.at) || raw.at < job.completesAt || seen.has(job.id)) continue;
    reports.push({ ...job, at: raw.at });
    seen.add(job.id);
    if (reports.length === MAX_FLEET_WORK_REPORTS) break;
  }
  return reports;
}
