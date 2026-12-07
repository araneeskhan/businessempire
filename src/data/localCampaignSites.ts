/**
 * Phase C, step 2 — the home army's targets become PLACES on the World map.
 *
 * Campaign chapters and street warlords are local simulations fought by the home
 * army (data/warlords.ts). Until now they were a list in the Army tab. Here each
 * one gets a fixed tile around the player's own estate, so the World map shows
 * every enemy the player can march on — one map, two kinds of marker.
 *
 * Pure and store-free. Two rules (localCampaignSites.test.ts):
 *  · DISTANCE IS THE MARCH. A site sits as far from home as its own `marchSec`
 *    says, at the World map's 6 s per tile, so the map never shows a short hop
 *    for a long march or the other way round. Nothing about the march changes.
 *  · DETERMINISTIC AND CLEAR. The bearing comes from a hash of the target id,
 *    never Math.random(), so a site never jumps between visits; a site never
 *    lands on another estate's tile or on another site.
 */
import { ARMY_CAMPAIGNS, WARLORD_CATALOG, type WarlordDef } from './warlords';
import { WORLD_SIZE } from './world';
import { WILD_TILES } from './wilderness';

export type LocalSiteKind = 'campaign' | 'warlord' | 'wild';

export interface LocalCampaignSite {
  id: string;
  kind: LocalSiteKind;
  name: string;
  x: number;
  y: number;
  /** One-way march time of the target (unchanged from data/warlords.ts). */
  marchSec: number;
}

/** The World map's march pace: worldTravelSeconds() spends 6 s per tile. */
export const SECONDS_PER_TILE = 6;
export const MIN_SITE_TILES = 3;

function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export function siteDistanceTiles(marchSec: number): number {
  return Math.max(MIN_SITE_TILES, Math.round(Math.max(0, marchSec) / SECONDS_PER_TILE));
}

const inside = (n: number) => n >= 0 && n <= WORLD_SIZE - 1;

export function localCampaignSites(
  home: { x: number; y: number },
  occupied: readonly { x: number; y: number }[] = [],
  defs: readonly { def: Pick<WarlordDef, 'id' | 'name' | 'marchSec'>; kind: LocalSiteKind }[] = [
    ...ARMY_CAMPAIGNS.map(def => ({ def, kind: 'campaign' as const })),
    ...WARLORD_CATALOG.filter(def => !def.campaign).map(def => ({ def, kind: 'warlord' as const })),
  ],
): LocalCampaignSite[] {
  const taken = new Set(occupied.map(p => `${Math.round(p.x)},${Math.round(p.y)}`));
  taken.add(`${Math.round(home.x)},${Math.round(home.y)}`);
  const out: LocalCampaignSite[] = [];
  for (const { def, kind } of defs) {
    const want = siteDistanceTiles(def.marchSec);
    const start = (hash(def.id) % 360) * Math.PI / 180;
    let placed: { x: number; y: number } | null = null;
    // Walk round the ring first (same distance), then step the ring outward —
    // distance only ever grows, so a site is never closer than its march says.
    for (let ring = 0; ring < 8 && !placed; ring++) {
      const r = want + ring;
      for (let step = 0; step < 36 && !placed; step++) {
        const a = start + step * (Math.PI / 18);
        const x = Math.round(home.x + Math.cos(a) * r), y = Math.round(home.y + Math.sin(a) * r);
        if (!inside(x) || !inside(y) || taken.has(`${x},${y}`)) continue;
        placed = { x, y };
      }
    }
    if (!placed) continue;
    taken.add(`${placed.x},${placed.y}`);
    out.push({ id: def.id, kind, name: def.name, x: placed.x, y: placed.y, marchSec: def.marchSec });
  }
  return out;
}

/** Campaign camps and warlords plus the fifteen wilderness tiles — what the World map shows. */
export const LOCAL_SITE_DEFS_WITH_WILDS: readonly { def: Pick<WarlordDef, 'id' | 'name' | 'marchSec'>; kind: LocalSiteKind }[] = [
  ...ARMY_CAMPAIGNS.map(def => ({ def, kind: 'campaign' as const })),
  ...WARLORD_CATALOG.filter(def => !def.campaign).map(def => ({ def, kind: 'warlord' as const })),
  ...WILD_TILES.map(tile => ({ def: { id: tile.id, name: `${tile.name} · Lv ${tile.level}`, marchSec: tile.marchSec }, kind: 'wild' as const })),
];
