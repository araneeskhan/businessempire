import { CRIME_CATALOG, calcSuccessRate, type CrimeDef, type CrimeTier } from './crimes';
import { CREW_CATALOG } from './crewMembers';
import { CORRUPT_OFFICIALS } from './corruptOfficials';
import { getPlayerLevel } from './properties';
import { MAX_OFFLINE_SECONDS } from './rewardTiming';
import { RISK_OPERATIONS } from './riskDesk';
import type { GameState } from '../store/types';
import { toNumberSafe } from '../lib/num';

export type CrimeContext = Pick<GameState, 'xp' | 'hqLevel' | 'money' | 'crimeStats' | 'crimeEnergy' | 'crimeMaxEnergy'
  | 'lastEnergyRegen' | 'bustUntil' | 'statBoostExpiry' | 'statBoostAmount' | 'hiredCrew'
  | 'plannedOperation' | 'crimeProficiency' | 'policeIntel' | 'wantedLevel' | 'heat'
  | 'dirtyMoney' | 'bribedOfficials' | 'unlockedInfamyPerks'>;

export const CREW_CRIME_INTERVAL: Record<CrimeTier, number> = {
  petty: 5 * 60_000, street: 12 * 60_000, organized: 25 * 60_000, elite: 60 * 60_000,
};
/**
 * The crime tank. 30 at the start and a full tank back in 2 hours: one return
 * is a real session of jobs, not three petty crimes and an hour of waiting
 * (it was 10 per hour). Capacity upgrades raise the tank in +5 steps; the
 * refill time stays 2 hours whatever its size.
 */
export const CRIME_BASE_ENERGY = 30;
export const CRIME_ENERGY_REFILL_MS = 2 * 3_600_000;
const LARGEST_JOB_ENERGY = Math.max(...CRIME_CATALOG.map(c => c.energyCost), ...RISK_OPERATIONS.map(o => o.energy));
export const MAX_CRIME_ENERGY = Math.max(90, Math.ceil(LARGEST_JOB_ENERGY / 5) * 5);

/**
 * v46: an old tank of M refilled M per hour. Doubling it under the 2-hour
 * refill keeps exactly that hourly rate and doubles the tank, so no save loses
 * anything; a tank below the new base simply rises to it.
 */
export function migrateCrimeEnergyCap(oldMax: unknown): number {
  const m = typeof oldMax === 'number' && Number.isFinite(oldMax) ? oldMax : 10;
  return Math.min(MAX_CRIME_ENERGY, Math.max(CRIME_BASE_ENERGY, Math.round(m * 2)));
}

export function effectiveCrimeStats(state: CrimeContext, now: number) {
  const stats = { ...state.crimeStats };
  for (const key of ['strength', 'iq', 'agility', 'charisma'] as const) {
    if (state.statBoostExpiry[key] > now) stats[key] += state.statBoostAmount[key];
  }
  return stats;
}

/**
 * Crime pay climbs with the Empire HQ. Every job paid the same forever, so by
 * HQ 6 a pickpocket ($50-600) was worth less than a second of income and the
 * whole loop was ignored. Each HQ level above the one a job opens at
 * multiplies its pay by CRIME_HQ_PAYOUT_STEP, for up to CRIME_HQ_MAX_LEVELS
 * levels. Fines and escape costs scale with it, so the risk stays real.
 * It reads the HQ level, never income: a flat table, not a money printer.
 */
export const CRIME_HQ_PAYOUT_STEP = 3;
export const CRIME_HQ_MAX_LEVELS = 6;
export function crimeHQScale(crime: Pick<CrimeDef, 'minHQLevel'>, hqLevel: number | undefined): number {
  const levels = Math.max(0, Math.min(CRIME_HQ_MAX_LEVELS, Math.floor((hqLevel ?? 1) - crime.minHQLevel)));
  return Math.pow(CRIME_HQ_PAYOUT_STEP, levels);
}

export function crimePayoutMultiplier(crime: CrimeDef, state: CrimeContext, crew: string[], automatic = false) {
  const perks = state.unlockedInfamyPerks ?? [];
  const stat = crime.primaryStat;
  const value = stat === 'mixed' ? 0 : state.crimeStats[stat];
  const statMult = stat === 'strength' || stat === 'iq' ? (value >= 10 ? 1.15 : value >= 5 ? 1.05 : 1)
    : stat === 'charisma' && value >= 10 ? 1.10 : 1;
  const infamyMult = (perks.includes('street_rep') ? 1.10 : 1)
    * (perks.includes('enforcer_rep') ? 1.15 : 1) * (perks.includes('kingpin') ? 1.25 : 1);
  return statMult * infamyMult * crew.reduce((mult, id) => mult * (CREW_CATALOG.find(c => c.id === id)?.payoutMult ?? 1), 1)
    * (automatic && perks.includes('underground_network') ? 1.30 : 1);
}

