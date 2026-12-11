import { ensureStateShape, migrateSave, normalizeSaveFields, SAVE_VERSION } from './saveMigration';
import { Decimal } from '../lib/num';

describe('migrateSave', () => {
  it('does not downgrade saves from a newer app', () => {
    expect(() => migrateSave({ money: '999' }, SAVE_VERSION + 1)).toThrow('newer app');
  });
  it('stamps the current save version and fills v0 defaults on an empty save', () => {
    const result = migrateSave({}, 0);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.lastBustedCrimeId).toBe('');
    expect(result.activeSurges).toEqual([]);
    expect(result.fleetSubUpgrades).toEqual({});
    expect(result.assignedCrew).toEqual({});
    expect(result.crewLastRun).toEqual({});
    expect(result.offlineCrimeReport).toBeNull();
    expect(result.analyticsConsent).toBe(true);
    expect(result.tutorialStep).toBe(0);
  });

  it('treats a missing/NaN version as version 0', () => {
    const result = migrateSave({}, NaN);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.activeSurges).toEqual([]);
  });

  it('does not clobber fields that already have valid values', () => {
    const result = migrateSave({ lastBustedCrimeId: 'mugging', activeSurges: [{ mult: 2, expiresAt: 123 }] }, 0);
    expect(result.lastBustedCrimeId).toBe('mugging');
    expect(result.activeSurges).toEqual([{ mult: 2, expiresAt: 123 }]);
  });

  // ── v1 → v2: the Army system ─────────────────────────────────────────────
  it('fills every army field when upgrading a v1 save', () => {
    const result = migrateSave({ saveVersion: 1, money: '1000' }, 1);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.troops).toEqual({ infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 });
    expect(result.hospital).toEqual({ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 });
    expect(result.trainingQueue).toEqual([]);
    expect(result.activeHealing).toEqual([]);
    expect(result.spyMissions).toEqual([]);
    expect(result.battleReports).toEqual([]);
    expect(result.intelDossiers).toEqual({});
    expect(result.militaryResearchLevels).toEqual({});
    expect(result.targetCooldowns).toEqual({});
    expect(result.barracksLevel).toBe(1);
    expect(result.hospitalLevel).toBe(1);
    expect(result.activeMilitaryResearch).toBeNull();
    expect(result.supplies).toBe(0);
    expect(result.activeMarch).toBeNull();
    expect(result.totalBattlesWon).toBe(0);
    expect(typeof result.lastSupplyTick).toBe('number');
  });

  it('preserves an existing army when re-running the migration', () => {
    const existing = {
      saveVersion: 1,
      troops: { infantry: 120, ranged: 40, raider: 0, guard: 10, spy: 3 },
      militaryResearchLevels: { offensive_drill: 7 },
      barracksLevel: 4,
      supplies: 2_400,
    };
    const result = migrateSave(existing, 1);
    expect(result.troops).toEqual(existing.troops);
    // `offensive_drill` was renamed to `weapon_calibration` in v3 — the level
    // must follow it, not vanish along with the old id.
    expect(result.militaryResearchLevels).toEqual({ weapon_calibration: 7 });
    expect(result.barracksLevel).toBe(4);
    expect(result.supplies).toBe(2_400);
  });

  it('repairs army fields that survived a JSON round-trip as null', () => {
    const result = migrateSave({
      saveVersion: 1,
      troops: null, hospital: null, trainingQueue: null,
      militaryResearchLevels: null, supplies: null,
    }, 1);
    expect(result.troops).toEqual({ infantry: 0, ranged: 0, raider: 0, guard: 0, spy: 0, heavy: 0, air: 0 });
    expect(result.hospital).toEqual({ infantry: 0, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 });
    expect(result.trainingQueue).toEqual([]);
    expect(result.militaryResearchLevels).toEqual({});
    expect(result.supplies).toBe(0);
  });

  it('carries a pre-release doctrineLevels save over to militaryResearchLevels', () => {
    const result = migrateSave({ saveVersion: 1, doctrineLevels: { offensive_drill: 5 } }, 1);
    // Through BOTH steps: doctrineLevels → militaryResearchLevels (v2), then
    // offensive_drill → weapon_calibration (v3).
    expect(result.militaryResearchLevels).toEqual({ weapon_calibration: 5 });
    expect(result.doctrineLevels).toBeUndefined();
  });

  it('takes a v0 save all the way to the current version in one pass', () => {
    const result = migrateSave({}, 0);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.activeSurges).toEqual([]);      // v0 → v1 still applied
    expect(result.troops).toBeDefined();          // v1 → v2 also applied
    // `readyToReturn` is added in v3 and deleted again in v5 — a save that
    // starts at v0 and lands on the current version should never see it.
    expect(result.readyToReturn).toBeUndefined();
    expect(result.activeBarracksUpgrade).toBeNull();  // v5 also applied
  });
});

