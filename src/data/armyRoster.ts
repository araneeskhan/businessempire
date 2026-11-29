import { WORLD_ALL_UNITS, WORLD_UNIT_RULES, type WorldAccount, type WorldJob, type WorldUnit } from './world';

export interface TroopStateCounts {
  ready: number;
  training: number;
  marching: number;
  wounded: number;
  healing: number;
  living: number;
}
export const MILITARY_UNIT_DETAILS: Record<WorldUnit, { role: string; counter: string; carry: number }> = {
  infantry: { role: 'Frontline formation', counter: 'Counters Sharpshooters', carry: 8 },
  armor: { role: 'Armored assault', counter: 'Counters Enforcers', carry: 8 },
  artillery: { role: 'Fire support', counter: 'Counters Juggernauts', carry: 8 },
  spy: { role: 'Reconnaissance team', counter: 'Recon & counterintelligence', carry: 0 },
  raider: { role: 'Fast assault formation', counter: 'Counters Sharpshooters', carry: 8 },
  warden: { role: 'Defensive specialist', counter: 'Counters Raiders', carry: 8 },
};
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;

/** Heal jobs own their patients: the server has already removed them from waiting wounds. */
export function armyRoster(account: Pick<WorldAccount, 'troops' | 'wounded'>, jobs: readonly WorldJob[]) {
  const units = Object.fromEntries(WORLD_ALL_UNITS.map(unit => [unit, {
    ready: count(account.troops[unit]), wounded: count(account.wounded[unit]), training: 0, marching: 0, healing: 0, living: 0,
  }])) as Record<WorldUnit, TroopStateCounts>;
  const seen = new Set<string>();
  for (const job of jobs) {
    if (seen.has(job.id) || !['outbound', 'returning'].includes(job.status)) continue;
    seen.add(job.id);
    const state = job.kind === 'train' ? 'training' : job.kind === 'heal' ? 'healing'
      : ['raid', 'duel', 'spy', 'objective', 'mine', 'transport'].includes(job.kind) ? 'marching' : null;
    if (!state || (state !== 'marching' && job.status !== 'outbound')) continue;
    for (const unit of WORLD_ALL_UNITS) units[unit][state] += count(job.army[unit]);
  }
  const totals: TroopStateCounts = { ready: 0, training: 0, marching: 0, wounded: 0, healing: 0, living: 0 };
  let basePower = 0, readyCombatPower = 0;
  for (const unit of WORLD_ALL_UNITS) {
    const row = units[unit];
    row.living = row.ready + row.marching + row.wounded + row.healing;
    for (const state of Object.keys(totals) as (keyof TroopStateCounts)[]) totals[state] += row[state];
    basePower += row.living * WORLD_UNIT_RULES[unit].power;
    if (unit !== 'spy') readyCombatPower += row.ready * WORLD_UNIT_RULES[unit].power;
  }
  return { units, ...totals, capacityUsed: totals.living + totals.training, basePower, readyCombatPower };
}

export type ArmyPriority = 'incoming' | 'medical' | 'recruit' | 'training' | 'map';
export function armyPriority(roster: ReturnType<typeof armyRoster>, incoming: readonly WorldJob[]): ArmyPriority {
  if (incoming.some(job => job.kind === 'raid' && job.status === 'outbound')) return 'incoming';
  if (roster.wounded > 0) return 'medical';
  if (roster.ready === 0 && roster.training > 0) return 'training';
  if (roster.ready === 0) return 'recruit';
  return 'map';
}

