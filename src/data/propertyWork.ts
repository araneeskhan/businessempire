import { PROPERTY_CATALOG, type OwnedProperty, type PropertyTier } from './properties';

export const FIRST_PROPERTY_PURCHASE_MS = 150_000;
export const ADDITIONAL_PROPERTY_PURCHASE_MS = 90_000;
const WORK_COMPLEXITY: Record<PropertyTier, number> = { apartment: 0, office: 1, mall: 2, skyscraper: 3, hotel: 3,
  casino: 4, airport: 5, space_station: 7, megayacht: 4, private_island: 5, oil_empire: 6, tech_megacorp: 7 };
function complexity(id: string): number {
  const def = PROPERTY_CATALOG.find(p => p.id === id);
  return def ? WORK_COMPLEXITY[def.tier] : 0;
}
export function propertyPurchaseDurationMs(id: string, firstOfType: boolean): number {
  return (firstOfType ? FIRST_PROPERTY_PURCHASE_MS : ADDITIONAL_PROPERTY_PURCHASE_MS)
    + complexity(id) * (firstOfType ? 30_000 : 20_000);
}
export function propertyUpgradeDurationMs(id: string, currentLevel: number): number {
  const level = Number.isFinite(currentLevel) ? Math.max(0, Math.min(5, Math.floor(currentLevel))) : 0;
  return (25 + complexity(id) * 5 + level * 5) * 1000;
}
export interface PropertyPurchaseJob {
  propertyId: string;
  quantity: number;
  cost: number;
  nextCost: number;
  xp: number;
  startedAt: number;
  completesAt: number;
  firstOfType: boolean;
}
export interface PropertyRefurbishmentJob {
  propertyId: string;
  cost: number;
  fromCondition: number;
  startedAt: number;
  completesAt: number;
}
export interface PropertyUpgradeJob {
  propertyId: string; cost: number; fromLevel: number; nextUpgradeCost: number; startedAt: number; completesAt: number;
}
export interface PropertyWorkCompletion { propertyId: string; kind: 'purchase' | 'refurbishment' | 'upgrade'; quantity: number; }