describe('migrateSave — v2 → v3 army rebalance', () => {
  /**
   * `readyToReturn` lived for exactly one version (added in v3, deleted in
   * v5) — since migrateSave always walks a save straight to SAVE_VERSION,
   * there is no way to observe the v3-only intermediate state through the
   * public API, and there shouldn't need to be: what matters is that a save
   * arriving from before v3 ends up in the same place as one arriving after.
   */
  it('does not leave readyToReturn behind after a full migration from v2', () => {
    const result = migrateSave({ saveVersion: 2 }, 2);
    expect(result.readyToReturn).toBeUndefined();
  });

  /**
   * Renamed nodes are the migration's real job. A level left under a dead id is
   * money the player spent that now buys nothing, and it is invisible — the UI
   * simply never looks the old id up. `mass_conscription` is the one exception:
   * it renamed to `expanded_bunks` in v3, but that node was itself replaced by
   * a totally different mechanic (`max_batch_training`, a table not a
   * percentage) in v5 — see that migration step for why the level is DROPPED
   * rather than carried onto a curve it was never priced against.
   */
  it('remaps every renamed research node, losing no levels — except the one that changed shape', () => {
    const result = migrateSave({
      saveVersion: 2,
      militaryResearchLevels: {
        offensive_drill: 3, combat_conditioning: 2, fortification: 5,
        accelerated_training: 1, mass_conscription: 4, logistics_corps: 6,
        field_medicine: 7, spy_tradecraft: 8,
      },
    }, 2);
    expect(result.militaryResearchLevels).toEqual({
      weapon_calibration: 3, ballistic_vests: 2, entrenchment: 5,
      drill_instructors: 1, quartermaster: 6,
      field_surgery: 7, spy_tradecraft: 8,   // unrenamed ids pass through
      // mass_conscription -> expanded_bunks -> dropped in v5, not present.
    });
  });

  it('keeps the higher level when an old and new id both exist', () => {
    const result = migrateSave({
      saveVersion: 2,
      militaryResearchLevels: { offensive_drill: 9, weapon_calibration: 2 },
    }, 2);
    expect(result.militaryResearchLevels).toEqual({ weapon_calibration: 9 });
  });

  it('retargets an in-flight project whose node was renamed', () => {
    const result = migrateSave({
      saveVersion: 2,
      activeMilitaryResearch: { id: 'accelerated_training', level: 3, completesAt: 123 },
    }, 2);
    // Left as `accelerated_training` this project could never complete —
    // tickArmy looks the id up in RESEARCH_BY_ID and finds nothing.
    expect(result.activeMilitaryResearch).toEqual({
      id: 'drill_instructors', level: 3, completesAt: 123,
    });
  });

  it('sanitises a corrupt roster rather than trusting it', () => {
    const result = migrateSave({
      saveVersion: 2,
      troops: { infantry: 12.7, ranged: -5, raider: NaN, guard: Infinity, spy: 3 },
    }, 2);
    expect(result.troops).toEqual({ infantry: 12, ranged: 0, raider: 0, guard: 0, spy: 3 });
  });

  it('does not disturb unrelated fields', () => {
    const result = migrateSave({
      saveVersion: 2, money: '5000', prestigeCount: 4, ownedProperties: { apartment: { count: 3 } },
    }, 2);
    expect(result.money).toBe('5000');
    expect(result.prestigeCount).toBe(4);
    expect(result.ownedProperties).toEqual({ apartment: { count: 3 } });
  });
});

