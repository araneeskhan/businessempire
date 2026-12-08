export const WORLD_SIZE = 96;
export const WORLD_TILE = 72;
export const WORLD_VIEW_LIMIT = 120;
export const WORLD_UNITS = ['infantry', 'armor', 'artillery', 'spy'] as const;
export const WORLD_CAMPAIGN_UNITS = ['raider', 'warden'] as const;
export const WORLD_ALL_UNITS = [...WORLD_UNITS, ...WORLD_CAMPAIGN_UNITS] as const;
export type WorldUnit = typeof WORLD_ALL_UNITS[number];
export type WorldArmy = Record<typeof WORLD_UNITS[number], number> & Partial<Record<typeof WORLD_CAMPAIGN_UNITS[number], number>>;
export const WORLD_UNIT_RULES: Record<WorldUnit, { name: string; cost: number; seconds: number; power: number }> = {
  // Names are the home roster's (data/rosterIdentity.ts): one cast on both sides.
  infantry: { name: 'Enforcers', cost: 20, seconds: 4, power: 4 },
  armor: { name: 'Juggernauts', cost: 65, seconds: 9, power: 11 },
  artillery: { name: 'Sharpshooters', cost: 50, seconds: 7, power: 8 },
  spy: { name: 'Operatives', cost: 40, seconds: 8, power: 1 },
  raider: { name: 'Raiders', cost: 42, seconds: 6, power: 7 },
  warden: { name: 'Wardens', cost: 57, seconds: 8, power: 8 },
};
export const emptyWorldArmy = (): WorldArmy => ({ infantry: 0, armor: 0, artillery: 0, spy: 0 });
/** Speed is relative to infantry; a formation travels at its slowest unit's pace. */
export const WORLD_UNIT_SPEED: Record<WorldUnit,number> = {infantry:100,armor:80,artillery:70,spy:140,raider:125,warden:85};
export const worldUnitCount = (army: WorldArmy, unit: WorldUnit) => army[unit] ?? 0;
export const worldUnitsFor = (account: Pick<WorldAccount, 'campaign_version'>): readonly WorldUnit[] =>
  (account.campaign_version ?? 0) >= 2 ? WORLD_ALL_UNITS : WORLD_UNITS;
export function worldArmyMarchSpeed(army: WorldArmy): number {
  const speed=WORLD_ALL_UNITS.reduce((slowest,unit)=>worldUnitCount(army,unit)>0?Math.min(slowest,WORLD_UNIT_SPEED[unit]):slowest,Infinity);
  return Number.isFinite(speed)?speed:100;
}
export const worldArmyCount = (army: WorldArmy) => WORLD_ALL_UNITS.reduce((n, key) => n + worldUnitCount(army,key), 0);
export const worldArmyPower = (army: WorldArmy) => WORLD_ALL_UNITS.reduce((n, key) => n + worldUnitCount(army,key) * WORLD_UNIT_RULES[key].power, 0);

