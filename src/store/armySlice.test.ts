/**
 * Store-level army invariants.
 *
 * These exercise the real slice against the real store rather than the pure
 * modules, because the things they protect — the vault being unlootable, the
 * tick not double-counting — are properties of the WIRING, and the pure
 * functions underneath can all be correct while the slice still gets it wrong.
 */
import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { COMBAT_CLASSES, TROOP_CATALOG } from '../data/troops';
import { RAID_CHECK_SEC, HOME_RAIDS_ENABLED } from './slices/armySlice';
import { SHIELD_DURATION_MS } from '../data/shield';

const store = () => useGameStore.getState();

/**
 * Wall-clock time is frozen for this whole suite.
 *
 * Idempotence is defined as tick(tick(s, t), t) === tick(s, t) — for the SAME
 * t. With a real clock, milliseconds elapse between the two calls, supplies
 * accrue, and the property is untestable (and would look violated when it
 * isn't). Tests that need time to move call `advance()` explicitly.
 */
const T0 = new Date('2026-01-01T00:00:00Z').getTime();

beforeAll(() => { jest.useFakeTimers(); });
afterAll(() => { jest.useRealTimers(); });
beforeEach(() => { jest.setSystemTime(T0); });

const advance = (ms: number) => jest.setSystemTime(Date.now() + ms);

/** Empty roster — the default for any test that lowers the barracks tier. */
const NO_TROOPS = { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 };

/** A fully deterministic baseline for each test. */
function seedArmy(over: Record<string, unknown> = {}) {
  useGameStore.setState({
    // The Army is open (Empire HQ 2) in every army scenario; HQ-1 behaviour is
    // covered by store/economyArmyLink.test.ts.
    hqLevel: 2,
    hqLegacyAccess: [],
    money: D(50_000_000),
    dirtyMoney: 250_000,
    legalVaultBalance: 9_000_000,
    supplies: 5_000,
    barracksLevel: 6,
    hospitalLevel: 6,
    troops: { infantry: 120, ranged: 40, raider: 25, guard: 30, spy: 5 },
    hospital: { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 },
    trainingQueue: [],
    activeHealing: [],
    activeMarch: null,
    additionalMarches: [],
    spyMissions: [],
    battleReports: [],
    militaryResearchLevels: {},
    activeMilitaryResearch: null,
    activeBarracksUpgrade: null,
    activeHospitalUpgrade: null,
    targetCooldowns: {},
    lastSupplyTick: Date.now(),
    lastArmyRaidCheck: Date.now(),
    // `setState` merges rather than replaces, so every field a test might
    // read has to have a baseline here — otherwise whichever earlier test
    // last touched it leaks straight through. These two are the shield's:
    // default to "long since expired, never broken" so every test that
    // doesn't care about the shield gets pre-shield behaviour (raids can
    // fire), and only the dedicated shield tests below override them.
    gameStartTime: T0 - SHIELD_DURATION_MS - 1,
    armyShieldBroken: false,
    ...over,
  } as never);
}

const headcount = () =>
  TROOP_CATALOG.reduce((sum, d) => sum + (store().troops[d.id] ?? 0), 0);

describe('parallel operations', () => {
  const force = { infantry: 10, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };

  it('reserves each force, prevents duplicate targets, and resolves every report once', () => {
    seedArmy({ totalBattlesWon: 0, totalBattlesLost: 0, totalLooted: 0, troopsLostTotal: 0 });
    const startTroops = store().troops.infantry;
    const startSupplies = store().supplies;
    expect(store().launchAttack('scrapyard_kings', 'npc', force)).toBe(true);
    expect(store().launchAttack('scrapyard_kings', 'npc', force)).toBe(false);
    expect(store().launchAttack('red_harbor', 'npc', force)).toBe(true);
    expect(store().launchAttack('ashfall_militia', 'npc', force)).toBe(true);
    expect(store().launchAttack('glass_veil', 'npc', force)).toBe(false);
    expect(store().troops.infantry).toBe(startTroops - 30);
    expect(store().supplies).toBe(startSupplies); // marching costs troops only
    expect(store().additionalMarches).toHaveLength(2);

    advance(120_000);
    store().tickArmy();
    expect(store().activeMarch).toBeNull();
    expect(store().additionalMarches).toHaveLength(0);
    expect(store().battleReports.filter(r => r.kind === 'attack')).toHaveLength(3);
    expect(store().totalBattlesWon + store().totalBattlesLost).toBe(3);
    store().tickArmy();
    expect(store().battleReports.filter(r => r.kind === 'attack')).toHaveLength(3);
  });
});