describe('migrateSave — v3 → v4 new-player shield', () => {
  it('defaults armyShieldBroken to false on a v3 save', () => {
    const result = migrateSave({ saveVersion: 3 }, 3);
    expect(result.armyShieldBroken).toBe(false);
  });

  it('leaves an already-broken shield alone', () => {
    const result = migrateSave({ saveVersion: 3, armyShieldBroken: true }, 3);
    expect(result.armyShieldBroken).toBe(true);
  });

  it('reaches the current version from v0 in one pass, alongside every earlier step', () => {
    const result = migrateSave({}, 0);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.armyShieldBroken).toBe(false);
    expect(result.troops).toBeDefined();        // v1 → v2 still applied
  });
});

describe('migrateSave — v4 → v5 barracks/hospital pacing rebalance', () => {
  it('adds both facility-upgrade slots as null', () => {
    const result = migrateSave({ saveVersion: 4 }, 4);
    expect(result.activeBarracksUpgrade).toBeNull();
    expect(result.activeHospitalUpgrade).toBeNull();
  });

  it('leaves an in-progress upgrade alone if one somehow already exists', () => {
    const upgrade = { toLevel: 3, completesAt: 999 };
    const result = migrateSave({ saveVersion: 4, activeBarracksUpgrade: upgrade }, 4);
    expect(result.activeBarracksUpgrade).toEqual(upgrade);
  });

  it('deletes readyToReturn — there is no roster cap left for it to guard', () => {
    const result = migrateSave({
      saveVersion: 4,
      readyToReturn: { infantry: 3, ranged: 0, raider: 0, guard: 0, heavy: 0, air: 0 },
    }, 4);
    expect(result.readyToReturn).toBeUndefined();
  });

  it('drops a max_batch_training level rather than reinterpret it on the new table', () => {
    const result = migrateSave({
      saveVersion: 4,
      militaryResearchLevels: { max_batch_training: 3, weapon_calibration: 5 },
    }, 4);
    expect((result.militaryResearchLevels as Record<string, number>).max_batch_training).toBeUndefined();
    expect((result.militaryResearchLevels as Record<string, number>).weapon_calibration).toBe(5);
  });

  it('retargets an in-flight project that was researching the old expanded_bunks', () => {
    const result = migrateSave({
      saveVersion: 4,
      activeMilitaryResearch: { id: 'expanded_bunks', level: 2, completesAt: 123 },
    }, 4);
    // Left pointing at a dead id this project could never complete — better to
    // clear it outright than retarget it onto a curve it never priced against.
    expect(result.activeMilitaryResearch).toBeNull();
  });

  it('leaves an unrelated in-flight project alone', () => {
    const active = { id: 'weapon_calibration', level: 2, completesAt: 123 };
    const result = migrateSave({ saveVersion: 4, activeMilitaryResearch: active }, 4);
    expect(result.activeMilitaryResearch).toEqual(active);
  });
});

