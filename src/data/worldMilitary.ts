import { armyItemEntries } from './armyExpedition';
import { normalizeFieldLoot } from './fieldLoot';
import { emptyWorldArmy, WORLD_UNIT_RULES, WORLD_ALL_UNITS, worldUnitCount, worldUnitsFor, worldArmyCount, worldArmyPower, worldArmyMarchSpeed, worldTravelSeconds,
  type WorldAccount, type WorldArmy, type WorldEstate, type WorldJob, type WorldSnapshot, type WorldStance, type WorldUnit, type WorldUpgrade } from './world';

import { terrainPower, worldTerrain, WORLD_TERRAIN, type WorldTerrain } from './worldTactics';
import { armyRoster } from './armyRoster';

export const WORLD_MILITARY_VERSION = 3;
export const WORLD_COMBAT_STATS = {
  infantry: { attack: 4, defense: 5, health: 100 },
  armor: { attack: 11, defense: 12, health: 150 },
  artillery: { attack: 8, defense: 6, health: 75 },
  spy: { attack: 0, defense: 0, health: 50 },
  raider: { attack: 7, defense: 5, health: 90 },
  warden: { attack: 5, defense: 11, health: 130 },
} as const;
const mobilization: Record<WorldUnit, number> = { infantry: 2, armor: 6, artillery: 4, spy: 0, raider: 4, warden: 5 };
export const WORLD_STANCES: Record<WorldStance, { label: string; attack: number; casualties: number; haul: number; supplies: number }> = {
  balanced: { label: 'Balanced', attack: 1, casualties: 1, haul: 1, supplies: 1 },
  assault: { label: 'Assault', attack: 1.15, casualties: 1.2, haul: 1.05, supplies: 1.2 },
  cautious: { label: 'Cautious', attack: 0.92, casualties: 0.8, haul: 0.8, supplies: 0.9 },
};
export const WORLD_UPGRADES: Record<WorldUpgrade, { name: string; field: keyof WorldAccount; baseCost: number; seconds: number; research: boolean; benefit: string }> = {
  barracks: { name: 'Barracks', field: 'barracks_level', baseCost: 600, seconds: 60, research: false, benefit: 'Unit unlocks, larger roster, faster recruitment' },
  hospital: { name: 'Field Hospital', field: 'hospital_level', baseCost: 500, seconds: 45, research: false, benefit: 'More beds, treatment slots and faster recovery' },
  fort: { name: 'Fortifications', field: 'fort_level', baseCost: 400, seconds: 45, research: false, benefit: '+8% fort defense per level' },
  weapons: { name: 'Weapons Research', field: 'weapons_level', baseCost: 600, seconds: 90, research: true, benefit: '+6% attack per level' },
  armor: { name: 'Protective Armor', field: 'armor_level', baseCost: 550, seconds: 90, research: true, benefit: '+6% home defense per level' },
  logistics: { name: 'Military Logistics', field: 'logistics_level', baseCost: 500, seconds: 75, research: true, benefit: 'Faster training and travel, cheaper supplies, more deployments' },
};
export const WORLD_UNIT_UNLOCK: Record<WorldUnit, number> = { infantry: 1, armor: 2, artillery: 3, spy: 2, raider: 2, warden: 3 };
export const troopCapacity = (a: WorldAccount) => a.army_expansion_version ? 3000 + (a.barracks_level - 1) * 500 : 1000 + (a.barracks_level - 1) * 250;
export const hospitalCapacity = (a: WorldAccount) => 100 + a.hospital_level * 100;
export const trainingSlots = (a: WorldAccount) => (a.army_expansion_version ? 3 : 2) + Math.floor(a.barracks_level / 2);
export const trainingBatchLimit = (a: WorldAccount) => a.army_expansion_version ? 500 : 100;
/** Maximum affordable recruits or patients, matching the server's rounded-up cost. */
export function affordableTroopCount(a: WorldAccount, unit: WorldUnit, heal = false) {
  const credits = Math.max(0, Number.isFinite(a.credits) ? Math.floor(a.credits) : 0);
  const price = WORLD_UNIT_RULES[unit].cost;
  if (heal) return Math.floor(credits * 5 / (price * 2));
  return a.army_expansion_version ? Math.floor(credits * 4 / (price * 3)) : Math.floor(credits / price);
}
export const healingSlots = (a: WorldAccount) => 1 + Math.floor(a.hospital_level / 2);
export const deploymentSlots = (a: WorldAccount) => 3 + Math.floor(a.logistics_level / 2);
export const netMilitarySupplies = (a: WorldAccount) => (a.base_supply_per_hour ?? 120) + (a.business_supply_per_hour ?? 0) - (a.upkeep_per_hour ?? 0);
export const FIELD_RESUPPLY = { credits: 1000, supplies: 50 } as const;
export const needsFieldResupply = (a: WorldAccount) => a.supplies < FIELD_RESUPPLY.supplies && netMilitarySupplies(a) <= 0;
export const attackMultiplier = (a: WorldAccount, stance: WorldStance) => (1 + a.weapons_level * 0.06) * WORLD_STANCES[stance].attack * (a.command_attack_multiplier??1);
export const defenseMultiplier = (a: WorldAccount) => (1 + a.fort_level * 0.08) * (1 + a.armor_level * 0.06)
  * (a.defense_posture === 'fortified' ? 1.08 : a.defense_posture === 'counterattack' ? 0.96 : 1);

