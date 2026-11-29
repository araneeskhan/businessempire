/**
 * Crime opens on the Empire HQ spine, not on a second XP ladder.
 * The old XP gates stay honoured so no save loses a job it could already run.
 */
import { CRIME_CATALOG, type CrimeTier } from './crimes';
import { crimeJobOpen, planCrime } from './crimePlanning';
import { RISK_DESK_HQ_LEVEL, RISK_DESK_LEGACY_XP_LEVEL, riskDeskOpen } from './riskDesk';
import { HQ_MAX_LEVEL, featureUnlockLevel } from './empireHQ';
import { xpForLevel } from './properties';
import { useGameStore } from '../store/gameStore';

const CRIME_OPENS = featureUnlockLevel('crime');
const TIERS: CrimeTier[] = ['petty', 'street', 'organized', 'elite'];

describe('crime jobs follow the Empire HQ', () => {
  it('the first jobs open on the same HQ level as the Crime tab, and none past the top level', () => {
    expect(Math.min(...CRIME_CATALOG.map(c => c.minHQLevel))).toBe(CRIME_OPENS);
    for (const c of CRIME_CATALOG) expect([c.id, c.minHQLevel >= CRIME_OPENS && c.minHQLevel <= HQ_MAX_LEVEL]).toEqual([c.id, true]);
  });

  it('a bigger tier never opens before a smaller one', () => {
    for (let i = 1; i < TIERS.length; i++) {
      const prev = CRIME_CATALOG.filter(c => c.tier === TIERS[i - 1]).map(c => c.minHQLevel);
      const next = CRIME_CATALOG.filter(c => c.tier === TIERS[i]).map(c => c.minHQLevel);
      expect(Math.min(...next)).toBeGreaterThanOrEqual(Math.max(...prev));
    }
  });

  it('a brand-new player with no XP and no training can run a job the moment Crime opens', () => {
    const now = Date.UTC(2026, 10, 28);
    const fresh = { ...useGameStore.getInitialState(), hqLevel: CRIME_OPENS, xp: 0, crimeEnergy: 10, lastEnergyRegen: now };
    const runnable = CRIME_CATALOG.filter(c => planCrime(c, fresh, [], now).canRun);
    expect(runnable.length).toBeGreaterThan(0);
  });

  it('a locked job names the HQ level that opens it', () => {
    const job = CRIME_CATALOG.find(c => c.minHQLevel > CRIME_OPENS)!;
    const state = { ...useGameStore.getInitialState(), hqLevel: CRIME_OPENS, xp: 0, crimeEnergy: 100 };
    expect(planCrime(job, state, [], Date.now()).blockedReason).toBe(`Opens at HQ level ${job.minHQLevel}`);
  });

  it('a save that already reached a job by XP keeps it (nothing is taken away)', () => {
    for (const c of CRIME_CATALOG) {
      expect(crimeJobOpen(c, 1, xpForLevel(c.minPlayerLevel))).toBe(true);
      expect(crimeJobOpen(c, c.minHQLevel, 0)).toBe(true);
      expect(crimeJobOpen(c, c.minHQLevel - 1, xpForLevel(c.minPlayerLevel) - 1)).toBe(false);
    }
  });
});

describe('planned operations follow the Empire HQ', () => {
  it('open at their HQ level, and the old XP level still counts', () => {
    expect(riskDeskOpen(RISK_DESK_HQ_LEVEL, 1)).toBe(true);
    expect(riskDeskOpen(RISK_DESK_HQ_LEVEL - 1, 1)).toBe(false);
    expect(riskDeskOpen(1, RISK_DESK_LEGACY_XP_LEVEL)).toBe(true);
    expect(RISK_DESK_HQ_LEVEL).toBeGreaterThanOrEqual(CRIME_OPENS);
  });
});

describe('crime pay climbs with the HQ', () => {
  const { crimeHQScale, CRIME_HQ_PAYOUT_STEP, CRIME_HQ_MAX_LEVELS } = require('./crimePlanning');
  const { CRIME_CATALOG, bailHQScale, calcBailCost } = require('./crimes');
  const pick = CRIME_CATALOG.find((c: { id: string }) => c.id === 'pickpocket');
  it('pays base at the opening level and steps up per HQ level, capped', () => {
    expect(crimeHQScale(pick, pick.minHQLevel)).toBe(1);
    expect(crimeHQScale(pick, pick.minHQLevel - 2)).toBe(1); // legacy XP-opened job
    expect(crimeHQScale(pick, pick.minHQLevel + 2)).toBe(CRIME_HQ_PAYOUT_STEP ** 2);
    expect(crimeHQScale(pick, 99)).toBe(CRIME_HQ_PAYOUT_STEP ** CRIME_HQ_MAX_LEVELS);
  });
  it('bail uses the same climb, so a bust stays proportional to the pay', () => {
    for (const c of CRIME_CATALOG) for (let hq = 1; hq <= 12; hq++) expect(bailHQScale(c, hq)).toBe(crimeHQScale(c, hq));
    expect(calcBailCost('bank_heist', 0, false, 12)).toBeGreaterThan(calcBailCost('bank_heist', 0, false, 9));
  });
});

describe('an arrest fine is priced on the job, not the bank balance', () => {
  const { planCrime } = require('./crimePlanning');
  const { CRIME_CATALOG } = require('./crimes');
  const { useGameStore } = require('../store/gameStore');
  const { D } = require('../lib/num');
  it('the same job carries the same fine whether you hold $1M or $1T', () => {
    const job = CRIME_CATALOG.find((c: { id: string }) => c.id === 'shoplifting');
    const base = { ...useGameStore.getInitialState(), hqLevel: 6, crimeEnergy: 30 };
    const poor = planCrime(job, { ...base, money: D(1e6) }, [], Date.now());
    const rich = planCrime(job, { ...base, money: D(1e12) }, [], Date.now());
    expect(rich.arrestFine).toBe(poor.arrestFine);
  });
});
