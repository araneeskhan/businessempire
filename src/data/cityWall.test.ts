import { WALL_LEVELS, MAX_WALL_LEVEL, WALL_HQ_OFFSET, WALL_COST_SHARE, canBuildWall, clampWallLevel, lootAfterWall, nextWall, wallDefenseBonus, wallLootGuard } from './cityWall';
import { HQ_LEVELS, HQ_MAX_LEVEL } from './empireHQ';

describe('city wall ladder', () => {
  it('every level opens on a real HQ level, priced from that HQ upgrade', () => {
    expect(WALL_LEVELS).toHaveLength(MAX_WALL_LEVEL);
    for (const w of WALL_LEVELS) {
      expect(w.minHQLevel).toBe(w.level + WALL_HQ_OFFSET);
      expect(w.minHQLevel).toBeLessThanOrEqual(HQ_MAX_LEVEL);
      const hq = HQ_LEVELS.find(l => l.level === w.minHQLevel)!;
      expect(w.cost).toBe(Math.round(hq.cost * WALL_COST_SHARE));
      expect(w.cost).toBeGreaterThan(0);
    }
  });
  it('effects grow with level and stay bounded', () => {
    for (let l = 1; l <= MAX_WALL_LEVEL; l++) {
      expect(wallDefenseBonus(l)).toBeGreaterThan(wallDefenseBonus(l - 1));
      expect(wallLootGuard(l)).toBeGreaterThan(wallLootGuard(l - 1));
    }
    expect(wallLootGuard(MAX_WALL_LEVEL)).toBeLessThan(1);
    expect(wallDefenseBonus(0)).toBe(0);
    expect(lootAfterWall(1000, 0)).toBe(1000);
    expect(lootAfterWall(1000, MAX_WALL_LEVEL)).toBe(Math.floor(1000 * (1 - wallLootGuard(MAX_WALL_LEVEL))));
    expect(lootAfterWall(NaN, 3)).toBe(0);
  });
  it('clamps junk levels', () => {
    expect(clampWallLevel(undefined)).toBe(0);
    expect(clampWallLevel(-4)).toBe(0);
    expect(clampWallLevel(99)).toBe(MAX_WALL_LEVEL);
    expect(nextWall(MAX_WALL_LEVEL)).toBeNull();
  });
  it('building checks HQ before cash', () => {
    const first = WALL_LEVELS[0];
    expect(canBuildWall(0, first.minHQLevel - 1, 1e15)).toMatchObject({ ok: false, blocker: 'hq' });
    expect(canBuildWall(0, first.minHQLevel, first.cost - 1)).toMatchObject({ ok: false, blocker: 'cash' });
    expect(canBuildWall(0, first.minHQLevel, first.cost)).toMatchObject({ ok: true });
    expect(canBuildWall(MAX_WALL_LEVEL, 12, 1e15)).toMatchObject({ ok: false, blocker: 'max' });
  });
});
