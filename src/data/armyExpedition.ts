import { WORLD_ALL_UNITS, WORLD_UNIT_RULES, emptyWorldArmy, worldArmyCount, worldArmyPower, worldArmyMarchSpeed, worldTravelSeconds, worldUnitsFor, worldUnitCount, type WorldAccount, type WorldArmy, type WorldJob } from './world';
import { SUPPORT_RULES, SUPPORT_UNITS, supportCount, type SupportRoster } from './worldConvoys';

export const ARMY_ITEMS = {
  speed_1m: { name: '1-minute speed-up', detail: 'Training, healing or a facility upgrade', seconds: 60, price: 120, kind: 'speed' },
  speed_5m: { name: '5-minute speed-up', detail: 'Training, healing or a facility upgrade', seconds: 300, price: 500, kind: 'speed' },
  speed_15m: { name: '15-minute speed-up', detail: 'Training, healing or a facility upgrade', seconds: 900, price: 1350, kind: 'speed' },
  speed_60m: { name: '1-hour speed-up', detail: 'Training, healing or a facility upgrade', seconds: 3600, price: 5000, kind: 'speed' },
  peace_8h: { name: '8-hour peace treaty', detail: 'Protect your estate from player raids', seconds: 28800, price: 8000, kind: 'peace' },
  peace_24h: { name: '24-hour peace treaty', detail: 'Protect your estate from player raids', seconds: 86400, price: 20000, kind: 'peace' },
  silver_crate: { name: 'Silver crate', detail: 'Open to receive 1,000 silver', seconds: 0, price: 0, kind: 'crate' },
  credit_crate: { name: 'War-credit crate', detail: 'Open to receive 1,000 war credits', seconds: 0, price: 3000, kind: 'crate' },
  supply_crate: { name: 'Supply crate', detail: 'Open to receive 50 supplies', seconds: 0, price: 1000, kind: 'crate' },
  assault_orders: { name: 'Assault orders', detail: '+5% attack for new marches for 15 minutes', seconds: 900, price: 5000, kind: 'boost' },
  training_orders: { name: 'Training orders', detail: 'New training is 10% faster for 15 minutes', seconds: 900, price: 3500, kind: 'boost' },
  command_seal: { name: 'Command seal', detail: 'Recruit and promote generals', seconds: 0, price: 0, kind: 'seal' },
} as const;
export type ArmyItem = keyof typeof ARMY_ITEMS;
export const ARMY_ITEM_IDS = Object.keys(ARMY_ITEMS) as ArmyItem[];

export function armyItemEntries(items: Partial<Record<ArmyItem, number>> | null | undefined) {
  return ARMY_ITEM_IDS.flatMap(id => {
    const quantity = items?.[id];
    return typeof quantity === 'number' && Number.isSafeInteger(quantity) && quantity > 0 ? [{ id, quantity }] : [];
  });
}
export interface ArmyInventory { silver: number; items: Partial<Record<ArmyItem, number>>; peace_until: string | null; assault_until?: string | null; training_until?: string | null; }
export function inventoryUseIssue(id: ArmyItem, snapshot: import('./world').WorldSnapshot, now: number) {
  const { account, army_inventory: inventory, jobs } = snapshot;
  const item = ARMY_ITEMS[id];
  if (!inventory?.items?.[id]) return 'Item out of stock';
  if (id === 'supply_crate' && (account?.supplies ?? 0) > 450) return 'Supply storage is full';
  if (id === 'credit_crate' && (account?.credits ?? 0) + (account?.escrow_credits ?? 0) > 19000) return 'War-credit storage is full';
  if (id === 'silver_crate' && inventory.silver > 1e12 - 1000) return 'Silver storage is full';
  if (item.kind === 'peace') {
    if (jobs.some(job => job.kind === 'raid')) return 'Your raiding troops must return before using a peace treaty';
    const expiry = Math.max(now, Date.parse(inventory.peace_until ?? '') || 0, Date.parse(account?.shield_until ?? '') || 0);
    if (expiry + item.seconds * 1000 > now + 7 * 86400_000) return 'Protection can stack up to 7 days';
  }
  if (item.kind === 'boost') {
    const activeUntil = id === 'assault_orders' ? inventory.assault_until : inventory.training_until;
    if ((Date.parse(activeUntil ?? '') || 0) + item.seconds * 1000 > now + 2 * 3600_000) return 'Boost duration can stack up to 2 hours';
  }
  return null;
}

export type ExpeditionKind = 'mine' | 'camp' | 'ruins' | 'convoy';
export const EXPEDITION_SITES = {
  mine:{name:'Silver mine',detail:'Gather silver and useful items',power:80,minSilver:4000,maxSilver:6000,seconds:60,perLevel:30},
  camp:{name:'Raider camp',detail:'Clear raiders for speed-ups and command seals',power:120,minSilver:3000,maxSilver:5000,seconds:45,perLevel:20},
  ruins:{name:'Ancient ruins',detail:'Recover command seals and rare supplies',power:100,minSilver:1000,maxSilver:3000,seconds:90,perLevel:25},
  convoy:{name:'Supply convoy',detail:'Secure resource crates for your army',power:110,minSilver:2000,maxSilver:4000,seconds:60,perLevel:15},
} as const;
export interface SilverMine { id: string; world_id: number; x: number; y: number; level: number; busy_until: string | null; site_type?: ExpeditionKind; }
export const expeditionOccupied = (site: SilverMine, now: number) => Date.parse(site.busy_until ?? '') > now;

