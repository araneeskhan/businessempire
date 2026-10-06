// ─────────────────────────────────────────────────────────────────────────────
// TARGETS — who you can actually attack.
//
// Two kinds, both resolved locally by resolveBattle():
//
//   NPC warlords — hand-authored, tiered, always available. The tutorial ladder.
//   Ghost players — real people off the global leaderboard, whose army is DERIVED
//                   deterministically from their public row. Their save is never
//                   read or written; the loot is simulated. The War Room says so.
//
// Kept free of store/hook imports (GhostSource is structural, not the real
// LeaderboardRow type) so this stays a pure data module like every other catalog.
// ─────────────────────────────────────────────────────────────────────────────
import type { ArmyComposition, SideMods } from './combat';
import type { IconName } from '../theme/icons';
import { compositionPower } from './combat';

export interface WarlordDef {
  id: string;
  name: string;
  icon: IconName;
  title: string;
  backstory: string;
  color: string;
  /** Recommended player army power before trying this — drives the UI's tier chip. */
  tier: 1 | 2 | 3 | 4 | 5;
  army: ArmyComposition;
  /** Their spy garrison, for espionage only. */
  spies: number;
  /** Loot pool = max(lootFloor, player.totalEarned × lootPoolPct). */
  lootPoolPct: number;
  lootFloor: number;
  /** One-way march time; the round trip is double this. */
  marchSec: number;
  /** Cooldown after you hit them, so a single soft target can't be farmed. */
  cooldownSec: number;
  enemyMods?: SideMods;
  campaign?: { chapter: number; barracks: number; prerequisite?: string; objective: string; intelRequired?: boolean };
}

export const ARMY_CAMPAIGNS: WarlordDef[] = [
  { id: 'campaign_checkpoint', name: 'Checkpoint Zero', icon: 'crosshair', title: 'Chapter 1',
    backstory: 'A dockside checkpoint is choking your supply routes.', color: '#2DD4BF', tier: 1,
    army: { infantry: 45, ranged: 12, raider: 0, guard: 8, heavy: 0, air: 0 }, spies: 0,
    lootFloor: 25_000, lootPoolPct: 0.002, marchSec: 45, cooldownSec: 600,
    campaign: { chapter: 1, barracks: 1, objective: 'Break the blockade. Keep a force at home.' } },
  { id: 'campaign_overpass', name: 'Overpass Ambush', icon: 'car', title: 'Chapter 2',
    backstory: 'An armored escort is waiting under the eastern overpass.', color: '#F87171', tier: 2,
    army: { infantry: 120, ranged: 35, raider: 95, guard: 20, heavy: 30, air: 0 }, spies: 8,
    lootFloor: 300_000, lootPoolPct: 0.005, marchSec: 60, cooldownSec: 900,
    campaign: { chapter: 2, barracks: 3, prerequisite: 'campaign_checkpoint', objective: 'Counter the armor without exposing your sharpshooters.' } },
  { id: 'campaign_skyline', name: 'Skyline Intercept', icon: 'crosshair', title: 'Chapter 3',
    backstory: 'Drone patrols cover a hidden rooftop command post.', color: '#60A5FA', tier: 3,
    army: { infantry: 150, ranged: 150, raider: 40, guard: 90, heavy: 25, air: 90 }, spies: 20,
    lootFloor: 1_500_000, lootPoolPct: 0.01, marchSec: 90, cooldownSec: 1200,
    campaign: { chapter: 3, barracks: 5, prerequisite: 'campaign_overpass', intelRequired: true,
      objective: 'Secure fresh intelligence, then neutralize the drone wing.' } },
  { id: 'campaign_citadel', name: 'Citadel Breakthrough', icon: 'landmark', title: 'Chapter 4',
    backstory: 'A fortified command center controls the district. Every unit has a role here.', color: '#FBBF24', tier: 4,
    army: { infantry: 380, ranged: 220, raider: 100, guard: 420, heavy: 140, air: 70 }, spies: 45,
    lootFloor: 8_000_000, lootPoolPct: 0.02, marchSec: 120, cooldownSec: 1800,
    enemyMods: { attackMult: 1.05, defenseMult: 1.2, healthMult: 1.1, speedMult: 1, rangeMult: 1 },
    campaign: { chapter: 4, barracks: 6, prerequisite: 'campaign_skyline', intelRequired: true,
      objective: 'Breach the fortified line with a combined-arms force.' } },
];

