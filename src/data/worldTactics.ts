import { emptyWorldArmy, WORLD_UNITS, type WorldAccount, type WorldArmy, type WorldReport } from './world';

export type WorldTerrain = 'plains' | 'urban' | 'highlands';
export const WORLD_TERRAIN: Record<WorldTerrain, { name: string; infantry: number; armor: number; artillery: number; defense: number; supplies: number }> = {
  plains: { name: 'Open plains', infantry: 1, armor: 1.15, artillery: 1, defense: 1, supplies: 1 },
  urban: { name: 'Urban district', infantry: 1.15, armor: 0.85, artillery: 1.05, defense: 1.1, supplies: 1.1 },
  highlands: { name: 'Highlands', infantry: 1.05, armor: 0.8, artillery: 1.15, defense: 1.12, supplies: 1.15 },
};
// Public terrain only; the server owns all actual combat outcomes.
export function worldTerrain(x: number, y: number): WorldTerrain {
  return (['plains', 'urban', 'highlands'] as const)[(Math.floor(x / 8) + Math.floor(y / 8) * 2) % 3];
}
export function terrainPower(army: WorldArmy, terrain: WorldTerrain) {
  const r = WORLD_TERRAIN[terrain];
  return army.infantry * 4 * r.infantry + army.armor * 11 * r.armor + army.artillery * 8 * r.artillery;
}
export function reserveIssue(account: WorldAccount, army: WorldArmy): string | null {
  const reserves = account.defense_reserve ?? emptyWorldArmy();
  const unit = WORLD_UNITS.find(u => army[u] > 0 && account.troops[u] - army[u] < reserves[u]);
  return unit ? `Keep ${reserves[unit]} ${unit === 'spy' ? 'operatives' : unit} at home, or change your reserve order` : null;
}
export function intelligenceBounds(report: WorldReport, now: number): { low: WorldArmy; high: WorldArmy } | null {
  if (!report.expires_at || !Number.isFinite(Date.parse(report.expires_at)) || Date.parse(report.expires_at) <= now) return null;
  const low = report.enemy_army_min ?? report.enemy_army, high = report.enemy_army_max ?? report.enemy_army;
  const captured = Date.parse(report.captured_at ?? report.created_at);
  if (!low || !high || !Number.isFinite(captured)) return null;
  const drift = Math.min(0.3, Math.max(0, now - captured) / 600_000 * 0.3);
  return { low: Object.fromEntries(WORLD_UNITS.map(u => [u, Math.max(0, Math.floor(low[u] * (1 - drift)))])) as WorldArmy,
    high: Object.fromEntries(WORLD_UNITS.map(u => [u, Math.ceil(high[u] * (1 + drift))])) as WorldArmy };
}