describe('legalVaultBalance is never lootable', () => {
  /**
   * The single most important assertion in the whole feature. The vault is the
   * only safe place to put money, and a raid path that touched it would quietly
   * invalidate the reason it exists. 1,000 forced raids, every one of which the
   * player is set up to lose badly.
   */
  it('survives a thousand raids that the player loses', () => {
    const VAULT = 9_000_000;
    let everChanged = false;

    for (let i = 0; i < 1_000; i++) {
      // The raid RNG is seeded on the raid WINDOW, so time has to move between
      // iterations or all 1,000 would resolve the identical battle.
      jest.setSystemTime(T0 + i * RAID_CHECK_SEC * 1000);

      seedArmy({
        // No garrison at all — every raid roll that fires is a guaranteed loss.
        troops: { ...NO_TROOPS },
        activeMarch: {
          targetId: 'x', targetName: 'x', targetKind: 'npc',
          army: { infantry: 50, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 },
          returnsAt: Date.now() + 60_000, lootPool: 0,
        },
        legalVaultBalance: VAULT,
        // Push the raid clock back so a check is due on this very tick.
        lastArmyRaidCheck: Date.now() - (RAID_CHECK_SEC * 1000 + 1),
      });

      store().tickArmy();
      if (store().legalVaultBalance !== VAULT) everChanged = true;
    }

    expect(everChanged).toBe(false);
    expect(store().legalVaultBalance).toBe(VAULT);
  });

  // Home raids are retired with the home army (one online army, Dec 2026).
  (HOME_RAIDS_ENABLED ? it : it.skip)('does take on-hand cash and dirty money when a raid lands', () => {
    // Sanity check on the test itself: if raids never actually fired, the
    // assertion above would pass vacuously.
    let sawALoss = false;
    for (let i = 0; i < 400 && !sawALoss; i++) {
      jest.setSystemTime(T0 + i * RAID_CHECK_SEC * 1000);
      seedArmy({
        troops: { ...NO_TROOPS },
        activeMarch: {
          targetId: 'x', targetName: 'x', targetKind: 'npc',
          army: { infantry: 50, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 },
          returnsAt: Date.now() + 60_000, lootPool: 0,
        },
        lastArmyRaidCheck: Date.now() - (RAID_CHECK_SEC * 1000 + 1),
      });
      const before = store().money.toNumber();
      store().tickArmy();
      if (store().battleReports.some(r => r.kind === 'defense' && !r.victory)) {
        sawALoss = true;
        expect(store().money.toNumber()).toBeLessThanOrEqual(before);
      }
    }
    expect(sawALoss).toBe(true);
  });
});

describe('tickArmy — idempotence', () => {
  it('is a no-op when called twice with no time passing', () => {
    seedArmy({ supplies: 1_000 });
    store().tickArmy();
    const once = JSON.stringify({
      troops: store().troops, supplies: store().supplies,
      hospital: store().hospital,
      reports: store().battleReports.length,
    });

    store().tickArmy();
    const twice = JSON.stringify({
      troops: store().troops, supplies: store().supplies,
      hospital: store().hospital,
      reports: store().battleReports.length,
    });

    expect(twice).toBe(once);
  });

  it('never resolves the same training batch twice', () => {
    seedArmy({
      troops: { infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 },
      trainingQueue: [{ classId: 'infantry', count: 10, completesAt: Date.now() - 1 }],
    });
    store().tickArmy();
    expect(store().troops.infantry).toBe(10);
    expect(store().trainingQueue).toHaveLength(0);

    store().tickArmy();
    expect(store().troops.infantry).toBe(10);
  });

  it('re-anchors the supply clock even when no time has passed', () => {
    const future = Date.now() + 10 * 60_000;
    seedArmy({ lastSupplyTick: future });
    store().tickArmy();
    // A clock that ran ahead must be pulled back, not left sitting in the
    // future silently swallowing the next ten minutes of real play.
    expect(store().lastSupplyTick).toBeLessThan(future);
  });

  it('awards nothing when the device clock has moved backwards', () => {
    seedArmy({ supplies: 500, lastSupplyTick: Date.now() + 3_600_000 });
    const before = store().supplies;
    store().tickArmy();
    expect(store().supplies).toBe(before);
  });
});

