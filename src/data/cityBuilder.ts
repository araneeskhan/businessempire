/**
 * The city builder (Dragons-of-Atlantis style home): Empire HQ in the middle,
 * a ring of plots around it. Tap an empty plot to build, tap a building to
 * upgrade it. Pure and store-free.
 *
 * A building is a FRONT for a system that already exists, never a second
 * progression for the same thing:
 *   hq        → `hqLevel` (the spine). Upgrading now takes real time.
 *   wall      → `wallLevel` (data/cityWall.ts). Upgrading takes real time.
 *   barracks · hospital · lab · fort → the World army's server levels; their
 *             upgrades are the server's own timed jobs, paid in war credits.
 *   market    → opens the markets; it has no levels.
 *
 * Local construction (HQ, wall, placing a building) runs on BUILDERS: one at
 * the start, a second from `SECOND_BUILDER_HQ`. Cash is paid when the work
 * starts and the level lands when the timer ends — nothing is taken back.
 */
import { HQ_MAX_LEVEL } from './empireHQ';
import type { WorldUpgrade } from './world';
import type { GlyphName } from '../components/ui3d/Icon3D';

export type CityBuildingId = 'barracks' | 'hospital' | 'lab' | 'fort' | 'wall' | 'market';
export type CityStructure = CityBuildingId | 'hq';
export type CityBuildKind = 'place' | 'hq' | 'wall';

export interface CityBuild {
  id: string;
  kind: CityBuildKind;
  building: CityStructure;
  /** Plot the building goes on (place jobs, and a wall's first level). */
  plot?: string;
  /** Level reached when the job ends (hq / wall). */
  toLevel?: number;
  startedAt: number;
  endsAt: number;
  cost: number;
}

export interface CityBuildingDef {
  id: CityBuildingId;
  name: string;
  blurb: string;
  glyph: GlyphName;
  /** Empire HQ level that lets you place it. */
  minHQ: number;
  /** Where its level lives. */
  source: 'world' | 'wall' | 'none';
  /** World upgrade keys the building fronts (its sheet upgrades these). */
  worldKeys?: readonly WorldUpgrade[];
  /** Cash to place it (world buildings already exist on the server: free). */
  placeCost: number;
  placeSeconds: number;
}

export const CITY_BUILDINGS: readonly CityBuildingDef[] = [
  { id: 'barracks', name: 'Barracks', blurb: 'Trains your troops. Higher levels unlock new units and bigger batches.', glyph: 'helmet',
    minHQ: 1, source: 'world', worldKeys: ['barracks'], placeCost: 0, placeSeconds: 30 },
  { id: 'market', name: 'Market', blurb: 'Trade shares, goods and contracts.', glyph: 'store',
    minHQ: 1, source: 'none', placeCost: 2_500, placeSeconds: 20 },
  { id: 'hospital', name: 'Hospital', blurb: 'Heals wounded troops after battle.', glyph: 'medal',
    minHQ: 2, source: 'world', worldKeys: ['hospital'], placeCost: 0, placeSeconds: 45 },
  { id: 'lab', name: 'Research Lab', blurb: 'Weapons, armor and logistics research for your army.', glyph: 'research',
    minHQ: 3, source: 'world', worldKeys: ['weapons', 'armor', 'logistics'], placeCost: 0, placeSeconds: 60 },
  { id: 'fort', name: 'Fortress', blurb: 'Fortifications that strengthen your estate when it is attacked.', glyph: 'shield',
    minHQ: 3, source: 'world', worldKeys: ['fort'], placeCost: 0, placeSeconds: 45 },
  { id: 'wall', name: 'City wall', blurb: 'Raises defense at home and guards your cash from raids.', glyph: 'wall',
    minHQ: 3, source: 'wall', placeCost: 0, placeSeconds: 0 },
];
export const CITY_BUILDING = Object.fromEntries(CITY_BUILDINGS.map(b => [b.id, b])) as Record<CityBuildingId, CityBuildingDef>;

