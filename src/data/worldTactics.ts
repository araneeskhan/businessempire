import { emptyWorldArmy, WORLD_UNITS, WORLD_CAMPAIGN_UNITS, WORLD_ALL_UNITS, worldUnitCount, worldUnitsFor, type WorldAccount, type WorldArmy, type WorldReport } from './world';

export type WorldTerrain = 'plains' | 'urban' | 'highlands';
export const WORLD_TERRAIN = {
  plains: { name: 'Open plains', infantry: 1, armor: 1.15, artillery: 1, raider: 1.05, warden: 1, defense: 1, supplies: 1 },
  urban: { name: 'Urban district', infantry: 1.15, armor: 0.85, artillery: 1.05, raider: 1.1, warden: 1.05, defense: 1.1, supplies: 1.1 },
  highlands: { name: 'Highlands', infantry: 1.05, armor: 0.8, artillery: 1.15, raider: 1, warden: 1.1, defense: 1.12, supplies: 1.15 },
};
// Public terrain only; the server owns all actual combat outcomes.
export function worldTerrain(x: number, y: number): WorldTerrain {
  return (['plains', 'urban', 'highlands'] as const)[(Math.floor(x / 8) + Math.floor(y / 8) * 2) % 3];
}
export function terrainPower(army: WorldArmy, terrain: WorldTerrain) {
  const r = WORLD_TERRAIN[terrain];
  return army.infantry * 4 * r.infantry + army.armor * 11 * r.armor + army.artillery * 8 * r.artillery
    + worldUnitCount(army,'raider') * 7 * r.raider + worldUnitCount(army,'warden') * 5 * r.warden;
}
export function reserveIssue(account: WorldAccount, army: WorldArmy): string | null {
  const reserves = account.defense_reserve ?? emptyWorldArmy();
  const unit = WORLD_ALL_UNITS.find(u => worldUnitCount(army,u) > 0 && worldUnitCount(account.troops,u) - worldUnitCount(army,u) < worldUnitCount(reserves,u));
  return unit ? `Keep ${reserves[unit]} ${unit === 'spy' ? 'operatives' : unit} at home, or change your reserve order` : null;
}

/** Only ready troops beyond the player's home reserve can be dispatched. */
export function marchableArmy(account: WorldAccount): WorldArmy {
  const available = emptyWorldArmy();
  for (const unit of worldUnitsFor(account)) available[unit] = Math.max(0, worldUnitCount(account.troops,unit) - (account.defense_reserve?.[unit] ?? 0));
  return available;
}
export function intelligenceBounds(report: WorldReport, now: number): { low: WorldArmy; high: WorldArmy } | null {
  if (!report.expires_at || !Number.isFinite(Date.parse(report.expires_at)) || Date.parse(report.expires_at) <= now) return null;
  const low = report.enemy_army_min ?? report.enemy_army, high = report.enemy_army_max ?? report.enemy_army;
  const captured = Date.parse(report.captured_at ?? report.created_at);
  if (!low || !high || !Number.isFinite(captured) || Date.parse(report.expires_at) <= captured) return null;
  // A partial or corrupt report cannot give a trustworthy forecast. Do not
  // substitute zero for unknown enemy troops or let NaN reach the UI.
  const units = [...WORLD_UNITS, ...WORLD_CAMPAIGN_UNITS.filter(unit => low[unit] != null || high[unit] != null)];
  if (!units.every(u => low[u] != null && high[u] != null && Number.isSafeInteger(low[u]) && worldUnitCount(low,u) >= 0
    && Number.isSafeInteger(high[u]) && worldUnitCount(high,u) >= worldUnitCount(low,u))) return null;
  const drift = Math.min(0.3, Math.max(0, now - captured) / 600_000 * 0.3);
  return { low: Object.fromEntries(units.map(u => [u, Math.max(0, Math.floor(worldUnitCount(low,u) * (1 - drift)))])) as WorldArmy,
    high: Object.fromEntries(units.map(u => [u, Math.ceil(worldUnitCount(high,u) * (1 + drift))])) as WorldArmy };
}

/** Prefer the most recently observed valid report, regardless of array order. */
export function latestIntelligence(reports: readonly WorldReport[], targetCode: string, now: number): WorldReport | undefined {
  let latest: WorldReport | undefined;
  let latestCaptured = -Infinity;
  for (const report of reports) {
    if (report.target_code !== targetCode || !intelligenceBounds(report, now)) continue;
    const captured = Date.parse(report.captured_at ?? report.created_at);
    if (captured > latestCaptured) { latest = report; latestCaptured = captured; }
  }
  return latest;
}
