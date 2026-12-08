/**
 * Phase 2 — the economy ↔ army links, asserted against the real store.
 *  1. A controlled district raises income from its own properties.
 *  2. Rival raids reach an empire with NO army once the Army is open
 *     (they used to target only players who had troops).
 */
import { useGameStore, calcOfflineIncome } from './gameStore';
import { incomePerSecondOf } from './derived';
import { emptyComposition } from '../data/combat';
import { COMBAT_CLASSES } from '../data/troops';
import { CONTROL_INCOME_BONUS } from '../data/controlNetwork';
import { RAID_CHECK_SEC, RAID_CHANCE, HOME_RAIDS_ENABLED } from './slices/armySlice';
import { rngForBattle } from '../data/combat';
import { D } from '../lib/num';

const apartment = { count: 10, upgradeLevel: 0, hasManager: false, nextCost: 1000, upgradeCost: 100 };

describe('districts pay the business', () => {
  it('an active control site lifts its district\'s property income by the published bonus', () => {
    const now = Date.now();
    const garrison = { ...emptyComposition(), [COMBAT_CLASSES[0]]: 50 };
    useGameStore.setState({ ownedProperties: { apartment }, controlSites: {} } as never);
    const base = incomePerSecondOf(useGameStore.getState()).toNumber();
    useGameStore.setState({ controlSites: { civic_quarter: {
      districtId: 'civic_quarter', stock: 200, support: 80, garrison, claimedAt: now, settledAt: now,
    } } } as never);
    const boosted = incomePerSecondOf(useGameStore.getState()).toNumber();
    expect(base).toBeGreaterThan(0);
    expect(boosted / base).toBeCloseTo(1 + CONTROL_INCOME_BONUS, 2);
  });

  it('a lapsed site (no support) pays nothing extra', () => {
    const now = Date.now();
    const garrison = { ...emptyComposition(), [COMBAT_CLASSES[0]]: 50 };
    useGameStore.setState({ ownedProperties: { apartment }, controlSites: {} } as never);
    const base = incomePerSecondOf(useGameStore.getState()).toNumber();
    useGameStore.setState({ controlSites: { civic_quarter: {
      districtId: 'civic_quarter', stock: 200, support: 10, garrison, claimedAt: now, settledAt: now,
    } } } as never);
    expect(incomePerSecondOf(useGameStore.getState()).toNumber()).toBeCloseTo(base, 6);
  });
});

describe('raids reach the undefended', () => {
  // Find a raid window whose seeded roll fires, so the test is deterministic.
  const windowMs = RAID_CHECK_SEC * 1000;
  let now = Date.now();
  for (let i = 0; i < 500; i++) {
    const t = Math.floor(now / windowMs) * windowMs + i * windowMs;
    if (rngForBattle(`raid:${Math.floor(t / windowMs)}`)() < RAID_CHANCE) { now = t + 1; break; }
  }

  const reset = (hqLevel: number) => useGameStore.setState({
    hqLevel, hqLegacyAccess: [], money: D(1_000_000), dirtyMoney: 0, legalVaultBalance: 5_000_000,
    troops: Object.fromEntries(COMBAT_CLASSES.map(id => [id, 0])), marches: [], additionalMarches: [],
    gameStartTime: 0, armyShieldBroken: true, lastArmyRaidCheck: 0, battleReports: [],
  } as never);

  (HOME_RAIDS_ENABLED ? it : it.skip)('an empty garrison with the Army open loses some on-hand cash, never the vault', () => {
    reset(2);
    useGameStore.getState()._resolveArmyAt(now, true);
    const s = useGameStore.getState();
    expect(s.battleReports.some(r => r.kind === 'defense')).toBe(true);
    expect(s.money.toNumber()).toBeLessThan(1_000_000);
    expect(s.money.toNumber()).toBeGreaterThan(0);
    expect(s.legalVaultBalance).toBe(5_000_000);
  });

  it('before the Army is open (HQ 1), nobody raids you', () => {
    reset(1);
    useGameStore.getState()._resolveArmyAt(now, true);
    const s = useGameStore.getState();
    expect(s.battleReports).toHaveLength(0);
    expect(s.money.toNumber()).toBe(1_000_000);
  });
});

describe('offline earnings include the district bonus while the site holds', () => {
  it('an active site lifts its district offline, and a depleted one does not', () => {
    const now = Date.now();
    const garrison = { ...emptyComposition(), [COMBAT_CLASSES[0]]: 50 };
    const site = { districtId: 'civic_quarter', stock: 200, support: 80, garrison, claimedAt: now, settledAt: now };
    const base = calcOfflineIncome({ apartment } as never, {}, [], 1, 60, [], {}, {}, {}, now, {});
    const held = calcOfflineIncome({ apartment } as never, {}, [], 1, 60, [], {}, {}, {}, now, { civic_quarter: site } as never);
    const empty = calcOfflineIncome({ apartment } as never, {}, [], 1, 60, [], {}, {}, {}, now, { civic_quarter: { ...site, stock: 0 } } as never);
    expect(held / base).toBeCloseTo(1 + CONTROL_INCOME_BONUS, 6);
    expect(empty).toBeCloseTo(base, 6);
  });
});
