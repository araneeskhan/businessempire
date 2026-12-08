import { COMBAT_CLASSES, TROOP_BY_ID, type CombatClassId } from './troops';
import { emptyComposition, type ArmyComposition, type SideMods } from './combat';
import { clampMetric, type DistrictId, type DistrictState } from './livingDistricts';
import { FLEET_CATALOG } from './transportation';

export type ControlRivalId = 'harbor_union' | 'glass_consortium' | 'iron_compact';
export type ConvoyRoute = 'direct' | 'express' | 'protected';
export type RivalResponse = 'patrol' | 'negotiate' | 'concede';
export interface ControlSite {
  districtId: DistrictId; stock: number; support: number; garrison: ArmyComposition;
  claimedAt: number; settledAt: number;
  /** Held by the one online army (Dec 2026): no home garrison is reserved. */
  worldBacked?: boolean;
}
export interface RivalPressure { districtId: DistrictId; openedAt: number; deadlineAt: number; }
export interface ControlRival {
  grudge: number; respect: number; truceUntil: number; intelUntil: number;
  nextMoveAt: number; pressure: RivalPressure | null; memory: string[];
}
export interface ControlConvoy {
  id: string; districtId: DistrictId; fleetId: string; route: ConvoyRoute; cargo: number;
  startedAt: number; arrivesAt: number; fuel: number; risk: number; ambushed: boolean;
  escort: ArmyComposition; mods: SideMods; commanders: string[];
}
export interface ControlIntel { rivalId: ControlRivalId; startedAt: number; returnsAt: number; }
export interface ControlReport { id: string; at: number; title: string; detail: string; outcome: 'success' | 'warning' | 'info'; }
export const CONTROL_STOCK_CAP = 200;
export const CONTROL_SITES = [
  { districtId: 'civic_quarter', name: 'Civic Supply Depot', campaignId: 'campaign_checkpoint', minTroops: 10,
    benefit: '+8% army supply · +15% Civic Quarter income', rivalId: 'harbor_union', x: 74, y: 68 },
  { districtId: 'financial_hub', name: 'Exchange Command Post', campaignId: 'campaign_overpass', minTroops: 20,
    benefit: '+4 district demand · +15% Financial Hub income', rivalId: 'glass_consortium', x: 270, y: 76 },
  { districtId: 'leisure_coast', name: 'Coastal Recovery Center', campaignId: 'campaign_skyline', minTroops: 30,
    benefit: '8% faster healing · +15% Leisure Coast income', rivalId: 'harbor_union', x: 96, y: 208 },
  { districtId: 'innovation_belt', name: 'Industrial Training Ground', campaignId: 'campaign_citadel', minTroops: 40,
    benefit: '8% faster training · +15% Innovation Belt income', rivalId: 'iron_compact', x: 284, y: 216 },
] as const;
export const CONTROL_RIVALS = [
  { id: 'harbor_union', name: 'Harbor Union', specialty: 'Cargo interception', agenda: 'Keep control of the depot and coastal routes.', warning: 'An interception crew is probing your routes.' },
  { id: 'glass_consortium', name: 'Glass Consortium', specialty: 'Commercial pressure', agenda: 'Control district confidence around the exchange.', warning: 'Their agents are challenging your local agreements.' },
  { id: 'iron_compact', name: 'Iron Compact', specialty: 'Territorial intimidation', agenda: 'Prevent a competing military foothold.', warning: 'A patrol is testing your command perimeter.' },
] as const;
export const CONVOY_ROUTES: Record<ConvoyRoute, { label: string; seconds: number; fuel: number; risk: number }> = {
  direct: { label: 'Direct', seconds: 120, fuel: 40, risk: 0.25 },
  express: { label: 'Express', seconds: 60, fuel: 70, risk: 0.4 },
  protected: { label: 'Protected', seconds: 180, fuel: 55, risk: 0.08 },
};
export const newControlRival = (now = 0): ControlRival => ({ grudge: 20, respect: 30,
  truceUntil: 0, intelUntil: 0, nextMoveAt: now + 10 * 60_000, pressure: null, memory: [] });
export const rivalMoveDelay = (rival: ControlRival) => Math.round(Math.max(5, Math.min(20,
  10 + rival.respect * 0.08 - rival.grudge * 0.05)) * 60_000);
export function siteRule(id: DistrictId) { return CONTROL_SITES.find(s => s.districtId === id); }
/**
 * One online army (Dec 2026): a site is claimed with the World army. The old
 * home-campaign chapter is replaced by World battles won (1, 2, 3, 4 in site
 * order); a save that already cleared the chapter keeps qualifying.
 */
