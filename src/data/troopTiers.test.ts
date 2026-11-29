import { TIER_HQ_LEVEL, TIER_STAT_MULT, TIER_TRAIN_COST_MULT, canPromote, promotionQuote, sanitizeTroopTiers, tierClassMult, trainCostMultFor } from './troopTiers';
import { HQ_MAX_LEVEL } from './empireHQ';
import { trainingCost, maxTrainable } from './troops';
import { resolveBattle, NO_MODS } from './combat';

const wallet = { hqLevel: 12, cash: 1e15, materials: 1e6, fuel: 1e6, classUnlocked: true };

describe('troop tiers', () => {
  it('open on real HQ levels and get stronger and dearer in step', () => {
    expect(TIER_HQ_LEVEL[2]).toBeLessThan(TIER_HQ_LEVEL[3]);
    expect(TIER_HQ_LEVEL[3]).toBeLessThanOrEqual(HQ_MAX_LEVEL);
    expect(TIER_STAT_MULT[2]).toBeGreaterThan(1);
    expect(TIER_STAT_MULT[3]).toBeGreaterThan(TIER_STAT_MULT[2]);
    expect(TIER_TRAIN_COST_MULT[3]).toBeGreaterThan(TIER_TRAIN_COST_MULT[2]);
  });
  it('promotion checks max, unlock, HQ, then each cost', () => {
    expect(canPromote(3, wallet)).toMatchObject({ ok: false, blocker: 'max' });
    expect(canPromote(1, { ...wallet, classUnlocked: false })).toMatchObject({ ok: false, blocker: 'unlock' });
    expect(canPromote(1, { ...wallet, hqLevel: TIER_HQ_LEVEL[2] - 1 })).toMatchObject({ ok: false, blocker: 'hq' });
    const q = promotionQuote(1)!;
    expect(q.money).toBeGreaterThan(0);
    expect(canPromote(1, { ...wallet, cash: q.money - 1 })).toMatchObject({ ok: false, blocker: 'cash' });
    expect(canPromote(1, { ...wallet, materials: q.materials - 1 })).toMatchObject({ ok: false, blocker: 'materials' });
    expect(canPromote(1, { ...wallet, fuel: q.fuel - 1 })).toMatchObject({ ok: false, blocker: 'fuel' });
    expect(canPromote(1, wallet)).toMatchObject({ ok: true });
  });
  it('sanitizes saves: junk dropped, spies never tiered, T1 stored as absent', () => {
    expect(sanitizeTroopTiers({ infantry: 2, ranged: 9, raider: 1, spy: 3, bogus: 2 })).toEqual({ infantry: 2, ranged: 3 });
    expect(sanitizeTroopTiers(null)).toEqual({});
    expect(trainCostMultFor({ infantry: 3 }, 'spy')).toBe(1);
  });
  it('T1 training cost is unchanged; a tier multiplies it', () => {
    const base = trainingCost('ranged', 10);
    expect(trainingCost('ranged', 10, 1)).toEqual(base);
    expect(trainingCost('ranged', 10, TIER_TRAIN_COST_MULT[2]).money).toBeGreaterThanOrEqual(base.money * 1.5);
    expect(maxTrainable('infantry', 1000, base.money, 1e9, Infinity, Infinity, 2).max)
      .toBeLessThan(maxTrainable('infantry', 1000, base.money, 1e9).max);
  });
  it('a higher-tier class wins a mirror fight it would otherwise lose', () => {
    const army = { infantry: 100, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };
    const rng = () => 0.5;
    const plain = resolveBattle(army, NO_MODS, army, NO_MODS, rng);
    expect(plain.outcome).toBe('defender_win');
    const tiered = resolveBattle(army, { ...NO_MODS, classMult: tierClassMult({ infantry: 3 }) }, army, NO_MODS, rng);
    expect(tiered.outcome).toBe('attacker_win');
  });
});
