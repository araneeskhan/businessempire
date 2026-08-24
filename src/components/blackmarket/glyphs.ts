/**
 * Contraband category marks, shared by the Floor, the Stash and the Finance
 * screen's remaining underground surfaces.
 *
 * It lived inside FinanceScreen, which meant the auction screens could only
 * reach it by importing the screen that imports THEM. Exhaustive over
 * `ContrabandCategory` on purpose: a new category is a compile error rather
 * than a silent fallback to a generic mark — the rule `SECTOR_GLYPH` and the
 * Market Event banner's `TIER_GLYPH` already follow.
 *
 * Seven categories across a dozen goods, so the glyph groups the market the
 * way a player thinks about it — "the pharma stuff" — while the name carries
 * the identity.
 */
import type { ContrabandCategory } from '../../data/contraband';
import type { GlyphName } from '../ui3d';

export const CONTRABAND_GLYPH: Record<ContrabandCategory, GlyphName> = {
  smokes:      'store',
  alcohol:     'gem',
  fuel:        'truck',
  counterfeit: 'money',
  pharma:      'research',
  weapons:     'dagger',
  narcotics:   'spy',
};
