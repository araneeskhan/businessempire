import { ARMY_ITEMS, EXPEDITION_SITES, armyItemEntries, type ArmyItem, type ExpeditionKind } from './armyExpedition';
import type { WorldSnapshot } from './world';

export interface FieldLootRule {
  source: ExpeditionKind | 'raid';
  item: ArmyItem;
  chance: number;
  per_level: number;
  quantity: number;
  per_tier: number;
}

export function normalizeFieldLoot(value: unknown): FieldLootRule[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const valid = (n: unknown, min: number, max: number) => Number.isInteger(n) && Number(n) >= min && Number(n) <= max;
  const seen = new Set<string>();
  const rules: FieldLootRule[] = [];
  for (const row of value) {
    if (!row || (row.source !== 'raid' && !Object.hasOwn(EXPEDITION_SITES, row.source))
      || !Object.hasOwn(ARMY_ITEMS, row.item) || !valid(row.chance, 0, 100) || !valid(row.per_level, 0, 100)
      || !valid(row.quantity, 1, 100) || !valid(row.per_tier, 0, 5)) continue;
    const key = row.source + ':' + row.item;
    if (seen.has(key)) continue;
    seen.add(key);
    rules.push(row);
  }
  return rules.length ? rules : undefined;
}

export function fieldLootDrops(rules: readonly FieldLootRule[] | undefined, source: FieldLootRule['source'], level: number) {
  const tier = Number.isFinite(level) ? Math.max(1, Math.min(5, Math.floor(level))) : 1;
  return (rules ?? []).filter(row => row.source === source).map(row => ({
    id: row.item,
    quantity: row.quantity + (row.per_tier ? Math.floor(tier / row.per_tier) : 0),
    chance: Math.min(100, row.chance + row.per_level * tier),
  })).filter(drop => drop.chance > 0).sort((a, b) => b.chance - a.chance);
}

export function fieldLootHistory(snapshot: WorldSnapshot) {
  const expeditions = (snapshot.mining_receipts ?? []).map(receipt => ({
    id: receipt.id, time: receipt.created_at, silver: receipt.silver, items: armyItemEntries(receipt.items),
    label: EXPEDITION_SITES[receipt.site_type ?? 'mine']?.name ?? EXPEDITION_SITES.mine.name, level: receipt.level,
  }));
  const raids = (snapshot.reports ?? []).filter(report => report.kind === 'raid' && report.perspective === 'attacker').map(report => ({
    id: report.id, time: report.returned_at ?? report.created_at, silver: 0, items: armyItemEntries(report.items_delivered),
    label: 'Player raid', level: undefined,
  }));
  return [...expeditions, ...raids].filter(receipt => receipt.silver > 0 || receipt.items.length > 0)
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}