function validJob(value: unknown, id: string): value is Record<string, number | string | boolean> {
  if (!value || typeof value !== 'object' || !PROPERTY_CATALOG.some(p => p.id === id)) return false;
  const job = value as Record<string, unknown>;
  return job.propertyId === id
    && ['cost', 'startedAt', 'completesAt'].every(key => typeof job[key] === 'number' && Number.isFinite(job[key]) && (job[key] as number) >= 0)
    && (job.cost as number) > 0 && (job.completesAt as number) > (job.startedAt as number);
}
export function normalizePropertyPurchases(value: unknown): Record<string, PropertyPurchaseJob> {
  const result: Record<string, PropertyPurchaseJob> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [id, job] of Object.entries(value)) {
    if (!validJob(job, id) || typeof job.quantity !== 'number' || !Number.isSafeInteger(job.quantity) || job.quantity < 1 || job.quantity > 1000
      || typeof job.nextCost !== 'number' || !Number.isFinite(job.nextCost) || job.nextCost <= 0
      || typeof job.xp !== 'number' || !Number.isFinite(job.xp) || job.xp < 0 || typeof job.firstOfType !== 'boolean') continue;
    result[id] = { propertyId: id, quantity: job.quantity, cost: job.cost as number, nextCost: job.nextCost,
      xp: job.xp, startedAt: job.startedAt as number, completesAt: job.completesAt as number, firstOfType: job.firstOfType };
  }
  return result;
}
export function normalizePropertyRefurbishments(value: unknown): Record<string, PropertyRefurbishmentJob> {
  const result: Record<string, PropertyRefurbishmentJob> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [id, job] of Object.entries(value)) {
    if (!validJob(job, id) || typeof job.fromCondition !== 'number' || !Number.isFinite(job.fromCondition)
      || job.fromCondition < 0 || job.fromCondition >= 100) continue;
    result[id] = { propertyId: id, cost: job.cost as number, fromCondition: job.fromCondition,
      startedAt: job.startedAt as number, completesAt: job.completesAt as number };
  }
  return result;
}
export function normalizePropertyUpgrades(value: unknown): Record<string, PropertyUpgradeJob> {
  const result: Record<string, PropertyUpgradeJob> = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [id, job] of Object.entries(value)) {
    if (!validJob(job, id) || typeof job.fromLevel !== 'number' || !Number.isSafeInteger(job.fromLevel) || job.fromLevel < 0
      || typeof job.nextUpgradeCost !== 'number' || !Number.isFinite(job.nextUpgradeCost) || job.nextUpgradeCost <= 0) continue;
    result[id] = { propertyId: id, cost: job.cost as number, fromLevel: job.fromLevel, nextUpgradeCost: job.nextUpgradeCost,
      startedAt: job.startedAt as number, completesAt: job.completesAt as number };
  }
  return result;
}
export function refurbishmentDurationMs(condition: number, propertyId = 'apartment'): number {
  const missing = Math.min(100, Math.max(0, 100 - (Number.isFinite(condition) ? condition : 100)));
  return Math.round(45 + 90 * missing / 100 + complexity(propertyId) * 15) * 1000;
}
export function purchaseStage(progress: number): string {
  if (progress < 0.2) return 'Buying...';
  if (progress < 0.5) return 'Getting paperwork ready';
  if (progress < 0.8) return 'Signing contracts';
  return 'Finalizing ownership';
}
export function refurbishmentStage(progress: number): string {
  if (progress < 0.2) return 'Preparing the property';
  if (progress < 0.75) return 'Repairs in progress';
  return 'Final inspection';
}
export function propertyUpgradeStage(progress: number): string {
  if (progress < 0.2) return 'Preparing expansion plans';
  if (progress < 0.75) return 'Improvement work underway';
  return 'Commissioning improvements';
}
export function applyPropertyUpgrade(owned: OwnedProperty, job: PropertyUpgradeJob): OwnedProperty {
  return owned.upgradeLevel === job.fromLevel
    ? { ...owned, upgradeLevel: job.fromLevel + 1, upgradeCost: job.nextUpgradeCost } : owned;
}
export function applyPropertyPurchase(owned: OwnedProperty | undefined, job: PropertyPurchaseJob): OwnedProperty {
  const def = PROPERTY_CATALOG.find(p => p.id === job.propertyId)!;
  return owned
    ? { ...owned, count: owned.count + job.quantity, nextCost: job.nextCost }
    : { id: job.propertyId, count: job.quantity, upgradeLevel: 0, hasManager: false,
        upgradeCost: Math.floor(def.cost * 12), nextCost: job.nextCost, condition: 100 };
}

/** Split the capped offline window at closings and repairs; no pre-closing rent. */
export function propertyWorkOfflineIncome(
  owned: Record<string, OwnedProperty>, purchases: Record<string, PropertyPurchaseJob>,
  refurbishments: Record<string, PropertyRefurbishmentJob>, start: number, end: number,
  earn: (properties: Record<string, OwnedProperty>, seconds: number, at: number) => number,
  upgrades: Record<string, PropertyUpgradeJob> = {},
): number {
  const events = [
    ...Object.values(purchases).map(job => ({ at: job.completesAt, apply: (props: Record<string, OwnedProperty>) => { props[job.propertyId] = applyPropertyPurchase(props[job.propertyId], job); } })),
    ...Object.values(refurbishments).map(job => ({ at: job.completesAt, apply: (props: Record<string, OwnedProperty>) => { if (props[job.propertyId]) props[job.propertyId] = { ...props[job.propertyId], condition: 100 }; } })),
    ...Object.values(upgrades).map(job => ({ at: job.completesAt, apply: (props: Record<string, OwnedProperty>) => {
      if (props[job.propertyId]) props[job.propertyId] = applyPropertyUpgrade(props[job.propertyId], job);
    } })),
  ].filter(e => e.at <= end).sort((a, b) => a.at - b.at);
  if (!events.length) return earn(owned, Math.max(0, end - start) / 1000, start);
  const props = { ...owned };
  let cursor = start; let total = 0;
  for (const event of events) {
    const boundary = Math.max(start, event.at);
    if (boundary > cursor) total += earn(props, (boundary - cursor) / 1000, cursor);
    event.apply(props); cursor = boundary;
  }
  return total + earn(props, Math.max(0, end - cursor) / 1000, cursor);
}