describe('training batch cap — per batch, never on the roster', () => {
  it('lets a single batch fill exactly to the cap, and refuses one over it', () => {
    seedArmy({ barracksLevel: 1, troops: { ...NO_TROOPS } });
    const cap = store().maxBatchSize();

    expect(store().trainTroops('infantry', cap)).toBe(true);
    store().cancelTraining(0);
    expect(store().trainTroops('infantry', cap + 1)).toBe(false);
  });

  /**
   * THE property the whole rebalance is about: there is no ceiling on total
   * troops held. Two full-cap batches, back to back in two different queue
   * slots, must both succeed — their sum comfortably exceeds what any
   * roster-capacity model would have allowed.
   */
  it('has no total-army ceiling — running the cap twice just doubles the army', () => {
    seedArmy({ barracksLevel: 3, troops: { ...NO_TROOPS }, money: D(1e9), supplies: 100_000 });
    const cap = store().maxBatchSize();
    expect(store().queueSlots()).toBeGreaterThanOrEqual(2);

    expect(store().trainTroops('infantry', cap)).toBe(true);
    expect(store().trainTroops('infantry', cap)).toBe(true);
    expect(store().trainingQueue.reduce((sum, b) => sum + b.count, 0)).toBe(cap * 2);
  });

  it('refuses a batch it cannot pay for', () => {
    seedArmy({ money: D(0), barracksLevel: 3, troops: { ...NO_TROOPS } });
    expect(store().trainTroops('infantry', 10)).toBe(false);
  });

  it('refuses a batch it has no supplies for', () => {
    seedArmy({ supplies: 0, barracksLevel: 3, troops: { ...NO_TROOPS } });
    expect(store().trainTroops('infantry', 10)).toBe(false);
  });

  it('refuses a class the barracks tier has not unlocked', () => {
    seedArmy({ barracksLevel: 1, troops: { ...NO_TROOPS } });
    expect(store().isTroopUnlocked('spy')).toBe(false);
    expect(store().trainTroops('spy', 1)).toBe(false);
  });

  it('refuses to open more batches than the tier has queue slots', () => {
    seedArmy({ barracksLevel: 1, troops: { ...NO_TROOPS } });
    expect(store().queueSlots()).toBe(1);
    expect(store().trainTroops('infantry', 1)).toBe(true);
    expect(store().trainTroops('infantry', 1)).toBe(false);
  });

  it('lets Mass Training Doctrine override a low barracks tier, never stack with it', () => {
    seedArmy({ barracksLevel: 1, militaryResearchLevels: {} });
    const base = store().maxBatchSize();
    expect(base).toBe(20);

    useGameStore.setState({ militaryResearchLevels: { max_batch_training: 2 } } as never);
    expect(store().maxBatchSize()).toBe(100);  // research wins outright, not 20+100

    // And once the barracks tier itself exceeds the research result, the
    // barracks wins back — the two never add together.
    useGameStore.setState({ barracksLevel: 10 } as never);
    expect(store().maxBatchSize()).toBe(495);
  });
});

describe('treated troops go straight back to the roster', () => {
  it('adds them to troops immediately, however large the roster already is', () => {
    seedArmy({ barracksLevel: 1 });
    const huge = 10_000;
    useGameStore.setState({
      troops: { infantry: huge, ranged: 0, raider: 0, guard: 0, spy: 0 },
      activeHealing: [{ classId: 'ranged', count: 5, readyAt: Date.now() - 1 }],
    } as never);

    store().tickArmy();

    expect(store().activeHealing).toHaveLength(0);
    expect(store().troops.ranged).toBe(5);
    expect(store().troops.infantry).toBe(huge);
  });
});