export function siteWorldWins(id: DistrictId): number {
  const i = CONTROL_SITES.findIndex(s => s.districtId === id);
  return i < 0 ? Infinity : i + 1;
}
export function siteQualified(id: DistrictId, campaignWins: Record<string, number>, worldWins: number): boolean {
  const rule = siteRule(id);
  return !!rule && ((campaignWins[rule.campaignId] ?? 0) > 0 || worldWins >= siteWorldWins(id));
}
export function siteDrainPerMinute(site: ControlSite): number {
  return 1 + COMBAT_CLASSES.reduce((sum, id) => sum + site.garrison[id] * TROOP_BY_ID[id].upkeepSuppliesPerSec * 60, 0);
}
export function siteStockAt(site: ControlSite, now: number): number {
  return Math.max(0, site.stock - Math.max(0, now - site.settledAt) / 60_000 * siteDrainPerMinute(site));
}
export function controlSiteActive(site: ControlSite | undefined, now: number): boolean {
  return !!site && site.support >= 45 && siteStockAt(site, now) > 0
    && (site.worldBacked === true
      || COMBAT_CLASSES.reduce((n, id) => n + site.garrison[id], 0) >= (siteRule(site.districtId)?.minTroops ?? Infinity));
}
export function controlBenefits(sites: Partial<Record<DistrictId, ControlSite>>, now: number) {
  return { supply: controlSiteActive(sites.civic_quarter, now) ? 1.08 : 1,
    healing: controlSiteActive(sites.leisure_coast, now) ? 0.92 : 1,
    training: controlSiteActive(sites.innovation_belt, now) ? 0.92 : 1,
    demand: controlSiteActive(sites.financial_hub, now) ? 4 : 0 };
}
/**
 * Expand pillar — a controlled site pays the BUSINESS, not just the army.
 * The four control sites sit on the four living districts, so an active site
 * lifts income from every property in its own district. A capped multiplier on
 * existing income (never a grant), and it lapses whenever the site does
 * (support < 45, no stock, or an under-strength garrison).
 */
export const CONTROL_INCOME_BONUS = 0.15;
export function controlIncomeMultiplier(sites: Partial<Record<DistrictId, ControlSite>>, districtId: DistrictId | null, now: number): number {
  return districtId && controlSiteActive(sites[districtId], now) ? 1 + CONTROL_INCOME_BONUS : 1;
}
/** When a site's stock runs out (ms epoch), so offline income can stop its bonus on time. */
export function controlSiteDepletesAt(site: ControlSite): number {
  return site.settledAt + (site.stock / siteDrainPerMinute(site)) * 60_000;
}
export function advanceControlSite(site: ControlSite, district: DistrictState | undefined, now: number): ControlSite {
  if (now <= site.settledAt) return site;
  const elapsed = Math.min(120, (now - site.settledAt) / 60_000);
  const fedMinutes = Math.min(elapsed, site.stock / siteDrainPerMinute(site));
  const target = district ? (district.reputation + district.morale) / 2 : 55;
  const converge = (v: number, to: number, minutes: number) => to + (v - to) * Math.exp(-minutes / 25);
  const supported = converge(site.support, target, fedMinutes);
  return { ...site, stock: siteStockAt(site, now), settledAt: now,
    support: clampMetric(converge(supported, Math.max(15, target - 30), elapsed - fedMinutes)) };
}
export function validControlForce(value: unknown, max = 500): value is ArmyComposition {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const force = value as Record<string, unknown>;
  return Object.keys(force).every(k => COMBAT_CLASSES.includes(k as CombatClassId))
    && COMBAT_CLASSES.every(id => Number.isSafeInteger(force[id]) && Number(force[id]) >= 0 && Number(force[id]) <= max);
}
export function networkTroops(sites: Partial<Record<DistrictId, ControlSite>>, convoys: readonly ControlConvoy[]): ArmyComposition {
  const result = emptyComposition();
  for (const force of [...Object.values(sites).flatMap(s => s ? [s.garrison] : []), ...convoys.map(c => c.escort)]) {
    for (const id of COMBAT_CLASSES) result[id] += force[id];
  }
  return result;
}
export function convoyRisk(route: ConvoyRoute, rival: ControlRival, now: number, fleetLevel: number): number {
  const base = CONVOY_ROUTES[route].risk;
  return Math.max(0.02, Math.min(0.65, base + rival.grudge * 0.002 + (rival.pressure ? 0.12 : 0)
    - (rival.truceUntil > now ? 0.2 : 0) - (rival.intelUntil > now ? 0.12 : 0) - Math.min(3, fleetLevel) * 0.02));
}

