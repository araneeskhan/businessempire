import { DISTRICT_METRICS, LIVING_DISTRICTS, districtOwnedCount, type DistrictId, type DistrictMetric } from './livingDistricts';
import { PROPERTY_CATALOG, getPropertyBaseGrossPerSecond, type OwnedProperty } from './properties';
import { FINISHED_GOODS, INDUSTRY_FACILITIES, type FinishedGoodId } from './industry';
import type { MaterialName } from '../theme/skin';

export type CityPlanId = 'community' | 'logistics' | 'innovation' | 'culture' | 'shadow';
export type CityStyle = 'garden' | 'glass' | 'heritage';
export type CityContactId = 'ivo' | 'mara' | 'jules';
export interface CityJob { startedAt: number; dueAt: number; cost: number; }
export interface CityDistrict {
  name: string; style: CityStyle; plan: CityPlanId | null; level: number;
  planning: (CityJob & { plan: CityPlanId; level: number }) | null;
  recovery: (CityJob & { propertyIds: string[] }) | null; nextRecoveryAt: number;
}
export interface CityHeadline { id: string; at: number; district: DistrictId; title: string; detail: string; }
export interface CityLegacy { id: string; at: number; district: DistrictId; title: string; }
export interface CityLife {
  districts: Partial<Record<DistrictId, CityDistrict>>;
  campaign: { district: DistrictId | null; chapter: number; choices: string[]; nextAt: number };
  contacts: Record<CityContactId, { trust: number; memories: string[] }>;
  headlines: CityHeadline[]; legacy: CityLegacy[];
}
export const CITY_STYLES: { id: CityStyle; name: string; color: string }[] = [
  { id: 'garden', name: 'Garden', color: '#4AA97B' }, { id: 'glass', name: 'Glass', color: '#559CC8' }, { id: 'heritage', name: 'Heritage', color: '#C76B7B' },
];
export const CITY_PLANS: Record<CityPlanId, { name: string; tagline: string; material: MaterialName; good: FinishedGoodId; units: number; minutes: number; target: Partial<Record<DistrictMetric, number>> }> = {
  community: { name: 'Community', tagline: 'Homes, public space and a stable workforce', material: 'green', good: 'steel', units: 12, minutes: 3, target: { morale: 5, occupancy: 4 } },
  logistics: { name: 'Logistics', tagline: 'Connected warehouses and freight corridors', material: 'teal', good: 'refined_fuel', units: 10, minutes: 4, target: { demand: 6, reputation: 3, morale: -2 } },
  innovation: { name: 'Innovation', tagline: 'Research campuses and specialist employers', material: 'blue', good: 'microchips', units: 6, minutes: 5, target: { demand: 5, reputation: 4 } },
  culture: { name: 'Culture', tagline: 'Venues, independent shops and landmark streets', material: 'pink', good: 'steel', units: 8, minutes: 4, target: { demand: 4, morale: 5 } },
  shadow: { name: 'Underworld', tagline: 'Discreet commerce at the cost of public trust', material: 'red', good: 'refined_fuel', units: 12, minutes: 5, target: { demand: 7, occupancy: 3, reputation: -3 } },
};
export const CITY_CONTACTS: Record<CityContactId, { name: string; role: string; color: string }> = {
  ivo: { name: 'Ivo Mercer', role: 'Workshop foreman', color: '#E4B558' },
  mara: { name: 'Mara Chen', role: 'Freight Council', color: '#57BBA6' },
  jules: { name: 'Jules Navarro', role: 'City correspondent', color: '#BD7BAD' },
};
export interface CityChoice {
  id: string; label: string; detail: string; seconds: number; trust: number;
  effect: Partial<Record<DistrictMetric, number>>; goods?: { id: FinishedGoodId; qty: number };
  reliability?: number; condition?: number;
}
export interface CityChapter { id: string; contact: CityContactId; title: string; opening: string; familiar: string; choices: CityChoice[]; }
export const CITY_CAMPAIGN: readonly CityChapter[] = [
  { id: 'garage', contact: 'ivo', title: 'The workshop on the corner', opening: 'An old garage has room for apprentices. Ivo wants to know what kind of employer you will be.', familiar: 'Ivo remembers your earlier work with the city. He is ready to put his name behind this garage.', choices: [
    { id: 'apprentices', label: 'Train apprentices', detail: 'Morale +8 / Ivo trust +12', seconds: 18, trust: 12, effect: { morale: 8 } },
    { id: 'automate', label: 'Build a pilot line', detail: 'Demand +8 / morale -3 / Ivo trust -4', seconds: 10, trust: -4, goods: { id: 'microchips', qty: 4 }, effect: { demand: 8, morale: -3 } },
    { id: 'lease', label: 'Lease the workshop', detail: 'Demand +3 / morale -4 / Ivo trust -6', seconds: 0, trust: -6, effect: { demand: 3, morale: -4 } },
  ] },
  { id: 'ferry', contact: 'mara', title: 'A route across the water', opening: 'Mara proposes a shared freight timetable. Small businesses want access; a private client wants priority.', familiar: 'Mara has seen how you handle commitments. She brings a route proposal with your district in mind.', choices: [
    { id: 'shared', label: 'Open shared access', detail: 'Demand +7 / reliability +3 / Mara trust +10', seconds: 12, trust: 10, goods: { id: 'refined_fuel', qty: 8 }, reliability: 3, effect: { demand: 7 } },
    { id: 'priority', label: 'Reserve premium slots', detail: 'Reputation +6 / morale -3 / Mara trust -3', seconds: 22, trust: -3, goods: { id: 'refined_fuel', qty: 5 }, effect: { reputation: 6, morale: -3 } },
    { id: 'postpone', label: 'Keep the current routes', detail: 'Morale +2 / demand -3 / Mara trust -4', seconds: 0, trust: -4, effect: { morale: 2, demand: -3 } },
  ] },
  { id: 'press', contact: 'jules', title: 'Your first city headline', opening: 'Jules is writing about the district. They ask for access to the people behind your balance sheet.', familiar: 'Jules remembers your previous answers. The story now follows the district, not just your company.', choices: [
    { id: 'open', label: 'Open the books', detail: 'Reputation +9 / Jules trust +12', seconds: 6, trust: 12, effect: { reputation: 9 } },
    { id: 'campaign', label: 'Fund a launch campaign', detail: 'Demand +7 / Jules trust -3', seconds: 15, trust: -3, effect: { demand: 7 } },
    { id: 'quiet', label: 'Decline the interview', detail: 'Reputation -3 / Jules trust -6 / no cash cost', seconds: 0, trust: -6, effect: { reputation: -3 } },
  ] },
  { id: 'workforce', contact: 'ivo', title: 'The people who stayed', opening: 'Ivo returns with a maintenance backlog. Staff want reliable equipment before another expansion.', familiar: 'Your earlier support kept Ivo on the team. He has a practical plan for the maintenance backlog.', choices: [
    { id: 'repair', label: 'Repair the district', detail: 'Property condition +10 / morale +5 / Ivo trust +10', seconds: 16, trust: 10, condition: 10, goods: { id: 'steel', qty: 6 }, effect: { morale: 5 } },
    { id: 'research', label: 'Prototype better tools', detail: 'Demand +6 / reputation +3 / Ivo trust +4', seconds: 12, trust: 4, goods: { id: 'microchips', qty: 6 }, effect: { demand: 6, reputation: 3 } },
    { id: 'lean', label: 'Prioritize essentials', detail: 'Morale +2 / Ivo trust -3 / no cash cost', seconds: 0, trust: -3, effect: { morale: 2 } },
  ] },
  { id: 'cargo', contact: 'mara', title: 'The corridor contract', opening: 'A competitor is courting local suppliers. Mara asks whether your corridor should compete on reliability or exclusivity.', familiar: 'Mara points to your previous delivery record. Reliability is now part of the negotiation.', choices: [
    { id: 'reliable', label: 'Guarantee delivery windows', detail: 'Reliability +5 / reputation +5 / Mara trust +10', seconds: 15, trust: 10, reliability: 5, goods: { id: 'refined_fuel', qty: 10 }, effect: { reputation: 5 } },
    { id: 'exclusive', label: 'Back exclusive suppliers', detail: 'Demand +8 / morale -2 / Mara trust -5', seconds: 20, trust: -5, effect: { demand: 8, morale: -2 } },
    { id: 'negotiate', label: 'Negotiate shared space', detail: 'Reputation +3 / Mara trust +3 / no cash cost', seconds: 0, trust: 3, effect: { reputation: 3 } },
  ] },
  { id: 'voices', contact: 'jules', title: 'Whose city is it?', opening: 'Residents and business owners disagree over the district plan. Jules wants the next story to include both.', familiar: 'Jules brings names from your earlier interviews. People are willing to talk because you listened before.', choices: [
    { id: 'assembly', label: 'Hold a public assembly', detail: 'Morale +6 / reputation +5 / Jules trust +10', seconds: 12, trust: 10, effect: { morale: 6, reputation: 5 } },
    { id: 'showcase', label: 'Showcase the skyline', detail: 'Demand +8 / Jules trust -2', seconds: 18, trust: -2, effect: { demand: 8 } },
    { id: 'delegate', label: 'Delegate to local managers', detail: 'Occupancy +3 / Jules trust +2 / no cash cost', seconds: 0, trust: 2, effect: { occupancy: 3 } },
  ] },
  { id: 'comeback', contact: 'ivo', title: 'A second opening', opening: 'An empty unit can become a training workshop or a premium showroom. Ivo asks what the district needs next.', familiar: 'Ivo wants the apprentices you supported to run their own workshop. Their first unit is ready.', choices: [
    { id: 'workshop', label: 'Open a cooperative workshop', detail: 'Morale +7 / occupancy +4 / Ivo trust +10', seconds: 16, trust: 10, goods: { id: 'steel', qty: 8 }, effect: { morale: 7, occupancy: 4 } },
    { id: 'showroom', label: 'Create a design showroom', detail: 'Demand +7 / reputation +3 / Ivo trust +2', seconds: 24, trust: 2, effect: { demand: 7, reputation: 3 } },
    { id: 'small', label: 'Offer a modest first lease', detail: 'Occupancy +4 / Ivo trust +3 / no cash cost', seconds: 0, trust: 3, effect: { occupancy: 4 } },
  ] },
  { id: 'exchange', contact: 'mara', title: 'A permanent meeting place', opening: 'Mara proposes a district exchange: a place where suppliers and small businesses can meet without a gatekeeper.', familiar: 'Your shared routes have become a useful network. Mara proposes a permanent home for it.', choices: [
    { id: 'public', label: 'Build the open exchange', detail: 'Demand +5 / reputation +5 / Mara trust +10', seconds: 20, trust: 10, goods: { id: 'steel', qty: 10 }, effect: { demand: 5, reputation: 5 } },
    { id: 'private', label: 'Build a private trade house', detail: 'Demand +8 / Mara trust -4', seconds: 26, trust: -4, effect: { demand: 8 } },
    { id: 'network', label: 'Keep it a distributed network', detail: 'Reputation +4 / Mara trust +3 / no cash cost', seconds: 0, trust: 3, effect: { reputation: 4 } },
  ] },
  { id: 'legacy', contact: 'jules', title: 'The city remembers', opening: 'Jules is finishing the district chronicle. Which part of the story should future residents see on the landmark?', familiar: 'Jules has followed every difficult decision. The district chronicle is ready for its final page.', choices: [
    { id: 'people', label: 'Celebrate the people', detail: 'Morale +8 / Jules trust +8 / lasting civic landmark', seconds: 8, trust: 8, effect: { morale: 8 } },
    { id: 'enterprise', label: 'Celebrate the enterprise', detail: 'Demand +8 / Jules trust +2 / lasting trade landmark', seconds: 8, trust: 2, effect: { demand: 8 } },
    { id: 'future', label: 'Celebrate the next generation', detail: 'Reputation +8 / Jules trust +6 / lasting innovation landmark', seconds: 8, trust: 6, effect: { reputation: 8 } },
  ] },
];
export function freshCityLife(): CityLife {
  return { districts: {}, campaign: { district: null, chapter: 0, choices: [], nextAt: 0 },
    contacts: { ivo: { trust: 50, memories: [] }, mara: { trust: 50, memories: [] }, jules: { trust: 50, memories: [] } }, headlines: [], legacy: [] };
}
export function freshCityDistrict(): CityDistrict { return { name: '', style: 'garden', plan: null, level: 0, planning: null, recovery: null, nextRecoveryAt: 0 }; }
export function cityDistrictName(life: CityLife, district: DistrictId): string { return life.districts[district]?.name || LIVING_DISTRICTS.find(d => d.id === district)!.name; }
export function cityCapitalCost(owned: Record<string, OwnedProperty>, district: DistrictId, seconds: number): number {
  if (!seconds) return 0;
  const tiers = LIVING_DISTRICTS.find(d => d.id === district)?.tiers ?? [];
  let gross = 0;
  for (const tier of tiers) { const p = owned[tier], def = PROPERTY_CATALOG.find(d => d.id === tier);
    if (p?.count && def) gross += getPropertyBaseGrossPerSecond(def, p.count, p.upgradeLevel, p.hasManager); }
  return Math.ceil(Math.max(250, Math.min(1e12, Number.isFinite(gross) ? gross * seconds : 1e12)));
}
export function cityPlanQuote(life: CityLife, owned: Record<string, OwnedProperty>, district: DistrictId, plan: CityPlanId) {
  const current = life.districts[district], rule = CITY_PLANS[plan];
  const level = current?.plan === plan ? Math.min(3, current.level + 1) : 1;
  return { level, cost: cityCapitalCost(owned, district, 20 * level), good: rule.good, qty: rule.units * level, durationMs: rule.minutes * 60_000 * level };
}
export function cityStoryQuote(owned: Record<string, OwnedProperty>, district: DistrictId, choice: CityChoice, trust: number) {
  const discount = trust >= 65 ? Math.min(0.15, (trust - 60) * 0.005) : 0;
  const surcharge = trust <= 40 ? 0.1 : 0;
  return { cost: Math.ceil(cityCapitalCost(owned, district, choice.seconds) * (1 - discount + surcharge)), discount, surcharge };
}
export function cityPlanTargets(life: CityLife, district: DistrictId): Partial<Record<DistrictMetric, number>> {
  const plan = life.districts[district];
  return plan?.plan && plan.level ? Object.fromEntries(Object.entries(CITY_PLANS[plan.plan].target).map(([metric, points]) => [metric, points! * plan.level])) : {};
}
export function cityRecoveryEligible(owned: Record<string, OwnedProperty>, district: DistrictId, metrics: Partial<Record<DistrictMetric, number>>, pressure: number): boolean {
  if (!districtOwnedCount(owned, district)) return false;
  return LIVING_DISTRICTS.find(d => d.id === district)!.tiers.some(id => owned[id]?.count > 0 && (owned[id].condition ?? 100) < 65)
    || DISTRICT_METRICS.some(metric => typeof metrics[metric] === 'number' && metrics[metric]! < 40) || pressure >= 10;
}
export function citySupplyLines(facilities: Record<string, { level: number; active: boolean; route: string }>, stock: Record<string, number>, operationalVehicles: number, fuel: number, capacity = Infinity) {
  const total = Object.values(stock).reduce((sum, qty) => sum + Math.max(0, qty), 0);
  return INDUSTRY_FACILITIES.filter(def => facilities[def.id]?.level > 0).map(def => {
    const facility = facilities[def.id], inputs = stock[def.inputMaterial] ?? 0, held = stock[def.outputGood] ?? 0;
    const stores = facility.route !== 'export' && !(facility.route === 'military' && def.outputGood === 'munitions');
    const storageBlocked = stores && total - def.inputQtyPerTick * facility.level + def.outputQtyPerTick * facility.level > capacity;
    const running = facility.active && !storageBlocked && inputs >= def.inputQtyPerTick * facility.level;
    return { id: def.id, name: def.name, good: def.outputGood, goodsName: FINISHED_GOODS[def.outputGood].name, held, inputs,
      producing: running, status: !facility.active ? 'PAUSED' : storageBlocked ? 'STORAGE BLOCKED' : inputs < def.inputQtyPerTick * facility.level ? 'NEEDS INPUTS' : 'PRODUCING',
      route: facility.route, connected: operationalVehicles > 0 && fuel > 0 && (running || held > 0), total };
  });
}
export function normalizeCityLife(raw: unknown): CityLife {
  const out = freshCityLife(), object = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
  const integer = (v: unknown, max = 1e15): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
  const job = (v: unknown): boolean => object(v) && integer(v.startedAt) && integer(v.dueAt) && v.dueAt > v.startedAt
    && v.dueAt - v.startedAt <= 900_000 && integer(v.cost, 1e12);
  const districtIds = new Set<string>(LIVING_DISTRICTS.map(d => d.id));
  if (!object(raw)) return out;
  if (object(raw.districts)) for (const d of LIVING_DISTRICTS) {
    const v = raw.districts[d.id]; if (!object(v)) continue;
    // eslint-disable-next-line no-control-regex -- Remove control characters from saved names.
    const next = freshCityDistrict(); next.name = typeof v.name === 'string' ? v.name.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 32) : '';
    next.style = CITY_STYLES.some(s => s.id === v.style) ? v.style : 'garden';
    if (Object.prototype.hasOwnProperty.call(CITY_PLANS, v.plan) && integer(v.level, 3) && v.level > 0) { next.plan = v.plan; next.level = v.level; }
    if (job(v.planning) && Object.prototype.hasOwnProperty.call(CITY_PLANS, v.planning.plan) && integer(v.planning.level, 3) && v.planning.level > 0) next.planning = { startedAt: v.planning.startedAt, dueAt: v.planning.dueAt, cost: v.planning.cost, plan: v.planning.plan, level: v.planning.level };
    if (job(v.recovery) && Array.isArray(v.recovery.propertyIds)) next.recovery = { startedAt: v.recovery.startedAt, dueAt: v.recovery.dueAt, cost: v.recovery.cost,
      propertyIds: [...new Set<string>(v.recovery.propertyIds.filter((id: unknown): id is string => typeof id === 'string' && d.tiers.includes(id as any)))] };
    next.nextRecoveryAt = integer(v.nextRecoveryAt) ? v.nextRecoveryAt : 0;
    out.districts[d.id] = next;
  }
  for (const id of Object.keys(CITY_CONTACTS) as CityContactId[]) {
    const v = object(raw.contacts) && raw.contacts[id];
    if (object(v)) out.contacts[id] = { trust: typeof v.trust === 'number' && Number.isFinite(v.trust) ? Math.max(0, Math.min(100, v.trust)) : 50,
      memories: Array.isArray(v.memories) ? v.memories.filter((m: unknown): m is string => typeof m === 'string').slice(0, 6).map((m: string) => m.slice(0, 160)) : [] };
  }
  const c = raw.campaign;
  if (object(c) && integer(c.chapter, CITY_CAMPAIGN.length) && Array.isArray(c.choices) && (c.district === null || districtIds.has(c.district))) {
    const choices = c.choices.slice(0, c.chapter);
    if (choices.length === c.chapter && choices.every((id: unknown, index: number) => CITY_CAMPAIGN[index].choices.some(choice => choice.id === id)) && (c.chapter === 0 || c.district !== null))
      out.campaign = { district: c.district, chapter: c.chapter, choices, nextAt: integer(c.nextAt) ? c.nextAt : 0 };
  }
  if (Array.isArray(raw.headlines)) out.headlines = raw.headlines.filter((h: unknown): h is CityHeadline => object(h) && typeof h.id === 'string' && integer(h.at) && districtIds.has(h.district) && typeof h.title === 'string' && typeof h.detail === 'string')
    .slice(0, 24).map(h => ({ id: h.id.slice(0, 100), at: h.at, district: h.district, title: h.title.slice(0, 100), detail: h.detail.slice(0, 400) }));
  if (Array.isArray(raw.legacy)) out.legacy = raw.legacy.filter((l: unknown): l is CityLegacy => object(l) && typeof l.id === 'string' && integer(l.at) && districtIds.has(l.district) && typeof l.title === 'string')
    .slice(0, 12).map(l => ({ id: l.id.slice(0, 100), at: l.at, district: l.district, title: l.title.slice(0, 100) }));
  return out;
}
