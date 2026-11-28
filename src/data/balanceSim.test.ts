import { simulateHQPacing } from './balanceSim';
import { HQ_LEVELS, featureUnlockLevel, type HQFeature } from './empireHQ';
import { CHAPTERS } from './nemesis';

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
});
