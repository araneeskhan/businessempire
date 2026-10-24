import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import type { ActionResult } from '../../data/empireOperations';
import { LIVING_DISTRICTS, clampMetric, districtOwnedCount, newDistrictState, type DistrictId, type DistrictMetric } from '../../data/livingDistricts';
import { CITY_CAMPAIGN, CITY_CONTACTS, CITY_PLANS, CITY_STYLES, cityCapitalCost, cityDistrictName, cityPlanQuote, cityStoryQuote,
  cityRecoveryEligible, freshCityDistrict, freshCityLife, type CityLife, type CityPlanId, type CityStyle, type CityHeadline } from '../../data/cityLife';

export interface CityLifeSlice {
  cityLife: CityLife;
  customizeCityDistrict: (district: DistrictId, name: string, style: CityStyle) => ActionResult;
  commissionCityPlan: (district: DistrictId, plan: CityPlanId) => ActionResult;
  chooseCityStory: (district: DistrictId, chapter: number, choice: string) => ActionResult;
  startCityRecovery: (district: DistrictId) => ActionResult;
  tickCityLife: (now?: number) => void;
}
const fail = (reason: string): ActionResult => ({ ok: false, reason });
const known = (district: DistrictId) => LIVING_DISTRICTS.some(d => d.id === district);
const headline = (life: CityLife, report: CityHeadline): CityLife => ({ ...life, headlines: [report, ...life.headlines].slice(0, 24) });
export const createCityLifeSlice: StateCreator<GameState, [], [], CityLifeSlice> = (set, get) => ({
  cityLife: freshCityLife(),
  customizeCityDistrict: (district, name, style) => {
    if (!known(district) || typeof name !== 'string' || !CITY_STYLES.some(s => s.id === style)) return fail('Choose a valid district and architecture');
    const clean = name.trim();
    // eslint-disable-next-line no-control-regex -- Control characters are invalid identity input.
    if (clean.length > 32 || /[\u0000-\u001F\u007F]/.test(clean)) return fail('Use a district name up to 32 characters');
    const s = get(); if (!districtOwnedCount(s.ownedProperties, district)) return fail('Acquire a property in this district first');
    const current = s.cityLife.districts[district] ?? freshCityDistrict();
    set({ cityLife: { ...s.cityLife, districts: { ...s.cityLife.districts, [district]: { ...current, name: clean, style } } } });
    return { ok: true };
  },
  commissionCityPlan: (district, plan) => {
    if (!known(district) || !Object.prototype.hasOwnProperty.call(CITY_PLANS, plan)) return fail('Choose a valid masterplan');
    get().tickCityLife();
    const s = get(), now = Date.now(), current = s.cityLife.districts[district] ?? freshCityDistrict();
    if (!districtOwnedCount(s.ownedProperties, district)) return fail('Acquire a property in this district first');
    if (current.planning || current.recovery) return fail('A district project is already underway');
    if (current.plan === plan && current.level >= 3) return fail('This masterplan is fully developed');
    const quote = cityPlanQuote(s.cityLife, s.ownedProperties, district, plan);
    if (quote.level >= 2 && !s.completedResearch.length) return fail('Complete one research project before expanding a masterplan');
    if (s.money.lt(quote.cost)) return fail('Not enough cash for this masterplan');
    if ((s.warehouseStock[quote.good] ?? 0) < quote.qty) return fail('Required finished goods are not in the warehouse');
    const job = { plan, level: quote.level, startedAt: now, dueAt: now + quote.durationMs, cost: quote.cost };
    const life = { ...s.cityLife, districts: { ...s.cityLife.districts, [district]: { ...current, planning: job } } };
    set({ money: s.money.subtract(quote.cost), warehouseStock: { ...s.warehouseStock, [quote.good]: s.warehouseStock[quote.good] - quote.qty },
      cityLife: headline(life, { id: `plan-${district}-${now}`, at: now, district,
        title: `${cityDistrictName(life, district)} commissions ${CITY_PLANS[plan].name}`, detail: `Level ${quote.level} / ${quote.qty} finished goods committed / Construction underway.` }) });
    get()._logTx('expense', `City masterplan: ${CITY_PLANS[plan].name}`, -quote.cost);
    return { ok: true };
  },
  chooseCityStory: (district, chapter, choiceId) => {
    if (!known(district) || !Number.isSafeInteger(chapter)) return fail('Choose a valid campaign chapter');
    const s = get(), now = Date.now(), campaign = s.cityLife.campaign, rule = CITY_CAMPAIGN[chapter];
    const choice = rule?.choices.find(c => c.id === choiceId);
    if (!choice || chapter !== campaign.chapter || campaign.district && campaign.district !== district) return fail('This decision is no longer current');
    if (!districtOwnedCount(s.ownedProperties, district)) return fail('Acquire a property in the campaign district first');
    if (campaign.nextAt > now) return fail('The next contact has not arrived yet');
    const cost = cityStoryQuote(s.ownedProperties, district, choice, s.cityLife.contacts[rule.contact].trust).cost;
    if (s.money.lt(cost)) return fail('Not enough cash for this commitment');
    if (choice.goods && (s.warehouseStock[choice.goods.id] ?? 0) < choice.goods.qty) return fail('Required finished goods are not in the warehouse');
    const contact = s.cityLife.contacts[rule.contact], districtState = s.livingDistricts[district] ?? newDistrictState();
    const updatedDistrict = { ...districtState };
    for (const [metric, change] of Object.entries(choice.effect)) updatedDistrict[metric as DistrictMetric] = clampMetric(updatedDistrict[metric as DistrictMetric] + change!);
    const properties = { ...s.ownedProperties };
    if (choice.condition) for (const id of LIVING_DISTRICTS.find(d => d.id === district)!.tiers) if (properties[id]?.count)
      properties[id] = { ...properties[id], condition: Math.min(100, (properties[id].condition ?? 100) + choice.condition) };
    const stock = choice.goods ? { ...s.warehouseStock, [choice.goods.id]: s.warehouseStock[choice.goods.id] - choice.goods.qty } : s.warehouseStock;
    const finished = chapter + 1 === CITY_CAMPAIGN.length;
    const monument = choiceId === 'people' ? 'Founders Commons' : choiceId === 'enterprise' ? 'Meridian Trade House' : 'Next Generation Institute';
    const life: CityLife = { ...s.cityLife, campaign: { district, chapter: chapter + 1, choices: [...campaign.choices, choiceId], nextAt: now + 120_000 },
      contacts: { ...s.cityLife.contacts, [rule.contact]: { trust: clampMetric(contact.trust + choice.trust),
        memories: [`${rule.title}: ${choice.label}`, ...contact.memories].slice(0, 6) } },
      legacy: finished ? [{ id: `campaign-${district}`, district, at: now, title: monument }, ...s.cityLife.legacy].slice(0, 12) : s.cityLife.legacy };
    set({ cityLife: headline(life, { id: `story-${chapter}-${now}`, district, at: now, title: `${CITY_CONTACTS[rule.contact].name}: ${choice.label}`,
        detail: `${choice.detail}${finished ? ` / ${monument} dedicated to ${cityDistrictName(life, district)}.` : ''}` }),
      money: cost ? s.money.subtract(cost) : s.money, warehouseStock: stock, ownedProperties: properties,
      livingDistricts: { ...s.livingDistricts, [district]: updatedDistrict }, deliveryReputation: Math.min(100, s.deliveryReputation + (choice.reliability ?? 0)) });
    if (cost) get()._logTx('expense', `City campaign: ${choice.label}`, -cost);
    return { ok: true };
  },
  startCityRecovery: district => {
    if (!known(district)) return fail('Choose a valid district');
    get().tickCityLife();
    const s = get(), now = Date.now(), current = s.cityLife.districts[district] ?? freshCityDistrict();
    const metrics = s.livingDistricts[district] ?? newDistrictState();
    if (!cityRecoveryEligible(s.ownedProperties, district, metrics, s.rivalStrategy.pressure[district] ?? 0)) return fail('This district does not need a recovery project');
    if (current.recovery || current.planning || current.nextRecoveryAt > now) return fail('District work or a recovery cooldown is still active');
    const cost = cityCapitalCost(s.ownedProperties, district, 12);
    if (s.money.lt(cost)) return fail('Not enough cash for the recovery crew');
    if ((s.warehouseStock.steel ?? 0) < 4) return fail('Recovery needs 4 Structural Steel');
    const propertyIds = LIVING_DISTRICTS.find(d => d.id === district)!.tiers.filter(id => s.ownedProperties[id]?.count > 0);
    const recovery = { propertyIds, startedAt: now, dueAt: now + 180_000, cost };
    set({ money: s.money.subtract(cost), warehouseStock: { ...s.warehouseStock, steel: s.warehouseStock.steel - 4 },
      cityLife: headline({ ...s.cityLife, districts: { ...s.cityLife.districts, [district]: { ...current, recovery, nextRecoveryAt: now + 30 * 60_000 } } },
        { id: `recovery-${district}-${now}`, district, at: now, title: `${cityDistrictName(s.cityLife, district)} begins its comeback`, detail: 'Repair crews assigned / No new debt / 3m recovery project.' }) });
    get()._logTx('expense', 'City district recovery', -cost);
    return { ok: true };
  },
  tickCityLife: (now = Date.now()) => {
    if (!Number.isSafeInteger(now) || now < 0) return;
    const s = get(); let life = s.cityLife, changed = false;
    const districts = { ...life.districts }, properties = { ...s.ownedProperties }, metrics = { ...s.livingDistricts }, pressure = { ...s.rivalStrategy.pressure };
    for (const d of LIVING_DISTRICTS) {
      const current = districts[d.id]; if (!current) continue;
      const next = { ...current }, owned = districtOwnedCount(properties, d.id) > 0;
      if (current.planning && current.planning.dueAt <= now) {
        changed = true; next.planning = null;
        if (owned) { next.plan = current.planning.plan; next.level = current.planning.level; }
        life = headline(life, { id: `plan-complete-${d.id}-${current.planning.startedAt}`, district: d.id, at: current.planning.dueAt,
          title: owned ? `${CITY_PLANS[current.planning.plan].name} district opens` : 'District construction archived',
          detail: owned ? `Level ${next.level} masterplan now shapes local demand and workforce conditions.` : 'No properties remain in this district. Committed construction costs are not refunded.' });
      }
      if (current.recovery && current.recovery.dueAt <= now) {
        changed = true; next.recovery = null;
        if (owned) {
          for (const id of current.recovery.propertyIds) if (properties[id]?.count > 0) properties[id] = { ...properties[id], condition: Math.min(100, (properties[id].condition ?? 100) + 20) };
          const local = metrics[d.id] ?? newDistrictState();
          metrics[d.id] = { ...local, morale: clampMetric(local.morale + 8), reputation: clampMetric(local.reputation + 4) };
          pressure[d.id] = Math.max(0, (pressure[d.id] ?? 0) - 6);
        }
        life = headline(life, { id: `recovery-complete-${d.id}-${current.recovery.startedAt}`, district: d.id, at: current.recovery.dueAt,
          title: owned ? 'The comeback crew delivers' : 'Recovery work archived', detail: owned ? 'Original properties: condition +20 / morale +8 / reputation +4 / rival pressure -6.' : 'No acquired properties remain. No completion benefits applied.' });
      }
      districts[d.id] = next;
    }
    if (changed) set({ cityLife: { ...life, districts }, ownedProperties: properties, livingDistricts: metrics, rivalStrategy: { ...s.rivalStrategy, pressure } });
  },
});