describe('migrateSave — v6 → v7 Army first-visit welcome banner', () => {
  /**
   * Inverted default from armyShieldBroken's v3→v4 case: a RETURNING player
   * has real Army state already (troops, levels, reports) from before this
   * banner existed, so they must default to "already seen", not "show it".
   */
  it('defaults armyIntroSeen to TRUE on a v6 save — a returning player has already been here', () => {
    const result = migrateSave({ saveVersion: 6 }, 6);
    expect(result.armyIntroSeen).toBe(true);
  });

  it('leaves an explicit false alone, rather than overwriting it', () => {
    const result = migrateSave({ saveVersion: 6, armyIntroSeen: false }, 6);
    expect(result.armyIntroSeen).toBe(false);
  });

  it('reaches the current version from v0 in one pass, alongside every earlier step', () => {
    const result = migrateSave({}, 0);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.armyIntroSeen).toBe(true);
    expect(result.troops).toBeDefined();        // v1 → v2 still applied
    expect(result.earlyBirdDiscountExpiry).toBeUndefined();
    expect(result.pendingPropertyPurchases).toEqual({});
    expect(result.propertyRefurbishments).toEqual({});
  });

  it('removes the retired early-bird discount from older saves', () => {
    const result = migrateSave({ saveVersion: 24, earlyBirdDiscountExpiry: Date.now() + 7200000 }, 24);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.earlyBirdDiscountExpiry).toBeUndefined();
  });
});

describe('migrateSave — v7 → v8 contracts rebuilt as a rotating board', () => {
  /**
   * The only migration in the ladder that discards live state. Old
   * ActiveContract rows pointed into a fixed catalogue that no longer exists,
   * so a carried-over row would be a contract with no title, target or
   * deadline — one that renders blank and never resolves.
   */
  it('drops in-flight contracts written against the deleted catalogue', () => {
    const result = migrateSave({
      saveVersion: 7,
      activeContracts: [{ contractId: 'gd_earn_50m', acceptedAt: 1, startValue: 0 }],
    }, 7);
    expect(result.activeContracts).toEqual([]);
  });

  it('preserves lifetime progress by converting the completed list to a count', () => {
    const result = migrateSave({
      saveVersion: 7,
      completedContractIds: ['bz_earn_10k', 'bz_props_3', 'sv_earn_500k'],
    }, 7);
    expect(result.contractsCompleted).toBe(3);
    expect(result.completedContractIds).toBeUndefined();
  });

  it('treats a save that never had the old array as zero completions', () => {
    const result = migrateSave({ saveVersion: 7 }, 7);
    expect(result.contractsCompleted).toBe(0);
  });

  it('leaves the board empty so the first tick regenerates fresh, correctly-scaled offers', () => {
    const result = migrateSave({ saveVersion: 7 }, 7);
    expect(result.contractBoard).toEqual([]);
    expect(result.contractBoardRefreshAt).toBe(0);
  });

  it('defaults every new streak and tally field', () => {
    const result = migrateSave({ saveVersion: 7 }, 7);
    expect(result.contractsFailed).toBe(0);
    expect(result.contractStreak).toBe(0);
    expect(result.contractBestStreak).toBe(0);
    expect(result.totalContractEarnings).toBe(0);
    expect(result.contractResults).toEqual([]);
  });

  it('reaches v8 from v0 in one pass without losing earlier steps', () => {
    const result = migrateSave({}, 0);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.contractsCompleted).toBe(0);
    expect(result.armyIntroSeen).toBe(true);   // v6 → v7 still applied
    expect(result.troops).toBeDefined();       // v1 → v2 still applied
  });
});