export function launderingQuote(amount: number, officials: string[]) {
  const reduction = officials.reduce((max, id) => Math.max(max,
    CORRUPT_OFFICIALS.find(o => o.id === id)?.launderCostReduction ?? 0), 0);
  const feeRate = Math.max(0, 0.20 - reduction);
  return { feeRate, cleaned: amount - Math.floor(amount * feeRate) };
}

export function crimeEnergyUpgrade(maxEnergy: number) {
  return { next: Math.min(MAX_CRIME_ENERGY, maxEnergy + 5), capped: maxEnergy >= MAX_CRIME_ENERGY,
    cost: 2_000_000 * Math.pow(3, Math.max(0, Math.round((maxEnergy - CRIME_BASE_ENERGY) / 5))) };
}

/**
 * A job opens at its Empire HQ level. The old XP gate still counts, so a save
 * that could already run a job never loses it; XP no longer opens anything new.
 */
export function crimeJobOpen(crime: Pick<CrimeDef, 'minHQLevel' | 'minPlayerLevel'>, hqLevel: number, xp: number) {
  return (hqLevel ?? 1) >= crime.minHQLevel || getPlayerLevel(xp) >= crime.minPlayerLevel;
}

/** One snapshot powers execution, job briefs and recommendations. */
export function planCrime(crime: CrimeDef, state: CrimeContext, deployedCrew: string[], now: number, automatic = false) {
  const stats = effectiveCrimeStats(state, now);
  const validCrew = [...new Set(deployedCrew)].filter(id => state.hiredCrew.includes(id)
    && !state.plannedOperation?.crew.includes(id) && CREW_CATALOG.some(c => c.id === id));
  const crewBonus = validCrew.reduce((sum, id) => {
    const member = CREW_CATALOG.find(c => c.id === id)!;
    return sum + member.successBonus * (member.specialTiers.includes(crime.tier) ? 2 : 1);
  }, 0);
  const intel = state.bribedOfficials.includes('detective') ? 0 : state.policeIntel[crime.id] ?? 0;
  const successRate = calcSuccessRate(crime, stats, Math.min((state.crimeProficiency[crime.id] ?? 0) / 20, 1), intel, state.wantedLevel, crewBonus);
  const bustOnFailure = Math.max(0.05, Math.min(0.85, 0.35 + state.wantedLevel * 0.10)
    - (state.crimeStats.agility >= 10 ? 0.20 : state.crimeStats.agility >= 5 ? 0.10 : 0));
  const payoutMult = crimePayoutMultiplier(crime, state, validCrew, automatic);
  const hqScale = crimeHQScale(crime, state.hqLevel);
  const payoutMin = Math.floor(crime.cashMin * payoutMult * hqScale);
  const payoutMax = Math.floor(Math.max(crime.cashMin, crime.cashMax - 1) * payoutMult * hqScale);
  const heatGain = crime.heatGain * ((state.unlockedInfamyPerks ?? []).includes('ghost_protocol') ? 0.75 : 1);
  const cooldownMult = state.bribedOfficials.reduce((m, id) => m * (CORRUPT_OFFICIALS.find(o => o.id === id)?.bustCooldownMult ?? 1), 1)
    * ((state.unlockedInfamyPerks ?? []).includes('iron_will') ? 0.6 : 1) * (state.crimeStats.iq >= 10 ? 0.8 : 1);
  const cash = Math.max(0, toNumberSafe(state.money));
  // Priced on the JOB, never on the bank balance: 5% of cash made every job a
  // guaranteed loss for an established empire (a $40K shoplift risked $1B).
  const arrestFine = Math.min(cash, Math.floor(crime.cashMax * 3 * hqScale));
  const dirtySeized = Math.floor(state.dirtyMoney * 0.20);
  const escapeCost = Math.min(cash, Math.floor(crime.cashMax * 0.75 * hqScale));
  const expectedPayout = successRate * (payoutMin + payoutMax) / 2;
  const expectedNet = automatic ? expectedPayout : expectedPayout
    - (1 - successRate) * (bustOnFailure * (arrestFine + dirtySeized) + (1 - bustOnFailure) * escapeCost);
  const missingStats = (['strength', 'iq', 'agility', 'charisma'] as const)
    .map((stat, i) => ({ stat, required: [crime.minStrength, crime.minIQ, crime.minAgility, crime.minCharisma][i], current: stats[stat] }))
    .filter(s => s.current < s.required);
  const levelLocked = !crimeJobOpen(crime, state.hqLevel, state.xp);
  const capacityShortfall = Math.max(0, crime.energyCost - state.crimeMaxEnergy);
  const energyShortfall = Math.max(0, crime.energyCost - state.crimeEnergy);
  const energyWaitMs = energyShortfall > 0 && capacityShortfall === 0 ? Math.max(0,
    (state.crimeEnergy >= state.crimeMaxEnergy ? now : state.lastEnergyRegen)
      + energyShortfall * CRIME_ENERGY_REFILL_MS / state.crimeMaxEnergy - now) : 0;
  const blockedReason = !automatic && state.bustUntil > now ? 'In custody'
    : levelLocked ? `Opens at HQ level ${crime.minHQLevel}`
    : missingStats.length ? missingStats.map(s => `${s.stat === 'iq' ? 'IQ' : s.stat.slice(0, 3).toUpperCase()} ${s.current}/${s.required}`).join(' / ')
    : !automatic && capacityShortfall > 0 ? `Requires ${crime.energyCost} energy capacity`
    : !automatic && energyShortfall > 0 ? `Need ${energyShortfall} more energy` : null;
  return { validCrew, stats, intel, crewBonus, wantedPenalty: Math.min(state.wantedLevel * 0.07, 0.35), successRate, bustOnFailure, arrestChance: (1 - successRate) * bustOnFailure,
    payoutMult, hqScale, payoutMin, payoutMax, heatGain, arrestFine, escapeCost, dirtySeized,
    cooldownMin: Math.max(1, Math.floor(crime.failCooldownMin * cooldownMult)),
    cooldownMax: Math.max(1, Math.floor(crime.failCooldownMax * cooldownMult)),
    expectedPayout, expectedNet, netPerEnergy: expectedNet / Math.max(1, crime.energyCost),
    missingStats, levelLocked, capacityShortfall, energyWaitMs, blockedReason, canRun: blockedReason === null };
}