describe('research', () => {
  it('charges supplies as well as cash', () => {
    seedArmy({ supplies: 5_000, barracksLevel: 6 });
    const before = store().supplies;
    expect(store().startMilitaryResearch('weapon_calibration')).toBe(true);
    expect(store().supplies).toBeLessThan(before);
  });

  it('refuses a project the barracks tier has not unlocked', () => {
    seedArmy({ barracksLevel: 1 });
    // Medical is gated at barracks 6.
    expect(store().startMilitaryResearch('triage_protocols')).toBe(false);
    // Combat is open from the start.
    expect(store().startMilitaryResearch('weapon_calibration')).toBe(true);
  });

  it('runs one project at a time', () => {
    seedArmy({ barracksLevel: 6 });
    expect(store().startMilitaryResearch('weapon_calibration')).toBe(true);
    expect(store().startMilitaryResearch('ballistic_vests')).toBe(false);
  });

  it('applies the level before anything downstream reads the multiplier', () => {
    seedArmy({ barracksLevel: 6 });
    useGameStore.setState({
      activeMilitaryResearch: { id: 'weapon_calibration', level: 4, completesAt: Date.now() - 1 },
    } as never);
    store().tickArmy();
    expect(store().militaryResearchLevels.weapon_calibration).toBe(4);
    expect(store().activeMilitaryResearch).toBeNull();
    expect(store().ownSideMods(false).attackMult).toBeGreaterThan(1);
  });

  it('refuses to push a table node past its maxLevel', () => {
    seedArmy({ barracksLevel: 6, militaryResearchLevels: { max_batch_training: 4 } });
    expect(store().startMilitaryResearch('max_batch_training')).toBe(false);
  });
});

describe('facility upgrades — money up front, level lands on the tick', () => {
  it('does not bump the level immediately — it queues an upgrade', () => {
    seedArmy({ barracksLevel: 1, money: D(1e9) });
    expect(store().upgradeBarracks()).toBe(true);
    expect(store().barracksLevel).toBe(1);
    expect(store().activeBarracksUpgrade?.toLevel).toBe(2);
  });

  it('charges the money immediately, on start, not on completion', () => {
    seedArmy({ barracksLevel: 1, money: D(1e9) });
    const before = store().money.toNumber();
    store().upgradeBarracks();
    expect(store().money.toNumber()).toBeLessThan(before);
  });

  it('refuses a second upgrade while one is already queued', () => {
    seedArmy({ barracksLevel: 1, money: D(1e9) });
    expect(store().upgradeBarracks()).toBe(true);
    expect(store().upgradeBarracks()).toBe(false);
  });

  it('lands the level exactly when the tick sees completesAt has passed', () => {
    seedArmy({
      barracksLevel: 1,
      activeBarracksUpgrade: { toLevel: 2, completesAt: Date.now() - 1 },
    });
    store().tickArmy();
    expect(store().barracksLevel).toBe(2);
    expect(store().activeBarracksUpgrade).toBeNull();
  });

  it('does not land early', () => {
    seedArmy({
      barracksLevel: 1,
      activeBarracksUpgrade: { toLevel: 2, completesAt: Date.now() + 60_000 },
    });
    store().tickArmy();
    expect(store().barracksLevel).toBe(1);
    expect(store().activeBarracksUpgrade).not.toBeNull();
  });

  it('a completing barracks upgrade widens the batch cap THIS tick, not next', () => {
    // maxBatchSize is a live selector (reads current barracksLevel), so this
    // mostly proves the level really did land — but it is the exact value the
    // Train tab reads right after the countdown hits zero.
    seedArmy({
      barracksLevel: 1,
      activeBarracksUpgrade: { toLevel: 2, completesAt: Date.now() - 1 },
    });
    store().tickArmy();
    expect(store().maxBatchSize()).toBe(55); // L2's batch cap
  });

  it('aborting refunds nothing and clears the queue immediately', () => {
    seedArmy({ barracksLevel: 1, money: D(1e9) });
    store().upgradeBarracks();
    const afterQueue = store().money.toNumber();
    expect(store().cancelBarracksUpgrade()).toBe(true);
    expect(store().activeBarracksUpgrade).toBeNull();
    expect(store().money.toNumber()).toBe(afterQueue); // no refund
  });

  it('does the same for the hospital, independently of the barracks', () => {
    seedArmy({ hospitalLevel: 1, money: D(1e9) });
    expect(store().upgradeHospital()).toBe(true);
    expect(store().hospitalLevel).toBe(1);
    expect(store().activeHospitalUpgrade?.toLevel).toBe(2);

    useGameStore.setState({
      activeHospitalUpgrade: { toLevel: 2, completesAt: Date.now() - 1 },
    } as never);
    store().tickArmy();
    expect(store().hospitalLevel).toBe(2);
    expect(store().activeHospitalUpgrade).toBeNull();
  });

  it('refuses to upgrade past the max tier', () => {
    seedArmy({ barracksLevel: 10, money: D(1e12) });
    expect(store().upgradeBarracks()).toBe(false);
  });
});

