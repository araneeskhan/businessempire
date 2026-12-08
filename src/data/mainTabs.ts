/**
 * The ONE bottom bar: City · Business · Army · Quests · Alliance (round 50). Replaces two bars that disagreed — the town's own dock (Inventory ·
 * World · Reports · Places) and the inner screens' strip (Home · Empire · Army ·
 * Crime · Legal · Portfolio · HQ).
 *
 * Pure and store-free. Every navigator route keeps its name (deep links,
 * notifications and `requestFocus` all target routes), so this module only says
 * which of the five tabs a route BELONGS to and which route a tab opens.
 */
import type { GlyphName } from '../components/ui3d/Icon3D';
import type { HQFeature } from './empireHQ';

export type MainTab = 'home' | 'business' | 'army' | 'quests' | 'alliance';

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

/**
 * Round 50 (one city): City · Business · Army · Quests · Alliance.
 * Home IS the city — there is no separate district town. Crime and Legal are
 * buildings in that city (the Underworld landmark), so they belong to Home;
 * Quests (goals, daily challenges, rewards) moved up from Home because "what do
 * I do next" is the question a simple game answers in one tap.
 */
export const MAIN_TABS: readonly MainTabDef[] = [
  { id: 'home', label: 'City', route: 'Dashboard', glyph: 'home' },
  { id: 'business', label: 'Business', route: 'Empire', glyph: 'empire' },
  { id: 'army', label: 'Army', route: 'Army', glyph: 'army', feature: 'army' },
  { id: 'quests', label: 'Quests', route: 'Portfolio', glyph: 'target' },
  { id: 'alliance', label: 'Alliance', route: 'Alliance', glyph: 'crown', signedIn: true },
];

/** Which tab a route lives under. HQ, Crime and Legal are city buildings. */
export const ROUTE_TAB: Record<string, MainTab> = {
  Dashboard: 'home', HQ: 'home', Crime: 'home', Legal: 'home',
  Portfolio: 'quests',
  Empire: 'business',
  Army: 'army',
  Alliance: 'alliance',
};

export function mainTabForRoute(route: string): MainTab {
  return ROUTE_TAB[route] ?? 'home';
}

export function mainTabDef(id: MainTab): MainTabDef {
  return MAIN_TABS.find(tab => tab.id === id)!;
}