/** Validate catalog references, bounded resources, modifiers, and unique convoy IDs. */
export function normalizeControlNetwork(raw: Record<string, unknown>): Record<string, unknown> {
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const num = (v: unknown, max = 1e15): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  const sites: Partial<Record<DistrictId, ControlSite>> = {};
  const savedSites = obj(raw.controlSites) ? raw.controlSites : {};
  for (const rule of CONTROL_SITES) {
    const v = savedSites[rule.districtId];
    if (obj(v) && v.districtId === rule.districtId && validControlForce(v.garrison)
      && num(v.stock, CONTROL_STOCK_CAP) && num(v.support, 100) && num(v.claimedAt) && num(v.settledAt)
      && v.settledAt >= v.claimedAt) sites[rule.districtId] = { ...v, garrison: { ...v.garrison },
        ...(v.worldBacked === true ? { worldBacked: true } : { worldBacked: undefined }) } as unknown as ControlSite;
  }
  const rivals = {} as Record<ControlRivalId, ControlRival>;
  const savedRivals = obj(raw.controlRivals) ? raw.controlRivals : {};
  for (const rule of CONTROL_RIVALS) {
    const v = savedRivals[rule.id], next = newControlRival();
    if (obj(v)) {
      for (const key of ['grudge', 'respect', 'truceUntil', 'intelUntil', 'nextMoveAt'] as const) {
        if (num(v[key], key === 'grudge' || key === 'respect' ? 100 : 1e15)) next[key] = v[key];
      }
      const p = v.pressure;
      if (obj(p) && CONTROL_SITES.some(s => s.districtId === p.districtId && s.rivalId === rule.id)
        && num(p.openedAt) && num(p.deadlineAt) && p.deadlineAt > p.openedAt) next.pressure = p as unknown as RivalPressure;
      next.memory = Array.isArray(v.memory) ? v.memory.filter((m): m is string => typeof m === 'string').slice(0, 6).map(m => m.slice(0, 160)) : [];
    }
    rivals[rule.id] = next;
  }
  const ids = new Set<string>();
  const convoys = Array.isArray(raw.controlConvoys) ? raw.controlConvoys.filter((v): v is ControlConvoy => {
    if (!obj(v) || typeof v.id !== 'string' || ids.has(v.id) || !CONTROL_SITES.some(s => s.districtId === v.districtId)
      || !FLEET_CATALOG.some(f => f.id === v.fleetId) || !Object.prototype.hasOwnProperty.call(CONVOY_ROUTES, String(v.route))
      || !num(v.cargo, 100) || !Number.isSafeInteger(v.cargo) || v.cargo < 1 || !validControlForce(v.escort, 200)
      || !num(v.startedAt) || !num(v.arrivesAt) || v.arrivesAt <= v.startedAt || v.arrivesAt - v.startedAt > 180_000
      || !num(v.fuel, 1000) || !num(v.risk, 0.65) || typeof v.ambushed !== 'boolean' || !obj(v.mods)
      || !['attackMult', 'healthMult', 'defenseMult', 'speedMult', 'rangeMult'].every(k => typeof v.mods === 'object'
        && num((v.mods as Record<string, unknown>)[k], 10) && Number((v.mods as Record<string, unknown>)[k]) > 0)
      || !Array.isArray(v.commanders) || !v.commanders.every(h => typeof h === 'string')) return false;
    ids.add(v.id); return true;
  }).slice(0, 3) : [];
  const intel = raw.controlIntel;
  const reports = Array.isArray(raw.controlReports) ? raw.controlReports.filter(v => obj(v) && typeof v.id === 'string'
    && num(v.at) && typeof v.title === 'string' && typeof v.detail === 'string' && ['success', 'warning', 'info'].includes(String(v.outcome)))
    .slice(0, 40).map(v => ({ ...v, title: v.title.slice(0, 120), detail: v.detail.slice(0, 800) })) : [];
  return { controlSites: sites, controlRivals: rivals, controlConvoys: convoys, controlReports: reports,
    controlIntel: obj(intel) && CONTROL_RIVALS.some(r => r.id === intel.rivalId) && num(intel.startedAt) && num(intel.returnsAt)
      && intel.returnsAt > intel.startedAt && intel.returnsAt - intel.startedAt <= 60_000 ? intel : null,
    controlSeq: num(raw.controlSeq) && Number.isSafeInteger(raw.controlSeq) ? raw.controlSeq : 0,
    lastControlTickAt: num(raw.lastControlTickAt) ? raw.lastControlTickAt : 0 };
}
