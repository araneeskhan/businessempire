import { simulateHQPacing } from './balanceSim';
import { HQ_LEVELS, featureUnlockLevel, type HQFeature } from './empireHQ';
import { CHAPTERS } from './nemesis';
import { CRIME_CATALOG } from './crimes';
import { CORRUPT_OFFICIALS } from './corruptOfficials';

const MIN = 60, HOUR = 3600, DAY = 86_400;
const pacing = simulateHQPacing();
const at = (level: number) => pacing[level - 1].reachedAtSec;

describe('HQ pacing — measured on the real property economy (conservative: no upgrades or managers)', () => {
  it('every level is reachable, in order', () => {
    for (const p of pacing) expect([p.level, p.reachedAtSec !== null]).toEqual([p.level, true]);
    for (let i = 1; i < pacing.length; i++) expect(pacing[i].reachedAtSec!).toBeGreaterThanOrEqual(pacing[i - 1].reachedAtSec!);
  });

  it('the first rung is a quick win and the early game never stalls', () => {
    expect(at(2)!).toBeLessThanOrEqual(5 * MIN);
    expect(at(3)!).toBeLessThanOrEqual(30 * MIN);
    expect(at(5)!).toBeLessThanOrEqual(3 * HOUR);
  });

  it('the mid and late game take real time — the ladder is a climb, not a formality', () => {
    expect(at(8)!).toBeGreaterThanOrEqual(2 * HOUR);
    expect(at(8)!).toBeLessThanOrEqual(DAY);
    expect(at(10)!).toBeGreaterThanOrEqual(8 * HOUR);
    expect(at(10)!).toBeLessThanOrEqual(4 * DAY);
    expect(at(12)!).toBeGreaterThanOrEqual(3 * DAY);
    expect(at(12)!).toBeLessThanOrEqual(30 * DAY);
  });
});

describe('Vale chapters and the HQ ladder cannot deadlock', () => {
  // Which HQ-gated system each Vale chapter objective needs.
  const GATE_FEATURE: Record<string, HQFeature | null> = {
    properties: null, netWorth: null, fleet: null, officials: 'crime', laundered: 'crime', infamy: 'crime', troops: 'army', battle: 'army',
  };
  it('every Vale chapter an HQ level asks for is reachable with what is open BELOW that level', () => {
    for (const def of HQ_LEVELS) for (const r of def.requirements) {
      if (r.metric !== 'valeChapter') continue;
      // Reaching chapter c means clearing the objectives of chapters 1..c-1 (7 = defeat = all six).
      for (const ch of CHAPTERS.filter(c => c.index < r.target)) {
        const feature = GATE_FEATURE[ch.gate.kind];
        expect(feature === undefined ? `unmapped gate ${ch.gate.kind}` : 'mapped').toBe('mapped');
        if (feature) expect([def.level, ch.index, featureUnlockLevel(feature) < def.level]).toEqual([def.level, ch.index, true]);
      }
    }
  });

  // Officials need infamy, and infamy only comes from crime jobs — which open by
  // HQ level. The chain must close with jobs open BELOW the HQ level that needs it.
  it("Vale's officials and infamy objectives can be earned with crime jobs open below the HQ level that needs them", () => {
    const ENERGY_PER_HOUR = 10; // a fresh tank refills in an hour
    const bribeOrder = [...CORRUPT_OFFICIALS].sort((a, b) => a.minInfamy - b.minInfamy);
    for (const def of HQ_LEVELS) for (const r of def.requirements) {
      if (r.metric !== 'valeChapter') continue;
      for (const ch of CHAPTERS.filter(c => c.index < r.target)) {
        const needed = ch.gate.kind === 'officials' ? bribeOrder[ch.gate.target - 1]?.minInfamy
          : ch.gate.kind === 'infamy' ? ch.gate.target : undefined;
        if (needed === undefined) continue;
        // Conservative: only jobs a player with ZERO trained stats can run.
        const open = CRIME_CATALOG.filter(c => c.minHQLevel < def.level
          && !c.minStrength && !c.minIQ && !c.minAgility && !c.minCharisma);
        const perEnergy = Math.max(0, ...open.map(c =>
          (c.baseSuccessRate * c.infamyGain + (1 - c.baseSuccessRate) * Math.floor(c.infamyGain * 0.3)) / c.energyCost));
        const hours = perEnergy > 0 ? needed / (perEnergy * ENERGY_PER_HOUR) : Infinity;
        expect([def.level, ch.index, hours <= 6]).toEqual([def.level, ch.index, true]);
      }
    }
  });
});
