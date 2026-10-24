import { WORLD_UNIT_RULES, WORLD_UNITS, worldArmyCount, worldArmyPower, worldTravelSeconds,
  type WorldAccount, type WorldArmy, type WorldEstate, type WorldJob, type WorldSnapshot, type WorldStance, type WorldUnit, type WorldUpgrade } from './world';

import { terrainPower, worldTerrain, WORLD_TERRAIN, type WorldTerrain } from './worldTactics';
import { armyRoster } from './armyRoster';

export const WORLD_MILITARY_VERSION = 3;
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
export const WORLD_UNIT_UNLOCK: Record<WorldUnit, number> = { infantry: 1, armor: 2, artillery: 3, spy: 2 };
export const troopCapacity = (a: WorldAccount) => 1000 + (a.barracks_level - 1) * 250;
export const hospitalCapacity = (a: WorldAccount) => 100 + a.hospital_level * 100;
export const trainingSlots = (a: WorldAccount) => 2 + Math.floor(a.barracks_level / 2);
export const healingSlots = (a: WorldAccount) => 1 + Math.floor(a.hospital_level / 2);
export const deploymentSlots = (a: WorldAccount) => 3 + Math.floor(a.logistics_level / 2);
export const attackMultiplier = (a: WorldAccount, stance: WorldStance) => (1 + a.weapons_level * 0.06) * WORLD_STANCES[stance].attack;
export const defenseMultiplier = (a: WorldAccount) => (1 + a.fort_level * 0.08) * (1 + a.armor_level * 0.06)
  * (a.defense_posture === 'fortified' ? 1.08 : a.defense_posture === 'counterattack' ? 0.96 : 1);

export function trainingQuote(a: WorldAccount, unit: WorldUnit, count: number, heal = false) {
  if (count <= 0) return { credits: 0, seconds: 0, power: 0 };
  const base = WORLD_UNIT_RULES[unit];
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
export function missionQuote(a: WorldAccount, target: WorldEstate, army: WorldArmy, kind: 'raid' | 'duel' | 'spy', stance: WorldStance) {
  const seconds = worldTravelSeconds(a, target); const count = worldArmyCount(army);
  const terrain = worldTerrain(target.x, target.y);
  const supplyPercent = kind === 'spy' ? 100 : stance === 'assault' ? 120 : stance === 'cautious' ? 90 : 100;
  return { seconds, credits: kind === 'raid' ? 15 + army.infantry * 2 + army.armor * 6 + army.artillery * 4 : kind === 'spy' ? 5 + army.spy * 5 : 0,
    terrain, supplies: Math.max(5, Math.ceil((Math.ceil(count / 3) + Math.ceil(seconds / 30)) * (100 - 5 * a.logistics_level)
      * supplyPercent * Math.round(WORLD_TERRAIN[terrain].supplies * 100) / 1_000_000)),
    multiplier: kind === 'spy' ? 1 : attackMultiplier(a, stance),
    power: Math.round(terrainPower(army, terrain) * attackMultiplier(a, stance)),
    remaining: WORLD_UNITS.reduce((result, unit) => ({ ...result, [unit]: a.troops[unit] - army[unit] }), {} as WorldArmy) };
}

// Presentation-only forecast. The server resolves against the garrison at arrival.
export function combatEstimate(attack: WorldArmy, defense: WorldArmy, attackMod: number, defenseMod: number, terrain?: WorldTerrain) {
  const counters = (army: WorldArmy, enemy: WorldArmy) => Math.min(army.infantry, enemy.artillery) * 1.2
    + Math.min(army.armor, enemy.infantry) * 3 + Math.min(army.artillery, enemy.armor) * 3;
  const attackPower = ((terrain ? terrainPower(attack, terrain) : worldArmyPower(attack) - attack.spy) + counters(attack, defense)) * attackMod;
  const defensePower = ((terrain ? terrainPower(defense, terrain) : worldArmyPower(defense) - defense.spy) + counters(defense, attack)) * defenseMod * (terrain ? WORLD_TERRAIN[terrain].defense : 1);
  return { attackPower: Math.round(attackPower), defensePower: Math.round(defensePower),
    advantage: attackPower > defensePower, ratio: attackPower / Math.max(1, defensePower) };
}

// Old deployments remain readable; commands require the matching server version.
export function normalizeWorldSnapshot(data: WorldSnapshot): WorldSnapshot {
  const raw = data.account;
  const account: WorldAccount | null = raw ? { ...raw, barracks_level: raw.barracks_level ?? 1, hospital_level: raw.hospital_level ?? 1,
    weapons_level: raw.weapons_level ?? 0, armor_level: raw.armor_level ?? 0, logistics_level: raw.logistics_level ?? 0,
    defense_posture: raw.defense_posture ?? 'balanced', power: raw.power ?? worldArmyPower(raw.troops), available_power: raw.available_power ?? worldArmyPower(raw.troops),
    escrow_credits: raw.escrow_credits ?? 0, trained_total: raw.trained_total ?? 0, troops_killed: raw.troops_killed ?? 0,
    troops_lost: raw.troops_lost ?? 0, credits_spent: raw.credits_spent ?? 0, looted_total: raw.looted_total ?? 0, looted_lost: raw.looted_lost ?? 0 } : null;
  return { ...data, account, military_version: data.military_version ?? 1, journal: data.journal ?? [] };
}
