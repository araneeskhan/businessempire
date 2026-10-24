/**
 * STATE INTEGRITY & RUNTIME SAFETY REGRESSION SUITE
 *
 * 1. Save-shape test:
 *    Ensures ensureStateShape / normalizeSaveFields guarantees every map, record,
 *    and array field is defined, preventing "TypeError: Cannot convert undefined value to object".
 *
 * 2. Selector robustness test:
 *    Asserts that core selectors never throw even if object maps are undefined at runtime.
 *
 * 3. Three-list drift test:
 *    Asserts GameState, partialize, and SAVE_KEYS agree on all persisted keys,
 *    failing immediately if a new persisted field drifts.
 */
import { ensureStateShape, normalizeSaveFields, ARRAY_FIELDS, OBJECT_FIELDS } from './saveMigration';
import { SAVE_KEYS } from '../hooks/useCloudSync';
import { useGameStore, useHydrationStore } from './gameStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { throttledStorage } from './throttledStorage';
import { selectLedger } from './ledgerSelector';
import { selectAnalystBoard } from './analystSelector';
import { selectCommandBoard } from './commandSelector';
import { selectNotifications } from './notificationSelector';
import { goalProgressState } from './goalSelector';
import { getClaimableGoals } from '../data/goals';
import { D } from '../lib/num';
import type { GameState } from './types';

describe('State Integrity — Save Shape Guarantee', () => {
  it('keeps corrupt bytes untouched during real hydration and exposes a recoverable error', async () => {
    const original = useGameStore.getState();
    try {
      useGameStore.setState({ _hasHydrated: false });
      await throttledStorage.flush();
      const corrupt = '{"state":{"money":null},"version":0';
      await AsyncStorage.setItem('business-empire-v2', corrupt);
      await useGameStore.persist.rehydrate();
      expect(useGameStore.getState()._hasHydrated).toBe(false);
      expect(useHydrationStore.getState().error).toBeTruthy();
      expect(await AsyncStorage.getItem('business-empire-v2')).toBe(corrupt);
    } finally {
      useGameStore.setState(original, true);
      await throttledStorage.flush();
      useHydrationStore.setState({ error: null });
    }
  });

  it('opens an empty first-install save without throwing', () => {
    const baseline = useGameStore.getInitialState() as unknown as Record<string, unknown>;
    expect(() => normalizeSaveFields(undefined, baseline)).not.toThrow();
    expect(() => normalizeSaveFields(null, baseline)).not.toThrow();
  });

  it('blocks malformed nested entities instead of loading a ticking crash or silently wiping them', () => {
    const baseline = useGameStore.getInitialState() as unknown as Record<string, unknown>;
    for (const save of [
      { ownedProperties: { apartment: null } }, { trainingQueue: [null] },
      { activeHealing: [{ classId: 'infantry', count: NaN, readyAt: 123 }] },
      { stockPrices: { TECH: { price: 100, history: 'bad' } } },
      { ownedFleets: { taxis: { count: 3, level: Infinity } } },
    ]) expect(() => normalizeSaveFields(save, baseline)).toThrow('original save');
  });
  it('guarantees defined values for every array and object field when keys are missing or null', () => {
    const emptySave = {};
    const shaped = ensureStateShape(emptySave);

    for (const arrField of ARRAY_FIELDS) {
      expect(Array.isArray((shaped as any)[arrField])).toBe(true);
    }

    for (const objField of OBJECT_FIELDS) {
      const val = (shaped as any)[objField];
      expect(val).toBeDefined();
      expect(val).not.toBeNull();
      expect(typeof val).toBe('object');
      expect(Array.isArray(val)).toBe(false);
    }
  });

  it('repairs any individual field deleted from a full save', () => {
    const fullState = useGameStore.getState() as unknown as Record<string, unknown>;
    const partializeFn = useGameStore.persist.getOptions().partialize;
    const baseSave = (partializeFn ? partializeFn(fullState as any) : { ...fullState }) as Record<string, unknown>;

    for (const key of [...ARRAY_FIELDS, ...OBJECT_FIELDS]) {
      const mutilated: Record<string, unknown> = { ...baseSave };
      delete (mutilated as any)[key];
      const repaired = ensureStateShape(mutilated);
      expect((repaired as any)[key]).toBeDefined();
      expect((repaired as any)[key]).not.toBeNull();
    }
  });
});