export function trainingQuote(a: WorldAccount, unit: WorldUnit, count: number, heal = false) {
  if (count <= 0) return { credits: 0, seconds: 0, power: 0 };
  const base = WORLD_UNIT_RULES[unit];
  if (!heal && a.army_expansion_version) return { credits: Math.ceil(base.cost * count * .75),
    seconds: Math.max(3, Math.ceil(base.seconds * Math.ceil(count / 10) * (100 - 10 * (a.barracks_level - 1)) * (100 - 3 * a.logistics_level)*Math.round((a.command_training_factor??1)*10000)/100000000)),
    power: Math.round(base.power * count * (100 + 4 * a.weapons_level + 4 * a.armor_level) / 100) };
  return { credits: Math.ceil(base.cost * count * (heal ? 40 : 100) / 100),
    seconds: Math.max(3, Math.ceil(base.seconds * count * (heal ? 50 * (100 - 8 * (a.hospital_level - 1))
      : (100 - 10 * (a.barracks_level - 1)) * (100 - 3 * a.logistics_level)) / 10000)),
    power: Math.round(base.power * count * (100 + 4 * a.weapons_level + 4 * a.armor_level) / 100) };
}
export function upgradeQuote(a: WorldAccount, key: WorldUpgrade) {
  const rule = WORLD_UPGRADES[key]; const level = Number(a[rule.field]);
  const factor = rule.research ? level + 1 : level;
  return { level, next: level + 1, credits: rule.baseCost * factor * factor, seconds: rule.seconds * factor,
    locked: rule.research && a.barracks_level < 2 };
}
export function upgradeImpact(a: WorldAccount, key: WorldUpgrade) {
  const rule = WORLD_UPGRADES[key], level = Number(a[rule.field]);
  const after = { ...a, [rule.field]: Math.min(5, level + 1) };
  const factor = (value: number) => 'x' + value.toFixed(2);
  switch (key) {
    case 'barracks': return { label: 'Roster capacity', current: String(troopCapacity(a)), next: String(troopCapacity(after)) };
    case 'hospital': return { label: 'Hospital beds', current: String(hospitalCapacity(a)), next: String(hospitalCapacity(after)) };
    case 'fort': case 'armor': return { label: 'Home defense modifier', current: factor(defenseMultiplier(a)), next: factor(defenseMultiplier(after)) };
    case 'weapons': return { label: 'Attack modifier', current: factor(attackMultiplier(a,'balanced')), next: factor(attackMultiplier(after,'balanced')) };
    case 'logistics': return { label: 'Travel multiplier', current: factor(1 - a.logistics_level * 0.04), next: factor(1 - after.logistics_level * 0.04) };
  }
}
export function rosterSummary(a: WorldAccount, jobs: WorldJob[]) {
  const roster = armyRoster(a, jobs);
  return { ...roster, deployed: roster.marching, total: roster.capacityUsed,
    beds: roster.wounded + roster.healing, capacity: troopCapacity(a) };
}
export function missionQuote(a: WorldAccount, target: WorldEstate, army: WorldArmy, kind: 'raid' | 'duel' | 'spy', stance: WorldStance, openCampaign = false, freeFieldDispatch = false) {
  const supplySeconds=worldTravelSeconds(a,target),baseSeconds = Math.max(15,Math.ceil(supplySeconds*Math.round((a.command_march_factor??1)*100)/100));
  const seconds=(a.army_expansion_version??0)>=5?Math.max(15,Math.ceil(baseSeconds*100/worldArmyMarchSpeed(army))):baseSeconds; const count = worldArmyCount(army);
  const terrain = worldTerrain(target.x, target.y);
  const supplyPercent = kind === 'spy' ? 100 : stance === 'assault' ? 120 : stance === 'cautious' ? 90 : 100;
  return { seconds, credits: kind === 'raid' && !freeFieldDispatch ? 15 + WORLD_ALL_UNITS.reduce((cost, unit) => cost + worldUnitCount(army, unit) * mobilization[unit], 0) : kind === 'spy' ? 5 + army.spy * 5 : 0,
    terrain, supplies: (openCampaign && kind !== 'spy') || (freeFieldDispatch && kind === 'raid') ? 0 : Math.max(5, Math.ceil((Math.ceil(count / 3) + Math.ceil(supplySeconds / 30)) * (100 - 5 * a.logistics_level)
      * supplyPercent * Math.round(WORLD_TERRAIN[terrain].supplies * 100) / 1_000_000)),
    multiplier: kind === 'spy' ? 1 : attackMultiplier(a, stance),
    power: Math.round(terrainPower(army, terrain) * attackMultiplier(a, stance)),
    remaining: worldUnitsFor(a).reduce((result, unit) => ({ ...result, [unit]: worldUnitCount(a.troops,unit) - worldUnitCount(army,unit) }), {} as WorldArmy) };
}