describe('invalid actions return false and change nothing', () => {
  it('rejects an attack with no troops', () => {
    seedArmy();
    const snapshot = JSON.stringify(store().troops);
    expect(store().launchAttack('x', 'npc', { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 })).toBe(false);
    expect(JSON.stringify(store().troops)).toBe(snapshot);
    expect(store().activeMarch).toBeNull();
  });

  it('rejects an attack sending troops the player does not have', () => {
    seedArmy();
    expect(store().launchAttack('scrapyard_kings', 'npc', { infantry: 99_999, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 })).toBe(false);
    expect(store().activeMarch).toBeNull();
  });

  it('rejects a ghost attack with no snapshot to derive the army from', () => {
    seedArmy();
    expect(store().launchAttack('ghost:x', 'ghost', { infantry: 10, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 })).toBe(false);
  });

  it('rejects healing nobody', () => {
    seedArmy();
    expect(store().healTroops('infantry', 0)).toBe(false);
    expect(store().healTroops('infantry', 10)).toBe(false);  // nobody wounded
  });

  it('applies stocked biolab recovery speed to new local treatments without changing existing jobs', () => {
    seedArmy({ hospitalLevel: 1, controlSites: {}, facilities: {}, warehouseStock: {}, hospital: { infantry: 20, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 } });
    const baseline = store().healSpeedMult();
    expect(store().healTroops('infantry', 10)).toBe(true);
    const first = store().activeHealing[0];
    const firstReadyAt = first.readyAt;
    useGameStore.setState({ facilities: { biolab: { level: 1, active: true, route: 'domestic', progressMs: 0 } }, warehouseStock: { pharmaceuticals: 11 } } as never);
    expect(store().healSpeedMult()).toBeCloseTo(baseline / 1.15);
    expect(store().healTroops('infantry', 10)).toBe(true);
    expect(store().activeHealing[0].readyAt).toBe(firstReadyAt);
    expect(store().activeHealing[1].readyAt).toBeLessThan(firstReadyAt);
    useGameStore.setState({ facilities: {}, warehouseStock: {} } as never);
  });

  /**
   * Stepper spam must never charge for a batch that was refused. Barracks L1
   * has exactly one queue slot, so every call after the first is a rejection —
   * and a rejection has to leave the wallet untouched.
   */
  it('never charges for a batch it refused', () => {
    seedArmy({ barracksLevel: 1, troops: { ...NO_TROOPS }, trainingQueue: [] });
    expect(store().queueSlots()).toBe(1);

    const before = store().money.toNumber();
    expect(store().trainTroops('infantry', 5)).toBe(true);
    const afterOne = store().money.toNumber();
    expect(before).toBeGreaterThan(afterOne);

    for (let i = 0; i < 10; i++) expect(store().trainTroops('infantry', 5)).toBe(false);
    expect(store().money.toNumber()).toBe(afterOne);
    expect(store().trainingQueue).toHaveLength(1);
  });

  it('validates against live state, not a stale render', () => {
    // Two batches at a two-slot tier is fine; the third is not, and the third
    // must be judged against the queue as it stands after the first two.
    seedArmy({ barracksLevel: 3, troops: { ...NO_TROOPS }, trainingQueue: [] });
    expect(store().queueSlots()).toBe(2);
    expect(store().trainTroops('infantry', 5)).toBe(true);
    expect(store().trainTroops('infantry', 5)).toBe(true);

    const afterTwo = store().money.toNumber();
    expect(store().trainTroops('infantry', 5)).toBe(false);
    expect(store().money.toNumber()).toBe(afterTwo);
  });
});