export interface WorldBounds { min_x: number; min_y: number; max_x: number; max_y: number; }
export interface WorldEstate {
  ally?: boolean;
  player_code: string; username: string; empire_name: string; avatar_id: string;
  world_id: number; x: number; y: number; power: number; wealth_tier: string;
  properties: string[]; mine: boolean; friend: boolean; raids: boolean; duels: boolean;
  shield_until: string;
  net_worth?: string | number | null; total_earned?: string | number | null;
  prestige_count?: number; synced_at?: string | null; last_active_at?: string | null;
}
export interface WorldAccount {
  army_expansion_version?: number;
  campaign_version?: number;
  base_supply_per_hour?: number;
  business_supply_per_hour?: number;
  upkeep_per_hour?: number;
  supply_convoy_version?: number;
  returned_supply_reserve?: number;
  next_convoy_at?: string | null;
  logistics_roster?: Partial<import('./worldConvoys').SupportRoster>;
  accept_reinforcements?: boolean;
  command_attack_multiplier?: number; command_training_factor?: number; command_march_factor?: number; command_loot_multiplier?: number;
  defense_reserve?: WorldArmy;
  player_code: string; world_id: number; x: number; y: number; credits: number; supplies: number;
  troops: WorldArmy; wounded: WorldArmy; fort_level: number; raids: boolean; duels: boolean;
  shield_until: string; raid_lock_until: string; wins: number; losses: number;
  properties: string[];
  barracks_level: number; hospital_level: number; weapons_level: number; armor_level: number; logistics_level: number;
  defense_posture: 'balanced' | 'fortified' | 'counterattack'; power: number; available_power: number; escrow_credits: number;
  trained_total: number; troops_killed: number; troops_lost: number; credits_spent: number; looted_total: number; looted_lost: number;
}
export interface WorldJob {
  combat_version?: number;
  id: string; kind: 'train' | 'heal' | 'raid' | 'duel' | 'spy' | 'upgrade' | 'objective' | 'mine' | 'transport'; status: 'outbound' | 'returning';
  cargo_supplies?: number;
  support_unit?: import('./worldConvoys').SupportUnit;
  support_escort?: Partial<import('./worldConvoys').SupportRoster>;
  reinforcement?: boolean;
  stationed_at?: string | null;
  mining_phase?: string;
  recall_progress?: number | null;
  recalled_at?: string | null;
  expedition_started_at?: string; arrives_at?: string; gathers_at?: string;
  returns_at?: string;
  general_id?: import('./worldGenerals').WorldGeneralId | null; general_rank?: number;
  target_code: string | null; target_name: string; started_at: string; due_at: string;
  army: WorldArmy; unit?: WorldUnit; count?: number; from_x: number; from_y: number; to_x: number; to_y: number;
  upgrade_key?: WorldUpgrade; upgrade_level?: number; stance?: WorldStance; attack_multiplier?: number;
  paid_credits?: number; paid_supplies?: number; loot_credits?: number;
}
export interface WorldReport {
  attacking_general_id?: import('./worldGenerals').WorldGeneralId; attacking_general_rank?: number; general_xp?: number;
  perspective?: 'attacker' | 'defender'; terrain?: 'plains' | 'urban' | 'highlands';
  terrain_attack?: number; terrain_defense?: number; captured_at?: string; intel_uncertainty?: number;
  enemy_army_min?: WorldArmy; enemy_army_max?: WorldArmy; enemy_credits_min?: number; enemy_credits_max?: number;
  id: string; job_id: string; kind: 'raid' | 'duel' | 'spy' | 'train' | 'heal' | 'upgrade' | 'objective' | 'transport' | 'expedition'; created_at: string;
  delivered_supplies?: number; returned_supplies?: number;
  field_loot_status?: 'rolled' | 'cooldown' | 'full';
  silver_delivered?: number; items_delivered?: Partial<Record<import('./armyExpedition').ArmyItem, number>>; cargo_units_returned?: number;
  support_unit?: import('./worldConvoys').SupportUnit; count?: number;
  title: string; detail: string; outcome: string; loot: number; army?: WorldArmy; wounded?: WorldArmy;
  enemy_army?: WorldArmy; enemy_credits?: number; fort_level?: number; expires_at?: string;
  target_code?: string; attack_power?: number; defense_power?: number; combat_version?: number;
  killed?: WorldArmy; enemy_killed?: WorldArmy; attack_multiplier?: number; defense_multiplier?: number;
  stance?: WorldStance; paid_credits?: number; paid_supplies?: number; loot_pending?: boolean;
  attack_base?: number; defense_base?: number; attack_counter?: number; defense_counter?: number; allied_defense_power?: number;
  power_gain?: number; defense_posture?: WorldAccount['defense_posture']; returned_at?: string; returned_army?: WorldArmy;
}
export interface WorldJournalEntry { id: string; kind: string; credits_delta: number; supplies_delta: number; created_at: string; }
export interface WorldSnapshot {
  open_campaign_dispatch?: boolean;
  field_resupply?: boolean;
  /** Server can sell war credits and supplies for business cash (world_business_funding.sql). */
  business_funding?: boolean;
  /** Server accepts home troops into the World army (world_home_transfer.sql). */
  home_transfer?: boolean;
  free_field_dispatch?: boolean;
  field_loot?: import('./fieldLoot').FieldLootRule[];
  generals?: import('./worldGenerals').GeneralCommand;
  expedition_sites?: import('./armyExpedition').SilverMine[];
  army_inventory?: import('./armyExpedition').ArmyInventory;
  silver_mines?: import('./armyExpedition').SilverMine[];
  mining_missions?: import('./armyExpedition').MiningMission[];
  mining_receipts?: import('./armyExpedition').MiningReceipt[];
  server_now: string; account: WorldAccount | null; jobs: WorldJob[];
  reports: WorldReport[]; incoming: WorldJob[];
  military_version: number; journal: WorldJournalEntry[];
}
export interface WorldRegion { estates: WorldEstate[]; truncated: boolean; }
export interface WorldPlayerPage { estates: WorldEstate[]; has_more: boolean; }
export interface WorldAtlasCursor { world_id: number; x: number; y: number; }
export interface WorldAtlasPage extends WorldPlayerPage { scope: 'global' | 'world'; next_cursor: WorldAtlasCursor | null; }
export type WorldAction = 'train' | 'heal' | 'raid' | 'duel' | 'spy' | 'defense' | 'settings' | 'appearance' | 'upgrade' | 'doctrine' | 'reserve' | 'recall' | 'cancel_training' | 'mine' | 'use_item' | 'buy_item' | 'general_recruit' | 'general_upgrade' | 'general_equip' | 'transport' | 'train_support' | 'support_orders' | 'recall_expedition' | 'field_resupply' | 'business_funding' | 'home_transfer';
export type WorldUpgrade = 'barracks' | 'hospital' | 'fort' | 'weapons' | 'armor' | 'logistics';
export type WorldStance = 'balanced' | 'assault' | 'cautious';

/** "120, 45" / "120 45" / "x120 y45" → a tile on this world, or null. */
export function parseWorldCoords(text: string): { x: number; y: number } | null {
  const m = /^\s*x?\s*(\d{1,4})\s*[,;\s]\s*y?\s*(\d{1,4})\s*$/i.exec(text);
  if (!m) return null;
  const x = Number(m[1]), y = Number(m[2]);
  return x < WORLD_SIZE && y < WORLD_SIZE ? { x, y } : null;
}

export function worldTravelSeconds(a: { x: number; y: number; logistics_level?: number }, b: { x: number; y: number }) {
  return Math.max(15, Math.ceil(Math.min(900, Math.max(30, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) * 6))) * (100 - 4 * (a.logistics_level ?? 0)) / 100));
}

export function worldBounds(x: number, y: number, width: number, height: number, zoom: number, padding = 320): WorldBounds {
  const halfX = (width / 2 + padding) / (WORLD_TILE * zoom);
  const halfY = (height / 2 + padding) / (WORLD_TILE * zoom);
  return { min_x: Math.max(0, Math.floor(x - halfX)), min_y: Math.max(0, Math.floor(y - halfY)),
    max_x: Math.min(WORLD_SIZE - 1, Math.ceil(x + halfX)), max_y: Math.min(WORLD_SIZE - 1, Math.ceil(y + halfY)) };
}