/** Advance each timer once; calculate boosts at the actual scheduled run time. */
export function settleCrewCrimes(state: CrimeContext & Pick<GameState, 'assignedCrew' | 'crewLastRun'>,
  now: number, windowMs = MAX_OFFLINE_SECONDS * 1000, random = Math.random) {
  const crewLastRun = { ...state.crewLastRun };
  const timeline: GameState['crimeTimeline'] = [];
  const runs: NonNullable<GameState['offlineCrimeReport']>['runs'] = [];
  let clean = 0, dirty = 0, heat = 0;
  for (const [crewId, crimeId] of Object.entries(state.assignedCrew)) {
    if (!state.hiredCrew.includes(crewId) || state.plannedOperation?.crew.includes(crewId)) continue;
    const crime = CRIME_CATALOG.find(c => c.id === crimeId);
    if (!crime) continue;
    const interval = CREW_CRIME_INTERVAL[crime.tier];
    const lastRun = crewLastRun[crewId];
    if (!lastRun || !Number.isFinite(lastRun)) { crewLastRun[crewId] = now; continue; }
    const elapsed = Math.floor(Math.max(0, now - lastRun) / interval);
    if (!elapsed) continue;
    crewLastRun[crewId] = lastRun + elapsed * interval;
    let count = 0, successes = 0, payout = 0;
    const first = Math.max(1, Math.ceil((now - Math.max(0, windowMs) - lastRun) / interval));
    for (let tick = first; tick <= elapsed; tick++) {
      const t = lastRun + tick * interval;
      if (t <= now - windowMs) continue;
      const plan = planCrime(crime, state, [crewId], t, true);
      if (!plan.canRun) continue;
      count++;
      heat += plan.heatGain;
      const success = random() < plan.successRate;
      const amount = success ? Math.floor(Math.floor(crime.cashMin + random() * (crime.cashMax - crime.cashMin)) * plan.payoutMult * plan.hqScale) : 0;
      if (success) {
        successes++; payout += amount;
        const dirtyPart = Math.floor(amount * crime.dirtyMoneyRatio);
        dirty += dirtyPart; clean += amount - dirtyPart;
      }
      timeline.push({ crimeId, success, payout: amount, t, emoji: crime.emoji });
    }
    if (count) runs.push({ crewId, crimeId, count, successes, payout });
  }
  timeline.sort((a, b) => b.t - a.t);
  return { clean, dirty, heat, crewLastRun, timeline, runs };
}