describe('battle and espionage resolution is seeded, not Math.random', () => {
  /**
   * A mission is seeded off `targetId:returnsAt`, so resolving the identical
   * mission from the identical starting state must produce the identical
   * report — whether the tick that lands it fires exactly on time or ticks
   * over it, and whether it's this app session or a replay of a stored report.
   */
  it('resolves an identical spy mission identically, twice over', () => {
    const mission = {
      targetId: 'scrapyard_kings', targetName: 'Scrapyard Kings',
      spies: 10, returnsAt: Date.now() - 1,
    };
    const runOnce = () => {
      seedArmy({
        troops: { ...NO_TROOPS, spy: 10 },
        spyMissions: [mission],
        battleReports: [],
      });
      store().tickArmy();
      return store().battleReports[0];
    };
    const a = runOnce();
    const b = runOnce();
    expect(a.victory).toBe(b.victory);
    expect(a.spiesLost).toBe(b.spiesLost);
    expect(a.intelTier).toBe(b.intelTier);
  });

  it('resolves an identical march identically, twice over', () => {
    const march = {
      targetId: 'scrapyard_kings', targetName: 'Scrapyard Kings', targetKind: 'npc' as const,
      army: { infantry: 40, ranged: 10, raider: 5, guard: 5, heavy: 0, air: 0 },
      returnsAt: Date.now() - 1, lootPool: 1_000_000,
    };
    const runOnce = () => {
      seedArmy({ troops: { ...NO_TROOPS }, activeMarch: march, battleReports: [] });
      store().tickArmy();
      return store().battleReports[0];
    };
    const a = runOnce();
    const b = runOnce();
    expect(a.victory).toBe(b.victory);
    expect(a.amount).toBe(b.amount);
    expect(a.ownLosses).toEqual(b.ownLosses);
    expect(a.enemyLosses).toEqual(b.enemyLosses);
  });
});

describe('new-player shield', () => {
  it('shields a fresh account and reports a future shieldUntil', () => {
    seedArmy({ gameStartTime: T0, armyShieldBroken: false });
    expect(store().isShielded()).toBe(true);
    expect(store().shieldUntil()).toBe(T0 + SHIELD_DURATION_MS);
  });

  it('lapses on its own once 72h have passed, with no action required', () => {
    seedArmy({ gameStartTime: T0 - (SHIELD_DURATION_MS + 1), armyShieldBroken: false });
    expect(store().isShielded()).toBe(false);
    expect(store().shieldUntil()).toBeLessThan(Date.now());
  });

  it('reports shieldUntil as null once broken', () => {
    seedArmy({ gameStartTime: T0, armyShieldBroken: true });
    expect(store().isShielded()).toBe(false);
    expect(store().shieldUntil()).toBeNull();
  });

  it('suppresses the incoming raid roll while shielded, but still advances the check window', () => {
    seedArmy({
      gameStartTime: T0, armyShieldBroken: false,
      troops: { ...NO_TROOPS, infantry: 50 },
      lastArmyRaidCheck: Date.now() - (RAID_CHECK_SEC * 1000 + 1),
      battleReports: [],
    });
    const before = store().lastArmyRaidCheck;
    store().tickArmy();
    expect(store().battleReports.filter(r => r.kind === 'defense')).toHaveLength(0);
    // The window still advances — no backlog builds up while shielded.
    expect(store().lastArmyRaidCheck).toBeGreaterThan(before);
  });

  (HOME_RAIDS_ENABLED ? it : it.skip)('does NOT suppress raids once the shield is gone', () => {
    // Same setup as above but past the 72h window — a raid should be able to
    // land (probabilistic, so run enough windows that RAID_CHANCE = 0.28
    // makes zero hits implausible if suppression were still active).
    let sawARaid = false;
    for (let i = 0; i < 60 && !sawARaid; i++) {
      jest.setSystemTime(T0 + i * RAID_CHECK_SEC * 1000);
      seedArmy({
        gameStartTime: T0 - (SHIELD_DURATION_MS + 1), armyShieldBroken: false,
        troops: { ...NO_TROOPS, infantry: 50 },
        lastArmyRaidCheck: Date.now() - (RAID_CHECK_SEC * 1000 + 1),
        battleReports: [],
      });
      store().tickArmy();
      if (store().battleReports.some(r => r.kind === 'defense')) sawARaid = true;
    }
    expect(sawARaid).toBe(true);
  });

  it('breaks permanently the instant an attack is launched, even mid-shield', () => {
    seedArmy({
      gameStartTime: T0, armyShieldBroken: false,
      troops: { infantry: 50, ranged: 0, raider: 0, guard: 0, spy: 0 },
      supplies: 10_000,
    });
    expect(store().isShielded()).toBe(true);

    const launched = store().launchAttack('scrapyard_kings', 'npc', { infantry: 20, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 });
    expect(launched).toBe(true);
    expect(store().armyShieldBroken).toBe(true);
    expect(store().isShielded()).toBe(false);
    expect(store().shieldUntil()).toBeNull();
  });

  it('does NOT break the shield when sending a spy mission', () => {
    seedArmy({
      gameStartTime: T0, armyShieldBroken: false,
      troops: { infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0, spy: 10 },
      influence: 1_000,
    });
    const sent = store().launchSpyMission('scrapyard_kings', 5, 'npc');
    expect(sent).toBe(true);
    expect(store().armyShieldBroken).toBe(false);
    expect(store().isShielded()).toBe(true);
  });
});