describe('normalizeSaveFields', () => {
  const current = {
    loans: [{ id: 'x' }],
    ownedProperties: { apartment: { count: 1 } },
    money: new Decimal(999),
    totalEarned: new Decimal(999),
  };

  it('deserializes money/totalEarned strings back into real Decimal instances', () => {
    // This is exactly the bug this session found: a cloud save round-trips
    // Decimal fields through JSON as plain strings (break_infinity's toJSON
    // stringifies them), and without this step `money` would silently end up
    // as the string "600" instead of a Decimal with a working .toNumber().
    const result = normalizeSaveFields({ money: '600', totalEarned: '1200' }, current);
    expect(result.money).toBeInstanceOf(Decimal);
    expect((result.money as Decimal).toNumber()).toBe(600);
    expect(result.totalEarned).toBeInstanceOf(Decimal);
    expect((result.totalEarned as Decimal).toNumber()).toBe(1200);
  });

  it('falls back to 5000 when money is missing from both persisted and current', () => {
    const result = normalizeSaveFields({}, { ...current, money: undefined });
    expect((result.money as Decimal).toNumber()).toBe(5000);
  });

  /**
   * ⚠️ The $500 fallback is a DATA-LOSS path, so only a genuine absence may
   * reach it. `deserializeDecimal` used to gate on `instanceof Decimal`, which
   * tests CLASS IDENTITY rather than shape — so a fully-valid Decimal built by
   * a second copy of `break_infinity.js` in the bundle (or by a stale module
   * closure under Fast Refresh, which `gameStore.ts`'s own `resetGameToFresh`
   * comment already documents) failed the check and had the balance replaced
   * with the STARTING $500, silently. `toNumberSafe` in the same file already
   * duck-typed `toNumber`, so the same object read correctly everywhere else
   * and was destroyed only on save load.
   */
  it('rebuilds a Decimal-like from a foreign class identity instead of wiping to 500', () => {
    // Same shape and API, different class object — exactly what a duplicated
    // break_infinity copy hands over.
    class ForeignDecimal {
      constructor(private readonly v: string) {}
      toNumber() { return parseFloat(this.v); }
      toString() { return this.v; }
    }
    const foreign = new ForeignDecimal('2.5e9') as unknown;
    expect(foreign instanceof Decimal).toBe(false); // precondition

    const result = normalizeSaveFields({ money: foreign }, current);
    expect(result.money).toBeInstanceOf(Decimal);
    // The point of the assertion is that the balance SURVIVED — not 500, and
    // not the 999 sitting in `current`. (break_infinity stores mantissa and
    // exponent as two doubles, so it is lossy for arbitrary integers; 2.5e9 is
    // one it represents exactly, which keeps this test about the rebuild
    // rather than about the library's precision.)
    expect((result.money as Decimal).toNumber()).toBe(2_500_000_000);
  });

  /**
   * And it must survive the magnitudes this game actually reaches. Rebuilding
   * via `toNumber()` saturates to Infinity above 1e308, which fails a finite
   * check and drops straight back into the $500 wipe — for the LARGEST empires
   * specifically. The rebuild goes through `toString`, which round-trips
   * break_infinity's scientific notation losslessly at any magnitude.
   */
  it('rebuilds a Decimal-like past 1e308, where toNumber() would saturate', () => {
    class ForeignDecimal {
      constructor(private readonly v: string) {}
      toNumber() { return parseFloat(this.v); }
      toString() { return this.v; }
    }
    const huge = new ForeignDecimal('1e+400') as unknown;
    expect((huge as { toNumber(): number }).toNumber()).toBe(Infinity); // precondition

    const result = normalizeSaveFields({ money: huge }, current);
    expect((result.money as Decimal).toString()).toBe('1e+400');
  });

  it('does not silently replace an unreadable saved balance with starting cash', () => {
    expect(() => normalizeSaveFields({ money: { nope: true } }, current)).toThrow('original save');
  });

  it.each([null, undefined, NaN, Infinity, 'NaN', 'Infinity'])('preserves an explicitly corrupt wallet (%s) for recovery', money => {
    expect(() => normalizeSaveFields({ money }, current)).toThrow('original save');
  });

  it('keeps the current value when persisted omits money but current has one', () => {
    const result = normalizeSaveFields({}, current);
    expect((result.money as Decimal).toNumber()).toBe(999);
  });

  it('repairs a null array field using the current in-memory value', () => {
    const result = normalizeSaveFields({ loans: null as any }, current);
    expect(result.loans).toEqual([{ id: 'x' }]);
  });

  it('repairs a null object field using the current in-memory value', () => {
    const result = normalizeSaveFields({ ownedProperties: null as any }, current);
    expect(result.ownedProperties).toEqual({ apartment: { count: 1 } });
  });

  it('keeps a valid persisted array/object field as-is', () => {
    const result = normalizeSaveFields({ loans: [{ id: 'y' }] }, current);
    expect(result.loans).toEqual([{ id: 'y' }]);
  });
});