/** Trim an initial suggestion to the current march budget. Manual choices still use the full quote. */
export function affordableMarchSuggestion(account: WorldAccount, target: WorldEstate, suggestion: WorldArmy,
  kind: 'raid' | 'duel' | 'spy', stance: WorldStance, openCampaign = false, freeFieldDispatch = false): WorldArmy {
  const fits = (army: WorldArmy) => {
    const quote = missionQuote(account, target, army, kind, stance, openCampaign, freeFieldDispatch);
    return quote.credits <= account.credits && quote.supplies <= account.supplies;
  };
  if (fits(suggestion)) return suggestion;
  const units = worldUnitsFor(account).filter(unit => worldUnitCount(suggestion, unit) > 0);
  let army = emptyWorldArmy();
  for (let count = 0; count < worldArmyCount(suggestion); count++) {
    const ordered = units.filter(unit => worldUnitCount(army, unit) < worldUnitCount(suggestion, unit))
      .sort((a, b) => (worldUnitCount(army, a) + 1) / worldUnitCount(suggestion, a)
        - (worldUnitCount(army, b) + 1) / worldUnitCount(suggestion, b));
    const next = ordered.map(unit => ({ ...army, [unit]: worldUnitCount(army, unit) + 1 })).find(fits);
    if (!next) break;
    army = next;
  }
  // When even one unit is unaffordable, show its actual minimum cost.
  if (worldArmyCount(army) === 0 && units.length) {
    const unit = units.reduce((cheapest, candidate) => mobilization[candidate] < mobilization[cheapest] ? candidate : cheapest);
    return { ...army, [unit]: 1 };
  }
  return army;
}

/** Room for one unit type after all other selected units have used their share. */
export function formationUnitLimit(army: WorldArmy, available: WorldArmy, unit: WorldUnit, limit: number) {
  return Math.max(0, Math.min(worldUnitCount(available, unit), limit - worldArmyCount(army) + worldUnitCount(army, unit)));
}

export function marchFormationIssue(account: WorldAccount, army: WorldArmy, kind: 'raid' | 'duel' | 'spy'): string | null {
  if (worldUnitsFor(account).some(unit => !Number.isSafeInteger(worldUnitCount(army,unit)) || worldUnitCount(army,unit) < 0)) return 'Choose whole troop counts.';
  const total = worldArmyCount(army);
  if (total === 0) return 'Choose at least one troop to send.';
  if (total > 250) return 'A march can contain at most 250 troops.';
  if (kind === 'spy' ? army.spy !== total : army.spy > 0) {
    return kind === 'spy' ? 'Only operatives can scout.' : 'Operatives cannot join a combat march.';
  }
  if (WORLD_ALL_UNITS.some(unit => worldUnitCount(army,unit) > worldUnitCount(account.troops,unit))) return 'Some selected troops are no longer ready.';
  return null;
}