describe('recalling a march', () => {
  const force = { infantry: 10, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 };

  it('brings every troop home with no battle, no loot and no cooldown', () => {
    seedArmy({ totalBattlesWon: 0, totalBattlesLost: 0, totalLooted: 0 });
    const start = store().troops.infantry;
    expect(store().launchAttack('scrapyard_kings', 'npc', force)).toBe(true);
    advance(5_000);
    expect(store().recallMarch('scrapyard_kings')).toBe(true);
    expect(store().recallMarch('scrapyard_kings')).toBe(false); // already turned round
    expect(store().activeMarch?.returnsAt).toBe(Date.now() + 5_000);
    advance(5_000);
    store().tickArmy();
    expect(store().activeMarch).toBeNull();
    expect(store().troops.infantry).toBe(start);
    expect(store().battleReports.filter(r => r.kind === 'attack')).toHaveLength(0);
    expect(store().totalBattlesWon + store().totalBattlesLost).toBe(0);
    expect(store().targetCooldowns.scrapyard_kings ?? 0).toBeLessThanOrEqual(Date.now());
  });

  it('cannot recall once the march has reached its target', () => {
    seedArmy();
    expect(store().launchAttack('scrapyard_kings', 'npc', force)).toBe(true);
    const m = store().activeMarch!;
    advance((m.returnsAt - m.startedAt!) / 2 + 1);
    expect(store().recallMarch('scrapyard_kings')).toBe(false);
  });
});

describe('wilderness tiles', () => {
  const big = { infantry: 300, ranged: 100, raider: 100, guard: 0, heavy: 0, air: 0 };

  it('takes a tile with troops only, holds it, and boosts food production', () => {
    seedArmy({ hqLevel: 2, wildTiles: {}, troops: { ...store().troops, infantry: 400, ranged: 150, raider: 150 }, totalBattlesWon: 0, totalBattlesLost: 0 });
    const before = store().suppliesPerSec();
    expect(store().launchAttack('wild_farm_1', 'wild', big)).toBe(true);
    advance(120_000);
    store().tickArmy();
    expect(store().wildTiles.wild_farm_1).toBeDefined();
    if (before > 0) expect(store().suppliesPerSec()).toBeGreaterThan(before);
    // HQ 2 holds one tile: a second is refused before any troops leave.
    expect(store().launchAttack('wild_quarry_1', 'wild', big)).toBe(false);
    expect(store().abandonWildTile('wild_farm_1')).toBe(true);
    expect(store().wildTiles.wild_farm_1).toBeUndefined();
  });

  it('refuses a tile above the HQ level', () => {
    seedArmy({ hqLevel: 2, wildTiles: {} });
    expect(store().launchAttack('wild_farm_3', 'wild', { infantry: 10, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 })).toBe(false);
  });
});

describe('one online army', () => {
  it('never rolls a local warlord raid on the retired home garrison', () => {
    for (let i = 0; i < 60; i++) {
      jest.setSystemTime(T0 + i * RAID_CHECK_SEC * 1000);
      seedArmy({ troops: { ...NO_TROOPS }, lastArmyRaidCheck: Date.now() - (RAID_CHECK_SEC * 1000 + 1), battleReports: [] });
      store().tickArmy();
      expect(store().battleReports.some(r => r.kind === 'defense')).toBe(false);
    }
  });
});