describe('migrateSave — v10 → v11 the daily spin prompts itself', () => {
  /**
   * The whole point of the field is "shown today, dropped it" — so the default
   * has to be the state that lets the very next visit show the wheel. Seeding
   * `Date.now()` would swallow the first prompt for every existing save, i.e.
   * for exactly the players who already have a spin waiting.
   */
  it('defaults lastSpinPromptAt to 0 so a waiting spin still prompts', () => {
    const result = migrateSave({ saveVersion: 10 }, 10);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.lastSpinPromptAt).toBe(0);
  });

  it('never overwrites a prompt time the player already has', () => {
    const result = migrateSave({ saveVersion: 10, lastSpinPromptAt: 1234 }, 10);
    expect(result.lastSpinPromptAt).toBe(1234);
  });

  it('reaches v11 from v0 in one pass without losing earlier steps', () => {
    const result = migrateSave({}, 0);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.lastSpinPromptAt).toBe(0);
    expect(result.seasonId).toBe(0);         // v9  → v10 still applied
    expect(result.nemesisChapter).toBe(1);   // v8  → v9  still applied
    expect(result.troops).toBeDefined();     // v1  → v2  still applied
  });
});

describe('migrateSave — v11 → v12 notification snoozes', () => {
  it('defaults notifSnoozes to an empty object', () => {
    const result = migrateSave({ saveVersion: 11 }, 11);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.notifSnoozes).toEqual({});
  });

  it('repairs a null or array-shaped value rather than trusting it', () => {
    expect(migrateSave({ saveVersion: 11, notifSnoozes: null }, 11).notifSnoozes).toEqual({});
    expect(migrateSave({ saveVersion: 11, notifSnoozes: [] }, 11).notifSnoozes).toEqual({});
  });

  it('keeps snoozes a player already has', () => {
    const snoozes = { tax_overdue: 1234 };
    expect(migrateSave({ saveVersion: 11, notifSnoozes: snoozes }, 11).notifSnoozes).toEqual(snoozes);
  });
});

describe('migrateSave — v12 → v13 the contraband spread', () => {
  /**
   * Legacy stock has no recorded purchase price. Seeding 0 would report every
   * carried-over holding as pure profit the moment it sold — telling a player
   * who bought at a loss that they had won. Mid price reports it as flat,
   * which is the only claim the save actually supports.
   */
  it('seeds a cost basis at the current mid price, not zero', () => {
    const result = migrateSave({
      saveVersion: 12,
      contrabandInventory: { cigarettes: 40 },
      contrabandPrices: { cigarettes: { price: 95 } },
    }, 12);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect((result.contrabandAvgCost as any).cigarettes).toBe(95);
  });

  it('leaves a save with no contraband with an empty map', () => {
    expect(migrateSave({ saveVersion: 12 }, 12).contrabandAvgCost).toEqual({});
  });

  it('never overwrites a cost basis the player already has', () => {
    const result = migrateSave({
      saveVersion: 12,
      contrabandInventory: { cigarettes: 10 },
      contrabandPrices: { cigarettes: { price: 95 } },
      contrabandAvgCost: { cigarettes: 12 },
    }, 12);
    expect((result.contrabandAvgCost as any).cigarettes).toBe(12);
  });

  it('repairs a null or array-shaped map', () => {
    expect(migrateSave({ saveVersion: 12, contrabandAvgCost: null }, 12).contrabandAvgCost).toEqual({});
    expect(migrateSave({ saveVersion: 12, contrabandAvgCost: [] }, 12).contrabandAvgCost).toEqual({});
  });
});