export function nearbyExpeditions(sites: readonly SilverMine[], home: { x: number; y: number }, now: number) {
  return sites.map(site => ({ site, kind: site.site_type ?? 'mine' as ExpeditionKind,
    occupied: expeditionOccupied(site, now), distance: Math.hypot(site.x - home.x, site.y - home.y) }))
    .sort((a, b) => Number(a.occupied) - Number(b.occupied) || a.distance - b.distance || a.site.id.localeCompare(b.site.id));
}

export interface MiningMission {
  id: string; mine_id: string; level: number; army: WorldArmy; started_at: string; arrives_at: string;
  gathers_at: string; returns_at: string; from_x: number; from_y: number; to_x: number; to_y: number;
  site_type?: ExpeditionKind; general_id?: import('./worldGenerals').WorldGeneralId | null; general_rank?: number;
  support_escort?: Partial<SupportRoster>; silver_capacity?: number | null;
  recalled_at?: string | null; recall_progress?: number | null;
}
export interface MiningReceipt { id: string; created_at: string; level: number; silver: number; items: Partial<Record<ArmyItem, number>>; site_type?: ExpeditionKind; troops_returned?: number; outcome?: 'victory' | 'defeat' | 'recalled' | null; casualties?: WorldArmy | null; wounded?: WorldArmy | null; general_id?: import('./worldGenerals').WorldGeneralId | null; general_xp?: number; silver_capacity?: number | null; cargo_units_returned?: number; }
/** Old receipts can omit losses; never display negative losses for malformed data. */
export function expeditionLosses(receipt: Pick<MiningReceipt, 'casualties' | 'wounded'>) {
  const count = (value: number | undefined) => Number.isFinite(value) ? Math.max(0, Math.floor(value!)) : 0;
  return WORLD_ALL_UNITS.map(unit => {
    const casualties = count(receipt.casualties?.[unit]);
    const wounded = Math.min(casualties, count(receipt.wounded?.[unit]));
    return { unit, wounded, lost: casualties - wounded };
  }).filter(row => row.wounded > 0 || row.lost > 0);
}
// Whole percentage arithmetic avoids flooring 6,000 × 1.15 to 6,899 on Hermes.
export const expeditionSilver=(silver:number,factor=1)=>Math.floor(silver*Math.round(factor*100)/100);
// Match the server's expedition success roll. Full-strength formations succeed.
export const expeditionSuccessChance = (power:number, recommended:number) =>
  recommended <= 0 || power >= recommended ? 1 : Math.max(0.05, Math.min(0.95, Math.max(0, power) / recommended));
