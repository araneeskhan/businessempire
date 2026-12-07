import { compositionPower } from './combat';
import {
  WILD_BONUS_CAP, WILD_BY_ID, WILD_LEVEL_HQ, WILD_TILES, sanitizeWildTiles, wildAttackBlocker,
  wildBonuses, wildHoldLimit, wildTileOpen,
} from './wilderness';

it('has five levels of each kind, with garrisons that grow with level', () => {
  expect(WILD_TILES).toHaveLength(15);
  for (const kind of ['farm', 'quarry', 'oilfield'] as const) {
    const powers = WILD_TILES.filter(t => t.kind === kind).map(t => compositionPower(t.army));
    expect(powers).toEqual([...powers].sort((a, b) => a - b));
    expect(new Set(powers).size).toBe(5);
  }
});

it('opens with the Army and grows one tile per HQ level, capped at six', () => {
  expect(wildHoldLimit(1)).toBe(0);
  expect(wildHoldLimit(2)).toBe(1);
  expect(wildHoldLimit(5)).toBe(4);
  expect(wildHoldLimit(12)).toBe(6);
  expect(wildTileOpen(WILD_BY_ID.wild_farm_1, WILD_LEVEL_HQ[1])).toBe(true);
  expect(wildTileOpen(WILD_BY_ID.wild_farm_3, WILD_LEVEL_HQ[3] - 1)).toBe(false);
});

it('turns held tiles into a capped production bonus on the right resource', () => {
  expect(wildBonuses({ wild_farm_3: { heldAt: 1 }, wild_quarry_1: { heldAt: 1 } })).toEqual({ food: 0.15, materials: 0.05, fuel: 0 });
  const every = Object.fromEntries(WILD_TILES.map(t => [t.id, { heldAt: 1 }]));
  const b = wildBonuses(every);
  for (const v of Object.values(b)) expect(v).toBeLessThanOrEqual(WILD_BONUS_CAP);
});

it('says why a tile cannot be attacked', () => {
  const held = { wild_farm_1: { heldAt: 1 } };
  expect(wildAttackBlocker(WILD_BY_ID.wild_farm_1, held, 6)).toBe('held');
  expect(wildAttackBlocker(WILD_BY_ID.wild_farm_5, held, 6)).toBe('locked');
  expect(wildAttackBlocker(WILD_BY_ID.wild_quarry_1, held, 2)).toBe('full');
  expect(wildAttackBlocker(WILD_BY_ID.wild_quarry_1, held, 3)).toBeNull();
});

it('keeps only real tiles when loading a save', () => {
  expect(sanitizeWildTiles({ wild_farm_1: { heldAt: 5 }, bogus: { heldAt: 5 }, wild_farm_2: { heldAt: 'x' } })).toEqual({ wild_farm_1: { heldAt: 5 } });
  expect(sanitizeWildTiles(null)).toEqual({});
});