// Presentation-only forecast. The server resolves against the garrison at arrival.
export function combatEstimate(attack: WorldArmy, defense: WorldArmy, attackMod: number, defenseMod: number, terrain?: WorldTerrain, campaign = false) {
  const counters = (army: WorldArmy, enemy: WorldArmy) => Math.min(army.infantry, enemy.artillery) * 1.2
    + Math.min(army.armor, enemy.infantry) * 3 + Math.min(army.artillery, enemy.armor) * 3
    + (campaign ? 2 * (Math.min(army.raider ?? 0, enemy.artillery) + Math.min(army.artillery, enemy.warden ?? 0)
      + Math.min(army.warden ?? 0, enemy.raider ?? 0)) : 0);
  const attackBase = terrain ? terrainPower(attack, terrain) : campaign ? WORLD_ALL_UNITS.reduce((sum, unit) =>
    sum + worldUnitCount(attack,unit) * WORLD_COMBAT_STATS[unit].attack,0) : worldArmyPower(attack) - attack.spy;
  const attackPower = (attackBase + counters(attack, defense)) * attackMod;
  const defenseBase = campaign ? WORLD_ALL_UNITS.reduce((sum, unit) =>
    sum + worldUnitCount(defense,unit) * WORLD_COMBAT_STATS[unit].defense * (terrain && unit !== 'spy' ? WORLD_TERRAIN[terrain][unit] : 1), 0)
    : terrain ? terrainPower(defense, terrain) : worldArmyPower(defense) - defense.spy;
  const defensePower = (defenseBase + counters(defense, attack)) * defenseMod * (terrain ? WORLD_TERRAIN[terrain].defense : 1);
  return { attackPower: Math.round(attackPower), defensePower: Math.round(defensePower),
    advantage: attackPower > defensePower, ratio: attackPower / Math.max(1, defensePower) };
}

// Old deployments remain readable; commands require the matching server version.
export function normalizeWorldSnapshot(data: WorldSnapshot): WorldSnapshot {
  const raw = data.account;
  // Normalize only the view sent to the client; never write repaired counts back to the server.
  const army = (value: WorldArmy | null | undefined): WorldArmy => {
    const result = { ...emptyWorldArmy(), ...value };
    for (const unit of raw ? worldUnitsFor(raw) : WORLD_ALL_UNITS) {
      const n = value?.[unit];
      result[unit] = typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0;
    }
    return result;
  };
  const troops = raw ? army(raw.troops) : emptyWorldArmy();
  const account: WorldAccount | null = raw ? { ...raw, troops, wounded: army(raw.wounded),
    ...(raw.defense_reserve ? { defense_reserve: army(raw.defense_reserve) } : {}),
    barracks_level: raw.barracks_level ?? 1, hospital_level: raw.hospital_level ?? 1,
    weapons_level: raw.weapons_level ?? 0, armor_level: raw.armor_level ?? 0, logistics_level: raw.logistics_level ?? 0,
    defense_posture: raw.defense_posture ?? 'balanced', power: raw.power ?? worldArmyPower(troops), available_power: raw.available_power ?? worldArmyPower(troops),
    escrow_credits: raw.escrow_credits ?? 0, trained_total: raw.trained_total ?? 0, troops_killed: raw.troops_killed ?? 0,
    troops_lost: raw.troops_lost ?? 0, credits_spent: raw.credits_spent ?? 0, looted_total: raw.looted_total ?? 0, looted_lost: raw.looted_lost ?? 0 } : null;
  const jobs = Array.isArray(data.jobs) ? data.jobs.map(job => ({ ...job, army: army(job.army) })) : [];
  const incoming = Array.isArray(data.incoming) ? data.incoming.map(job => ({ ...job, army: army(job.army) })) : [];
  const inventory = data.army_inventory;
  const army_inventory = inventory && typeof inventory === 'object' ? {
    ...inventory,
    silver: Number.isSafeInteger(inventory.silver) && inventory.silver > 0 ? inventory.silver : 0,
    items: Object.fromEntries(armyItemEntries(inventory.items).map(({ id, quantity }) => [id, quantity])),
  } : undefined;
  return { ...data, field_loot: normalizeFieldLoot(data.field_loot), army_inventory, account, jobs, incoming, reports: Array.isArray(data.reports) ? data.reports : [], military_version: data.military_version ?? 1, journal: data.journal ?? [] };
}