export const miningRules = (level: number, kind: ExpeditionKind = 'mine', openCampaign = false, freeFieldDispatch = false) => {
  const tier = Math.max(1, Math.min(5, Math.floor(Number.isFinite(level)?level:1)));
  const rule=EXPEDITION_SITES[kind];
  return { power: rule.power * tier * tier, minSilver: rule.minSilver * tier, maxSilver: rule.maxSilver * tier, gatherSeconds: rule.seconds + tier * rule.perLevel, supplies: freeFieldDispatch || (openCampaign && tier === 1) ? 0 : 5 + tier * 5 };
};
export type ExpeditionFrontline = 'infantry' | 'armor' | 'artillery' | 'raider' | 'warden';
export function miningArmy(account: WorldAccount, requiredPower: number, preferred: ExpeditionFrontline = 'infantry'): WorldArmy {
  const army = emptyWorldArmy(); let power = 0, count = 0;
  const order = [preferred, ...worldUnitsFor(account).filter(unit => unit !== 'spy' && unit !== preferred)];
  for (const unit of order) {
    const available = Math.max(0, worldUnitCount(account.troops,unit) - (account.defense_reserve?.[unit] ?? 0));
    const n = Math.min(available, 500 - count, Math.max(0, Math.ceil((requiredPower - power) / WORLD_UNIT_RULES[unit].power)));
    army[unit] = n; power += n * WORLD_UNIT_RULES[unit].power; count += n;
  }
  return army;
}
export function miningQuote(account: WorldAccount, mine: SilverMine, army: WorldArmy, escort: Partial<SupportRoster> = {}, openCampaign = false, freeFieldDispatch = false) {
  const rule = miningRules(mine.level, mine.site_type, openCampaign, freeFieldDispatch), baseSeconds = Math.max(15,Math.ceil(worldTravelSeconds(account, mine)*Math.round((account.command_march_factor??1)*100)/100));
  const speed = SUPPORT_UNITS.reduce((slowest, unit) => (escort[unit] ?? 0) > 0 ? Math.min(slowest, SUPPORT_RULES[unit].speed) : slowest, worldArmyMarchSpeed(army));
  const seconds = (account.army_expansion_version??0)>=5 ? Math.max(15,Math.ceil(baseSeconds*100/speed)) : baseSeconds;
  const power = Math.round((worldArmyPower(army) - army.spy) * Math.round((account.command_attack_multiplier??1)*10000)/10000);
  const valid = WORLD_ALL_UNITS.every(unit => {
    const count = worldUnitCount(army,unit);
    return Number.isSafeInteger(count) && count >= 0 && count <= Math.max(0, worldUnitCount(account.troops,unit) - (account.defense_reserve?.[unit] ?? 0));
  });
  const belowRecommendedPower = power < rule.power;
  const capacity = account.campaign_version ? 3000 + 40 * worldArmyCount(army)
    + SUPPORT_UNITS.reduce((sum, unit) => sum + (escort[unit] ?? 0) * SUPPORT_RULES[unit].carry * 100, 0) : Infinity;
  const validEscort = supportCount(escort) <= 25 && SUPPORT_UNITS.every(unit => {
    const quantity = escort[unit] ?? 0;
    return Number.isSafeInteger(quantity) && quantity >= 0 && quantity <= (account.logistics_roster?.[unit] ?? 0);
  });
  return { ...rule, belowRecommendedPower, successChance: expeditionSuccessChance(power,rule.power), capacity, validEscort,
    minSilver: Math.min(capacity, expeditionSilver(rule.minSilver,account.command_loot_multiplier)),
    maxSilver: Math.min(capacity, expeditionSilver(rule.maxSilver,account.command_loot_multiplier)), seconds: seconds * 2 + rule.gatherSeconds, travelSeconds: seconds, power,
    ready: valid && validEscort && mine.world_id === account.world_id && army.spy === 0 && worldArmyCount(army) > 0 && worldArmyCount(army) <= 500
      && (!belowRecommendedPower || (account.army_expansion_version ?? 0) >= 3) && account.supplies >= rule.supplies };
}
export function miningJob(mission: MiningMission, now: number): WorldJob {
  const recalled = !!mission.recalled_at && Number.isFinite(Date.parse(mission.recalled_at));
  if (recalled) return { ...mission, kind: 'mine', status: 'returning', target_code: null,
    target_name: EXPEDITION_SITES[mission.site_type ?? 'mine'].name, expedition_started_at: mission.started_at,
    mining_phase: 'Returning after recall', started_at: mission.recalled_at!, due_at: mission.returns_at };
  const returning = now >= Date.parse(mission.gathers_at), gathering = !returning && now >= Date.parse(mission.arrives_at);
  return { ...mission, kind: 'mine', status: returning ? 'returning' : 'outbound', target_code: null, target_name: EXPEDITION_SITES[mission.site_type??'mine'].name,
    expedition_started_at: mission.started_at,
    mining_phase: returning ? 'Returning from site' : gathering ? mission.site_type&&mission.site_type!=='mine'?'Recovering supplies':'Mining silver' : mission.site_type&&mission.site_type!=='mine'?'Marching to site':'Marching to mine',
    started_at: returning ? mission.gathers_at : gathering ? mission.arrives_at : mission.started_at,
    due_at: returning ? mission.returns_at : gathering ? mission.gathers_at : mission.arrives_at };
}
export function canRecallExpedition(job: WorldJob, now: number) {
  return job.kind === 'mine' && job.status === 'outbound' && !job.recalled_at && Date.parse(job.arrives_at ?? '') > now;
}

/** Include active expeditions in roster accounting until the server settles their return. */
export function armyJobsWithExpeditions(jobs: readonly WorldJob[], missions: readonly MiningMission[], now: number): WorldJob[] {
  const seen = new Set(jobs.map(job => job.id));
  const live = new Map(missions.map(mission => [mission.id, miningJob(mission, now)]));
  return [...jobs.map(job => job.kind === 'mine' ? live.get(job.id) ?? job : job),
    ...[...live.values()].filter(job => !seen.has(job.id))];
}

// The snapshot's phase may be several seconds old; derive the marker position
// from the server's mission timestamps until the next snapshot arrives.
export function expeditionMapProgress(job: WorldJob, now: number): number | null {
  if (job.kind !== 'mine') return null;
  const start = Date.parse(job.expedition_started_at ?? '');
  const arrival = Date.parse(job.arrives_at ?? '');
  const gathered = Date.parse(job.gathers_at ?? '');
  const returned = Date.parse(job.returns_at ?? '');
  const recalled = Date.parse(job.recalled_at ?? '');
  if (Number.isFinite(recalled) && returned > recalled && typeof job.recall_progress === 'number' && Number.isFinite(job.recall_progress)) {
    return Math.max(0, Math.min(1, job.recall_progress)) * Math.max(0, Math.min(1, 1 - (now - recalled) / (returned - recalled)));
  }
  if (![start, arrival, gathered, returned, now].every(Number.isFinite) ||
      arrival <= start || gathered < arrival || returned <= gathered) return null;
  if (now < arrival) return Math.max(0, Math.min(1, (now - start) / (arrival - start)));
  if (now < gathered) return 1;
  return Math.max(0, Math.min(1, 1 - (now - gathered) / (returned - gathered)));
}