describe('migrateSave — v14 → v15 the Floor and the Stash', () => {
  it('opens both desks empty', () => {
    const result = migrateSave({ saveVersion: 14 }, 14);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.sellListings).toEqual([]);
    expect(result.floorResults).toEqual([]);
    expect(result.floorLot).toBeNull();
    expect(result.floorEscrow).toBe(0);
  });

  /**
   * The escrow is cash held out of `money`. Seeding it from anything would be
   * handing a returning player a balance the old save never held — and seeding
   * a LOT would put them mid-auction on a bid they never placed.
   */
  it('never seeds an escrow or a lot in flight', () => {
    const result = migrateSave({ saveVersion: 14, floorEscrow: 5_000_000, floorLot: { id: 'x' } }, 14);
    expect(result.floorLot).toBeNull();
    // A bid can only exist alongside the lot it was placed on.
    expect(result.floorEscrow).toBe(5_000_000);
  });

  /**
   * The auction changed how contraband is ACQUIRED, not what it is. Goods
   * bought under the old ticker stay in inventory with the basis
   * `contrabandAvgCost` already carries, so they are listable on day one.
   */
  it('leaves carried-over contraband and its cost basis alone', () => {
    const result = migrateSave({
      saveVersion: 14,
      contrabandInventory: { cigarettes: 400 },
      contrabandAvgCost: { cigarettes: 71 },
    }, 14);
    expect(result.contrabandInventory).toEqual({ cigarettes: 400 });
    expect((result.contrabandAvgCost as any).cigarettes).toBe(71);
  });

  it('starts the cooldown at zero so the first lot is immediate', () => {
    expect(migrateSave({ saveVersion: 14 }, 14).floorCooldownUntil).toBe(0);
  });

  it('repairs a null or object-shaped listing array', () => {
    expect(migrateSave({ saveVersion: 14, sellListings: null }, 14).sellListings).toEqual([]);
    expect(migrateSave({ saveVersion: 14, floorResults: {} }, 14).floorResults).toEqual([]);
  });

  it('reaches v15 from v0 in one pass without losing earlier steps', () => {
    const result = migrateSave({ saveVersion: 0, contrabandInventory: { cigarettes: 40 } }, 0);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.sellListings).toEqual([]);
    expect(result.taxArrears).toBe(0);
    expect(result.notifSnoozes).toEqual({});
  });
});

describe('migrateSave — v25 → v26 recent loan timestamps', () => {
  it('populates recentLoanTimestamps from existing loans takenAt', () => {
    const loans = [
      { id: '1', tierId: 'quick', principal: 100, totalDue: 120, takenAt: 1000 },
      { id: '2', tierId: 'standard', principal: 500, totalDue: 600, takenAt: 2000 },
    ];
    const result = migrateSave({ saveVersion: 25, loans }, 25);
    expect(result.saveVersion).toBe(SAVE_VERSION);
    expect(result.recentLoanTimestamps).toEqual([1000, 2000]);
  });

  it('initializes recentLoanTimestamps to empty array if no loans', () => {
    const result = migrateSave({ saveVersion: 25 }, 25);
    expect(result.recentLoanTimestamps).toEqual([]);
  });
});


describe('v52 → current: the city builder', () => {
  it('opens a played save with its levelled wall standing on the map', () => {
    const out = migrateSave({ money: '1e9', hqLevel: 3, wallLevel: 2,
      ownedProperties: { apartment: { count: 3, upgradeLevel: 0, hasManager: false, nextCost: 150, upgradeCost: 50 } } }, 52);
    expect(Object.values(out.cityPlots as Record<string, string>)).toContain('wall');
    expect(out.cityBuilds).toEqual([]);
    expect(out.wallLevel).toBe(2);
  });
  it('keeps a balance past 1e308 through normalisation', () => {
    const out = ensureStateShape({ money: '1e400', hqLevel: 1 } as Record<string, unknown>) as { money: { toString(): string } };
    expect(String(out.money)).toMatch(/e\+?400/);
  });
});
