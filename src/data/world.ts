export const WORLD_SIZE = 96;
export const WORLD_TILE = 72;
export const WORLD_VIEW_LIMIT = 120;
export const WORLD_UNITS = ['infantry', 'armor', 'artillery', 'spy'] as const;
export type WorldUnit = typeof WORLD_UNITS[number];
export type WorldArmy = Record<WorldUnit, number>;
export const WORLD_UNIT_RULES: Record<WorldUnit, { name: string; cost: number; seconds: number; power: number }> = {
  infantry: { name: 'Infantry', cost: 20, seconds: 4, power: 4 },
  armor: { name: 'Armor', cost: 65, seconds: 9, power: 11 },
  artillery: { name: 'Artillery', cost: 50, seconds: 7, power: 8 },
  spy: { name: 'Operatives', cost: 40, seconds: 8, power: 1 },
};
export const emptyWorldArmy = (): WorldArmy => ({ infantry: 0, armor: 0, artillery: 0, spy: 0 });
export const worldArmyCount = (army: WorldArmy) => WORLD_UNITS.reduce((n, key) => n + army[key], 0);
export const worldArmyPower = (army: WorldArmy) => WORLD_UNITS.reduce((n, key) => n + army[key] * WORLD_UNIT_RULES[key].power, 0);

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
  id: string; kind: 'train' | 'heal' | 'raid' | 'duel' | 'spy' | 'upgrade' | 'objective'; status: 'outbound' | 'returning';
  target_code: string | null; target_name: string; started_at: string; due_at: string;
  army: WorldArmy; unit?: WorldUnit; count?: number; from_x: number; from_y: number; to_x: number; to_y: number;
  upgrade_key?: WorldUpgrade; upgrade_level?: number; stance?: WorldStance; attack_multiplier?: number;
  paid_credits?: number; paid_supplies?: number; loot_credits?: number;
}
export interface WorldReport {
  perspective?: 'attacker' | 'defender'; terrain?: 'plains' | 'urban' | 'highlands';
  terrain_attack?: number; terrain_defense?: number; captured_at?: string; intel_uncertainty?: number;
  enemy_army_min?: WorldArmy; enemy_army_max?: WorldArmy; enemy_credits_min?: number; enemy_credits_max?: number;
  id: string; job_id: string; kind: 'raid' | 'duel' | 'spy' | 'train' | 'heal' | 'upgrade' | 'objective'; created_at: string;
  title: string; detail: string; outcome: string; loot: number; army?: WorldArmy; wounded?: WorldArmy;
  enemy_army?: WorldArmy; enemy_credits?: number; fort_level?: number; expires_at?: string;
  target_code?: string; attack_power?: number; defense_power?: number; combat_version?: number;
  killed?: WorldArmy; enemy_killed?: WorldArmy; attack_multiplier?: number; defense_multiplier?: number;
  stance?: WorldStance; paid_credits?: number; paid_supplies?: number; loot_pending?: boolean;
  attack_base?: number; defense_base?: number; attack_counter?: number; defense_counter?: number;
  power_gain?: number; defense_posture?: WorldAccount['defense_posture']; returned_at?: string; returned_army?: WorldArmy;
}
export interface WorldJournalEntry { id: string; kind: string; credits_delta: number; supplies_delta: number; created_at: string; }
export interface WorldSnapshot {
  server_now: string; account: WorldAccount | null; jobs: WorldJob[];
  reports: WorldReport[]; incoming: WorldJob[];
  military_version: number; journal: WorldJournalEntry[];
}
export interface WorldRegion { estates: WorldEstate[]; truncated: boolean; }
export interface WorldPlayerPage { estates: WorldEstate[]; has_more: boolean; }
export interface WorldAtlasCursor { world_id: number; x: number; y: number; }
export interface WorldAtlasPage extends WorldPlayerPage { scope: 'global' | 'world'; next_cursor: WorldAtlasCursor | null; }
export type WorldAction = 'train' | 'heal' | 'raid' | 'duel' | 'spy' | 'defense' | 'settings' | 'appearance' | 'upgrade' | 'doctrine' | 'reserve' | 'recall';
export type WorldUpgrade = 'barracks' | 'hospital' | 'fort' | 'weapons' | 'armor' | 'logistics';
export type WorldStance = 'balanced' | 'assault' | 'cautious';

export function worldTravelSeconds(a: { x: number; y: number; logistics_level?: number }, b: { x: number; y: number }) {
  return Math.max(15, Math.ceil(Math.min(900, Math.max(30, Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) * 6))) * (100 - 4 * (a.logistics_level ?? 0)) / 100));
}

export function worldBounds(x: number, y: number, width: number, height: number, zoom: number, padding = 320): WorldBounds {
  const halfX = (width / 2 + padding) / (WORLD_TILE * zoom);
  const halfY = (height / 2 + padding) / (WORLD_TILE * zoom);
  return { min_x: Math.max(0, Math.floor(x - halfX)), min_y: Math.max(0, Math.floor(y - halfY)),
    max_x: Math.min(WORLD_SIZE - 1, Math.ceil(x + halfX)), max_y: Math.min(WORLD_SIZE - 1, Math.ceil(y + halfY)) };
}