describe('State Integrity — Selector Robustness', () => {
  function makeRobustState(): GameState {
    const s = {
      ...useGameStore.getInitialState(),
      money: D(1000),
      totalEarned: D(1000),
      netWorth: () => 1000,
      incomePerSecond: () => D(10),
      stockPortfolioValue: () => 0,
      transportIncomePerSec: () => 0,
      suppliesPerSec: () => 0,
      armyUpkeepPerSec: () => 0,
      armyPower: () => 0,
      heroAttackBonus: () => 0,
      heroDefenseBonus: () => 0,
      heroHealthBonus: () => 0,
      heroPower: () => 0,
      totalActiveHeroPower: () => 0,
      isDailyBonusReady: () => false,
      shouldPromptDailySpin: () => false,
      maintenanceCostPerSecond: () => 0,
    } as unknown as GameState;
    return s;
  }

  it('runs all selectors without throwing when object maps are undefined', () => {
    const corruptState = makeRobustState();

    const mapsToCorrupt: (keyof GameState)[] = [
      'ownedProperties',
      'ownedSubBusinesses',
      'stockHoldings',
      'stockPrices',
      'stockAvgCost',
      'ownedFleets',
      'troops',
      'hospital',
      'notifSnoozes',
      'activeSynergies',
      'militaryResearchLevels',
      'armyPresets',
      'heroXp',
      'shortHoldings',
      'contrabandInventory',
      'contrabandPrices',
    ];

    for (const key of mapsToCorrupt) {
      (corruptState as any)[key] = undefined;
    }

    expect(() => goalProgressState(corruptState)).not.toThrow();
    const progress = goalProgressState(corruptState);

    expect(() => getClaimableGoals(corruptState.claimedGoalIds ?? [], progress)).not.toThrow();
    expect(() => selectLedger(corruptState)).not.toThrow();
    expect(() => selectAnalystBoard(corruptState)).not.toThrow();
    expect(() => selectCommandBoard(corruptState)).not.toThrow();
    expect(() => selectNotifications(corruptState)).not.toThrow();
  });
});

describe('State Integrity — Three-List Drift Guard', () => {
  it('asserts partialize and SAVE_KEYS agree on all persisted keys', () => {
    const fullState = useGameStore.getState() as unknown as Record<string, unknown>;
    const partializeFn = useGameStore.persist.getOptions().partialize;
    expect(partializeFn).toBeDefined();

    const partialized = partializeFn!(fullState as any) as Record<string, unknown>;
    const partializeKeys = new Set(Object.keys(partialized));
    const saveKeysSet = new Set<string>(SAVE_KEYS);

    const partializeOnlyAllowed = new Set(['saveVersion']);
    const saveKeysOnlyAllowed = new Set<string>([]);

    const missingFromSaveKeys = [...partializeKeys].filter(
      k => !saveKeysSet.has(k) && !partializeOnlyAllowed.has(k),
    );
    const missingFromPartialize = [...saveKeysSet].filter(
      k => !partializeKeys.has(k) && !saveKeysOnlyAllowed.has(k),
    );

    expect(missingFromSaveKeys).toEqual([]);
    expect(missingFromPartialize).toEqual([]);
  });

  it('asserts every persisted array and object key is included in ARRAY_FIELDS or OBJECT_FIELDS', () => {
    const fullState = useGameStore.getState() as unknown as Record<string, unknown>;
    const arrSet = new Set<string>(ARRAY_FIELDS);
    const objSet = new Set<string>(OBJECT_FIELDS);
    const partializeFn = useGameStore.persist.getOptions().partialize;
    const partialized = partializeFn!(fullState as any) as Record<string, unknown>;
    const missingArr: string[] = [];
    const missingObj: string[] = [];

    const knownStructs = new Set(['activeElection', 'taxPeriod']);

    for (const [key, value] of Object.entries(partialized)) {
      if (knownStructs.has(key)) continue;
      if (Array.isArray(value)) {
        if (!arrSet.has(key)) missingArr.push(key);
      } else if (value !== null && typeof value === 'object' && !(value as any).toNumber && !(value as any).d) {
        if (!objSet.has(key)) missingObj.push(key);
      }
    }

    expect(missingArr).toEqual([]);
    expect(missingObj).toEqual([]);
  });
});
