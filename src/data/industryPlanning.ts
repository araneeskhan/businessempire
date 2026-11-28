import { INDUSTRY_FACILITIES, FINISHED_GOODS, RAW_MATERIALS, type FacilityDef, type OutputRoute, type RawMaterialId } from './industry';

export interface IndustryFacility { level: number; active: boolean; route: OutputRoute; progressMs?: number; }
export function facilityStatus(def: FacilityDef, facility: IndustryFacility | undefined, stock: Record<string, number>, capacity: number, total: number) {
  if (!facility) return 'unbuilt' as const;
  if (!facility.active) return 'paused' as const;
  const input = def.inputQtyPerTick * facility.level, output = def.outputQtyPerTick * facility.level;
  if ((stock[def.inputMaterial] ?? 0) < input) return 'inputs' as const;
  const stores = facility.route !== 'export' && !(facility.route === 'military' && def.outputGood === 'munitions');
  if (stores && total - input + output > capacity) return 'storage' as const;
  return 'running' as const;
}
export function industryRestockPlan(facilities: Record<string, IndustryFacility>, stock: Record<string, number>, cycles: number) {
  const demand: Partial<Record<RawMaterialId, number>> = {};
  if (!Number.isSafeInteger(cycles) || cycles < 1 || cycles > 10) return { orders: [], cost: 0, units: 0 };
  for (const def of INDUSTRY_FACILITIES) {
    const facility = facilities[def.id];
    if (!facility?.active || !Number.isSafeInteger(facility.level) || facility.level < 1) continue;
    demand[def.inputMaterial] = (demand[def.inputMaterial] ?? 0) + def.inputQtyPerTick * facility.level * cycles;
  }
  const orders = (Object.keys(demand) as RawMaterialId[]).map(material => ({ material, qty: Math.max(0, demand[material]! - (stock[material] ?? 0)) })).filter(order => order.qty > 0);
  return { orders, cost: orders.reduce((sum, order) => sum + order.qty * RAW_MATERIALS[order.material].costPerUnit, 0), units: orders.reduce((sum, order) => sum + order.qty, 0) };
}
export function industryRouteBenefit(def: FacilityDef, route: OutputRoute) {
  if (route === 'export') return 'Output sold automatically / Business cash';
  if (route === 'military' && def.outputGood === 'munitions') return '6 local army supplies per unit / Not World Army';
  if (route === 'military' && def.id === 'aerospace') return '+10% fleet revenue above 10 stored units';
  if (route === 'military' && def.id === 'nuclear') return '+5% local army attack above 10 stored units';
  if (route === 'domestic' && def.id === 'biolab') return '+15% local hospital recovery speed / Requires over 10 stored units';
  if (route === 'domestic' && ['foundry', 'refinery', 'semiconductor', 'biolab', 'gigafactory', 'motorworks'].includes(def.id)) return def.domesticBuffDesc + ' / Requires over 10 stored units';
  return FINISHED_GOODS[def.outputGood].name + ' retained for freight & mega-projects';
}