/** Plot ids in ring order (top, then clockwise). */
export const CITY_PLOTS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'] as const;
export type CityPlotId = typeof CITY_PLOTS[number];

/** Two plots at HQ 1, one more per HQ level, all six from HQ 5. */
export function plotsUnlocked(hqLevel: number): number {
  const hq = Number.isFinite(hqLevel) ? Math.floor(hqLevel) : 1;
  return Math.max(2, Math.min(CITY_PLOTS.length, hq + 1));
}
/** HQ level that opens plot `index` (0-based). */
export const plotUnlockHQ = (index: number) => Math.max(1, index);

export const SECOND_BUILDER_HQ = 6;
export const builderCount = (hqLevel: number) => (hqLevel >= SECOND_BUILDER_HQ ? 2 : 1);

/** Seconds to raise Empire HQ to `to`: 45 s for level 2, ×1.7 each level (≈2.5 h for level 12). */
export function hqBuildSeconds(to: number): number {
  const level = Math.max(2, Math.min(HQ_MAX_LEVEL, Math.floor(to)));
  return Math.round(45 * Math.pow(1.7, level - 2));
}
/** Seconds to raise the wall to `to`: 60 s for level 1, ×1.55 each level (≈51 min for level 10). */
export function wallBuildSeconds(to: number): number {
  return Math.round(60 * Math.pow(1.55, Math.max(0, Math.floor(to) - 1)));
}

export const activeBuilds = (builds: readonly CityBuild[] | undefined, now: number) =>
  (builds ?? []).filter(b => b.endsAt > now);
export const pendingBuilds = (builds: readonly CityBuild[] | undefined) => builds ?? [];

/**
 * Jobs holding a builder. With `now`, a job whose timer has ended no longer
 * holds one (it lands on the next tick); without it every queued job counts.
 */
export const busyBuilds = (builds: readonly CityBuild[] | undefined, now?: number) =>
  now === undefined ? pendingBuilds(builds) : activeBuilds(builds, now);

/** Why a new local job cannot start (all builders busy), or null. */
export function builderIssue(builds: readonly CityBuild[] | undefined, hqLevel: number, now?: number): string | null {
  return busyBuilds(builds, now).length >= builderCount(hqLevel)
    ? (builderCount(hqLevel) > 1 ? 'Both builders are busy' : 'Your builder is busy') : null;
}

export const buildFor = (builds: readonly CityBuild[] | undefined, building: CityStructure) =>
  pendingBuilds(builds).find(b => b.building === building);

/** Which building stands on each plot, including ones still under construction. */
export function plotOccupant(plots: Readonly<Record<string, CityBuildingId>>, builds: readonly CityBuild[] | undefined, plot: string):
  { building: CityBuildingId; building_now: boolean } | null {
  const placed = plots[plot];
  if (placed) return { building: placed, building_now: false };
  const job = pendingBuilds(builds).find(b => b.plot === plot && b.building !== 'hq');
  return job ? { building: job.building as CityBuildingId, building_now: true } : null;
}

export const isPlaced = (plots: Readonly<Record<string, CityBuildingId>>, builds: readonly CityBuild[] | undefined, id: CityBuildingId) =>
  Object.values(plots).includes(id) || pendingBuilds(builds).some(b => b.building === id && !!b.plot);

export interface PlaceVerdict { ok: boolean; reason?: string }
/**
 * Can `id` go on `plot` now? `worldReady` = the player has a World estate
 * (world buildings front server levels, so they need one).
 */