export function campaignLock(def: WarlordDef, barracks: number, wins: Record<string, number>): string | null {
  const mission = def.campaign;
  if (!mission) return null;
  if (mission.prerequisite && !(wins[mission.prerequisite] > 0)) return 'Clear the previous chapter';
  if (barracks < mission.barracks) return `Barracks level ${mission.barracks} required`;
  return null;
}

export const WARLORD_CATALOG: WarlordDef[] = [
  {
    id: 'scrapyard_kings',
    name: 'The Scrapyard Kings',
    icon: 'wrench',
    title: 'Street Crew',
    backstory: 'Forty guys with pipes and a grudge. They run the docks after midnight.',
    color: '#94A3B8', tier: 1,
    army: { infantry: 60, ranged: 0, raider: 10, guard: 0, heavy: 0, air: 0 },
    spies: 0,
    lootPoolPct: 0.002, lootFloor: 12_500,
    marchSec: 30, cooldownSec: 10 * 60,
  },
  {
    id: 'red_harbor',
    name: 'Red Harbor Syndicate',
    icon: 'anchor',
    title: 'Dockside Cartel',
    backstory: 'They own every container that moves through the east port. Nothing sails without their cut.',
    color: '#F87171', tier: 1,
    army: { infantry: 140, ranged: 25, raider: 30, guard: 10, heavy: 0, air: 0 },
    spies: 2,
    lootPoolPct: 0.004, lootFloor: 60_000,
    marchSec: 30, cooldownSec: 15 * 60,
  },
  {
    id: 'ashfall_militia',
    name: 'Ashfall Militia',
    icon: 'heat',
    title: 'Border Warlord',
    backstory: 'Ex-army, unpaid for three years, now billing themselves out to whoever holds the valley.',
    color: '#FB923C', tier: 2,
    army: { infantry: 400, ranged: 120, raider: 90, guard: 60, heavy: 0, air: 0 },
    spies: 6,
    lootPoolPct: 0.0075, lootFloor: 450_000,
    marchSec: 30, cooldownSec: 25 * 60,
  },
  {
    id: 'glass_veil',
    name: 'The Glass Veil',
    icon: 'eyeOff',
    title: 'Intelligence Broker',
    backstory: 'Sells your movements to your rivals. Fields few soldiers and an alarming number of operatives.',
    color: '#C084FC', tier: 2,
    army: { infantry: 200, ranged: 260, raider: 40, guard: 120, heavy: 0, air: 0 },
    spies: 40,
    lootPoolPct: 0.009, lootFloor: 700_000,
    marchSec: 30, cooldownSec: 30 * 60,
  },
  {
    id: 'iron_covenant',
    name: 'Iron Covenant',
    icon: 'resilience',
    title: 'Fortress Order',
    backstory: 'They have never attacked anyone. They have also never lost a position they chose to hold.',
    color: '#60A5FA', tier: 3,
    army: { infantry: 300, ranged: 200, raider: 50, guard: 700, heavy: 0, air: 0 },
    spies: 15,
    lootPoolPct: 0.015, lootFloor: 4_000_000,
    marchSec: 150, cooldownSec: 40 * 60,
  },
  {
    id: 'dune_riders',
    name: 'Dune Riders',
    icon: 'car',
    title: 'Raider Host',
    backstory: 'Two thousand bikes and no fixed address. By the time you find them, they have your payroll.',
    color: '#FBBF24', tier: 3,
    army: { infantry: 250, ranged: 100, raider: 1_100, guard: 80, heavy: 0, air: 0 },
    spies: 20,
    lootPoolPct: 0.0175, lootFloor: 7_000_000,
    marchSec: 150, cooldownSec: 40 * 60,
  },
  {
    id: 'longshot_company',
    name: 'Longshot Company',
    icon: 'crosshair',
    title: 'Mercenary Marksmen',
    backstory: 'Contract snipers. They will tell you the range they engaged from; you will not believe them.',
    color: '#2DD4BF', tier: 4,
    army: { infantry: 400, ranged: 2_200, raider: 200, guard: 400, heavy: 0, air: 0 },
    spies: 60,
    lootPoolPct: 0.0275, lootFloor: 45_000_000,
    marchSec: 150, cooldownSec: 60 * 60,
  },
  {
    id: 'blackspire',
    name: 'Blackspire Directorate',
    icon: 'landmark',
    title: 'Shadow State',
    backstory: 'A government that does not appear on any map, with a standing army that does not appear in any budget.',
    color: '#A78BFA', tier: 5,
    army: { infantry: 3_000, ranged: 2_400, raider: 1_800, guard: 3_400, heavy: 0, air: 0 },
    spies: 250,
    lootPoolPct: 0.045, lootFloor: 600_000_000,
    marchSec: 150, cooldownSec: 90 * 60,
  },
  ...ARMY_CAMPAIGNS,
].sort((a, b) => a.lootFloor - b.lootFloor) as WarlordDef[];

