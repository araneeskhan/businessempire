/**
 * Cross-screen glyph maps for game catalogues.
 *
 * The kit's rule is that anything read in a ROW gets a bespoke `Icon3D` mark,
 * and that the mark is keyed off an ENUM so a new catalogue entry inherits the
 * right glyph for free while a new enum member is a compile error rather than a
 * silent fallback. When more than one screen draws the same catalogue, the map
 * belongs here rather than being copied — the same reason
 * `components/blackmarket/glyphs.ts` exists for contraband.
 *
 * Maps used by exactly one screen stay in that screen (`SECTOR_GLYPH`,
 * `METRIC_GLYPH`, `CYCLE_GLYPH`, …). Move one here the moment it gains a second
 * consumer; do not pre-emptively hoist.
 */
import type { PropertyTier } from '../data/properties';
import type { GlyphName } from './ui3d';

/**
 * The mark for a property tier.
 *
 * Read by the Market Event banner, the property list and the property detail
 * sheet — three surfaces that must agree, because a player who learns that a
 * mall is a storefront on one screen will look for the same shape on the next.
 * `'all'` is the Market Event banner's empire-wide scope, which is not a tier.
 *
 * No two share a silhouette: the property list is one long scrolling column,
 * which is the compare-them-in-a-row case in its purest form.
 */
export const TIER_GLYPH: Record<PropertyTier | 'all', GlyphName> = {
  apartment:      'home',
  office:         'hq',
  mall:           'store',
  skyscraper:     'property',
  hotel:          'pin',
  casino:         'coins',
  airport:        'plane',
  space_station:  'rocket',
  megayacht:      'gem',
  private_island: 'globe',
  oil_empire:     'factory',
  tech_megacorp:  'terminal',
  all:            'empire',
};
