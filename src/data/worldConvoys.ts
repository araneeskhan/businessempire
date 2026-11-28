import { WORLD_UNIT_RULES, WORLD_UNIT_SPEED, WORLD_CAMPAIGN_UNITS, emptyWorldArmy, worldArmyCount, type WorldAccount, type WorldArmy, type WorldEstate, type WorldJob } from './world';
import { marchableArmy } from './worldTactics';

export const SUPPORT_UNITS = ['logistics_crew', 'cargo_carrier'] as const;
export type SupportUnit = typeof SUPPORT_UNITS[number];
export type SupportRoster = Record<SupportUnit, number>;
export type ConvoyArmy = WorldArmy & SupportRoster;
export const SUPPORT_RULES = {
  logistics_crew: { name: 'Logistics Crew', carry: 25, speed: 95, credits: 35, seconds: 12, barracks: 1, logistics: 0 },
  cargo_carrier: { name: 'Armored Carrier', carry: 60, speed: 70, credits: 100, seconds: 25, barracks: 2, logistics: 1 },
} as const;
export const CONVOY_UNITS = [...SUPPORT_UNITS, 'infantry', 'armor', 'artillery', ...WORLD_CAMPAIGN_UNITS] as const;
export const CONVOY_RULES = {
  ...SUPPORT_RULES,
  infantry: { name: WORLD_UNIT_RULES.infantry.name, carry: 8, speed: WORLD_UNIT_SPEED.infantry },
  armor: { name: WORLD_UNIT_RULES.armor.name, carry: 12, speed: WORLD_UNIT_SPEED.armor },
  artillery: { name: WORLD_UNIT_RULES.artillery.name, carry: 4, speed: WORLD_UNIT_SPEED.artillery },
  raider: { name: WORLD_UNIT_RULES.raider.name, carry: 8, speed: WORLD_UNIT_SPEED.raider },
  warden: { name: WORLD_UNIT_RULES.warden.name, carry: 8, speed: WORLD_UNIT_SPEED.warden },
};
export const CONVOY_MIN_CARGO = 10;
export const CONVOY_MAX_CARGO = 100;
export const CONVOY_MAX_ESCORT = 25;
export const SUPPORT_BATCH_LIMIT = 25;
export const SUPPORT_CAPACITY = 100;

export function convoyAvailable(account: WorldAccount): ConvoyArmy {
  return { ...marchableArmy(account), logistics_crew: account.logistics_roster?.logistics_crew ?? 0,
    cargo_carrier: account.logistics_roster?.cargo_carrier ?? 0 };
}

export function suggestedConvoy(account: WorldAccount, reinforcement = false): ConvoyArmy {
  const available = convoyAvailable(account);
  const escort: ConvoyArmy = { ...emptyWorldArmy(), logistics_crew: 0, cargo_carrier: 0 };
  let capacity = 0;
  for (const unit of CONVOY_UNITS) {
    if (reinforcement && (unit === 'logistics_crew' || unit === 'cargo_carrier')) continue;
    const rule = CONVOY_RULES[unit];
    const count = Math.min(available[unit] ?? 0, reinforcement ? 10 : Math.ceil((CONVOY_MIN_CARGO - capacity) / rule.carry));
    if (count > 0) escort[unit] = count;
    capacity += count * rule.carry;
    if (capacity >= CONVOY_MIN_CARGO) break;
  }
  return escort;
}

export const supportCount = (roster?: Partial<SupportRoster>) => SUPPORT_UNITS.reduce((total, unit) => total + (roster?.[unit] ?? 0), 0);
export const convoyEscortCount = (army: ConvoyArmy) => worldArmyCount(army) + supportCount(army);

export function supportRosterUsed(account: WorldAccount, jobs: readonly WorldJob[]) {
  return supportCount(account.logistics_roster) + jobs.reduce((sum, job) =>
    sum + (job.support_unit ? job.count ?? 0 : supportCount(job.support_escort)), 0);
}

export function logisticsTrainingQuote(account: WorldAccount, unit: SupportUnit, quantity: number) {
  const rule = SUPPORT_RULES[unit];
  const factor = Math.round((account.command_training_factor ?? 1) * 10000);
  const adjusted = Math.ceil(quantity / 5) * rule.seconds * (100 - 10 * (account.barracks_level - 1)) *
    (100 - 3 * account.logistics_level) * factor;
  return { credits: quantity * rule.credits, seconds: Math.max(3, Math.ceil(adjusted / 100000000)) };
}

export function supplyConvoyQuote(account: WorldAccount, target: WorldEstate, army: ConvoyArmy, cargo: number) {
  const baseSeconds = Math.min(900, Math.max(30, Math.ceil(Math.hypot(account.x - target.x, account.y - target.y) * 6)));
  const marchFactor = Math.round((account.command_march_factor ?? 1) * 100) * (100 - 4 * account.logistics_level);
  const speed = CONVOY_UNITS.reduce((slowest, unit) => (army[unit] ?? 0) > 0 ? Math.min(slowest, CONVOY_RULES[unit].speed) : slowest, Infinity);
  const outbound = Math.max(15, Math.ceil(baseSeconds * marchFactor / (100 * (Number.isFinite(speed) ? speed : 100))));
  const travelSupplies = Math.max(5, Math.ceil(outbound / 60));
  const capacity = CONVOY_UNITS.reduce((sum, unit) => sum + (army[unit] ?? 0) * CONVOY_RULES[unit].carry, 0);
  return { outbound, travelSupplies, capacity, totalSupplies: cargo + travelSupplies };
}

export function supplyConvoyIssue(account: WorldAccount, target: WorldEstate, jobs: readonly WorldJob[], army: ConvoyArmy, cargo: number, now: number, reinforcement = false) {
  if (!account.supply_convoy_version) return 'Supply convoys are unavailable on this world.';
  if (target.mine || !target.ally || target.world_id !== account.world_id) return 'Choose an alliance member in your world.';
  if (jobs.some(job => job.kind === 'transport')) return 'Your supply convoy or reinforcement is already deployed.';
  if (Date.parse(account.next_convoy_at ?? '') > now) return 'Support missions have a ten-minute dispatch cooldown.';
  const available = convoyAvailable(account);
  if (army.spy !== 0 || CONVOY_UNITS.some(unit => {
    const count = army[unit] ?? 0;
    return !Number.isSafeInteger(count) || count < 0 || count > (available[unit] ?? 0);
  })) {
    return 'Choose an escort from troops available outside home reserves.';
  }
  const count = convoyEscortCount(army);
  if (count < 1 || count > CONVOY_MAX_ESCORT) return 'Choose between 1 and 25 escort troops.';
  if (reinforcement ? cargo !== 0 || supportCount(army) > 0
    : !Number.isSafeInteger(cargo) || cargo < CONVOY_MIN_CARGO || cargo > CONVOY_MAX_CARGO) {
    return reinforcement ? 'Choose combat troops to reinforce your ally.' : 'Choose between 10 and 100 supplies.';
  }
  const quote = supplyConvoyQuote(account, target, army, cargo);
  if (cargo > quote.capacity) return 'Add more escort troops or reduce the cargo.';
  if (account.supplies < quote.totalSupplies) return reinforcement ? 'You need more supplies for the journey.' : 'You need supplies for both the cargo and the journey.';
  return null;
}