export function canPlace(input: {
  plot: string; id: CityBuildingId; hqLevel: number; cash: number; worldReady: boolean;
  plots: Readonly<Record<string, CityBuildingId>>; builds: readonly CityBuild[] | undefined; wallCost?: number;
  /** Current wall level: a wall that already has levels is placed for free, with no builder. */
  wallLevel?: number; now?: number;
}): PlaceVerdict {
  const { plot, id, hqLevel, cash, worldReady, plots, builds, now } = input;
  const standingWall = id === 'wall' && (input.wallLevel ?? 0) > 0;
  const index = CITY_PLOTS.indexOf(plot as CityPlotId);
  const def = CITY_BUILDING[id];
  if (index < 0 || !def) return { ok: false, reason: 'Unknown plot' };
  if (index >= plotsUnlocked(hqLevel)) return { ok: false, reason: `Opens at HQ ${plotUnlockHQ(index)}` };
  if (plotOccupant(plots, builds, plot)) return { ok: false, reason: 'This plot is taken' };
  if (isPlaced(plots, builds, id)) return { ok: false, reason: 'Already built' };
  if (standingWall) return { ok: true };
  if (hqLevel < def.minHQ) return { ok: false, reason: `Needs HQ ${def.minHQ}` };
  if (def.source === 'world' && !worldReady) return { ok: false, reason: 'Enter the World first' };
  const issue = builderIssue(builds, hqLevel, now);
  if (issue) return { ok: false, reason: issue };
  const cost = def.source === 'wall' ? input.wallCost ?? 0 : def.placeCost;
  if (cash < cost) return { ok: false, reason: 'Not enough cash' };
  return { ok: true };
}

/**
 * A save from before the city builder opens with the buildings it already
 * has standing — never an empty field. Fills unlocked plots in this order.
 */
export function seedCityPlots(hqLevel: number, wallLevel: number, progressed: boolean): Record<string, CityBuildingId> {
  if (!progressed) return {};
  // A wall that already has levels comes right after the barracks, so it is
  // never the one left off the map when there are fewer plots than buildings.
  const order: CityBuildingId[] = ['barracks', ...(wallLevel > 0 ? ['wall' as const] : []), 'market', 'hospital', 'lab', 'fort'];
  const open = plotsUnlocked(hqLevel);
  const out: Record<string, CityBuildingId> = {};
  order.filter(id => hqLevel >= CITY_BUILDING[id].minHQ || (id === 'wall' && wallLevel > 0))
    .slice(0, open).forEach((id, i) => { out[CITY_PLOTS[i]] = id; });
  return out;
}

/**
 * A wall with levels must stand somewhere: put it on the first free unlocked
 * plot. Placement only — the level is untouched. Returns the same object when
 * nothing changes.
 */
export function ensureWallPlaced(plots: Record<string, CityBuildingId>, wallLevel: number, hqLevel: number): Record<string, CityBuildingId> {
  if (!(wallLevel > 0) || Object.values(plots).includes('wall')) return plots;
  const free = CITY_PLOTS.slice(0, plotsUnlocked(hqLevel)).find(p => !plots[p]);
  return free ? { ...plots, [free]: 'wall' } : plots;
}

export function sanitizeCityPlots(value: unknown): Record<string, CityBuildingId> {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, CityBuildingId> = {}, seen = new Set<string>();
  for (const [plot, id] of Object.entries(value as Record<string, unknown>)) {
    if (!CITY_PLOTS.includes(plot as CityPlotId) || typeof id !== 'string' || !(id in CITY_BUILDING) || seen.has(id)) continue;
    seen.add(id); out[plot] = id as CityBuildingId;
  }
  return out;
}

export function sanitizeCityBuilds(value: unknown): CityBuild[] {
  if (!Array.isArray(value)) return [];
  return value.filter((b): b is CityBuild => !!b && typeof b === 'object'
    && typeof (b as CityBuild).id === 'string' && ['place', 'hq', 'wall'].includes((b as CityBuild).kind)
    && Number.isFinite((b as CityBuild).endsAt) && Number.isFinite((b as CityBuild).startedAt)).slice(0, 4);
}

let seq = 0;
export const cityBuildId = (now: number) => `cb_${now.toString(36)}_${(seq++).toString(36)}`;