export const WARLORD_BY_ID: Record<string, WarlordDef> = WARLORD_CATALOG.reduce(
  (acc, w) => { acc[w.id] = w; return acc; },
  {} as Record<string, WarlordDef>,
);

export function warlordLootPool(def: WarlordDef, playerTotalEarned: number): number {
  return Math.max(def.lootFloor, Math.floor(playerTotalEarned * def.lootPoolPct));
}

// ── Ghost players ───────────────────────────────────────────────────────────

/** The public leaderboard fields a ghost is built from. Structural on purpose. */
export interface GhostSource {
  username: string;
  net_worth: number;
  prestige_count: number;
}

export interface GhostTarget {
  id: string;
  username: string;
  army: ArmyComposition;
  spies: number;
  power: number;
  lootPool: number;
  marchSec: number;
  cooldownSec: number;
}

/** FNV-1a. Small, dependency-free, and stable across runs — which is the point. */
function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Build a ghost opponent from a public leaderboard row.
 *
 * DETERMINISTIC by design — same row always produces the same army. If this
 * rolled randomly, a player could re-fetch the leaderboard until a whale looked
 * beatable, which would make the whole target list meaningless.
 *
 * Scale comes from net_worth (log-scaled, so a trillionaire isn't a million
 * times stronger than a millionaire) and prestige_count; the hash only decides
 * the SHAPE of their army, so different rivals feel different to counter.
 */
export function deriveGhostArmy(row: GhostSource): GhostTarget {
  const h = hashString(row.username);
  const nw = Math.max(0, row.net_worth ?? 0);

  // log10 of net worth, floored so a brand-new account still fields something.
  const scale = Math.max(1, Math.log10(nw + 10) - 2);
  const prestigeBoost = 1 + Math.max(0, row.prestige_count ?? 0) * 0.15;
  const size = Math.floor(40 * Math.pow(scale, 2.1) * prestigeBoost);

  // Four archetypes, chosen by hash — the composition is what makes each rival
  // a different puzzle rather than a bigger version of the same one.
  const archetype = h % 4;
  const w = archetype === 0 ? [0.55, 0.15, 0.20, 0.10]    // brawler
    :       archetype === 1 ? [0.20, 0.45, 0.10, 0.25]    // gunline
    :       archetype === 2 ? [0.20, 0.10, 0.55, 0.15]    // raiders
    :                         [0.20, 0.20, 0.10, 0.50];   // turtle

  const army: ArmyComposition = {
    infantry: Math.floor(size * w[0]),
    ranged:   Math.floor(size * w[1]),
    raider:   Math.floor(size * w[2]),
    guard: Math.floor(size * w[3]),
    heavy: 0,
    air: 0,
  };

  return {
    id: `ghost:${row.username}`,
    username: row.username,
    army,
    spies: Math.floor(size * 0.03) + ((h >>> 8) % 5),
    power: compositionPower(army),
    // Simulated: a slice of their PUBLIC net worth, never their real balance.
    lootPool: Math.max(25_000, Math.floor(nw * 0.006)),
    marchSec: 150,   // far — 5 min round trip, same band as a tier 3+ warlord
    cooldownSec: 45 * 60,
  };
}
