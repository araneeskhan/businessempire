/**
 * The ONE bottom bar (UI redesign, Nov 2026): Home · Business · Army · Alliance ·
 * Underworld. Replaces two bars that disagreed — the town's own dock (Inventory ·
 * World · Reports · Places) and the inner screens' strip (Home · Empire · Army ·
 * Crime · Legal · Portfolio · HQ).
 *
 * Pure and store-free. Every navigator route keeps its name (deep links,
 * notifications and `requestFocus` all target routes), so this module only says
 * which of the five tabs a route BELONGS to and which route a tab opens.
 */
import type { GlyphName } from '../components/ui3d/Icon3D';
import type { HQFeature } from './empireHQ';

export type MainTab = 'home' | 'business' | 'army' | 'alliance' | 'underworld';

export interface MainTabDef {
  id: MainTab;
  label: string;
  /** The navigator route the tab opens. */
  route: string;
  glyph: GlyphName;
  /** HQ feature that must be open before the tab can be used. */
  feature?: HQFeature;
  /** Needs a signed-in account (the shared World). */
  signedIn?: boolean;
}

export const MAIN_TABS: readonly MainTabDef[] = [
  { id: 'home', label: 'Home', route: 'Dashboard', glyph: 'home' },
  { id: 'business', label: 'Business', route: 'Empire', glyph: 'empire' },
  { id: 'army', label: 'Army', route: 'Army', glyph: 'army', feature: 'army' },
  { id: 'alliance', label: 'Alliance', route: 'Alliance', glyph: 'crown', signedIn: true },
  { id: 'underworld', label: 'Underworld', route: 'Crime', glyph: 'crime', feature: 'crime' },
];

/**
 * Which tab a route lives under. HQ (the progression spine) and Portfolio
 * (goals, challenges, rewards) answer "what do I do next", so they sit under
 * Home; Legal is the other half of the Underworld.
 */
export const ROUTE_TAB: Record<string, MainTab> = {
  Dashboard: 'home', HQ: 'home', Portfolio: 'home',
  Empire: 'business',
  Army: 'army',
  Alliance: 'alliance',
  Crime: 'underworld', Legal: 'underworld',
};

export function mainTabForRoute(route: string): MainTab {
  return ROUTE_TAB[route] ?? 'home';
}

export function mainTabDef(id: MainTab): MainTabDef {
  return MAIN_TABS.find(tab => tab.id === id)!;
}
