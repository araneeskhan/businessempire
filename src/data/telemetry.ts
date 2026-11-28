/**
 * The allow-lists for aggregate gameplay telemetry — the ONE client copy.
 *
 * `supabase/gameplay_analytics.sql` keeps its own copy (the server must never
 * trust a client list), and `telemetry.test.ts` reads that SQL file and asserts
 * the two agree, so adding an event here without the server drops it silently
 * no longer — the test fails first.
 *
 * Only event names and coarse buckets are counted per day. No IDs, names,
 * amounts or balances, ever (see the Privacy Policy's analytics clause).
 *
 * The funnel events answer the redesign's open question — do players know what
 * to do? — as counts: how many reach each tutorial step, where they skip, which
 * HQ levels they reach, where the Boss's Order sends them, and which locked
 * screens they run into.
 */
import { HQ_MAX_LEVEL, type HQDestination, type HQFeature } from './empireHQ';
import { TUTORIAL_COMPLETE } from './playerJourney';

export const GAMEPLAY_EVENTS = [
  'app_open', 'onboarding_complete', 'first_property_bought', 'first_prestige', 'level_up',
  'crime_tab_unlocked', 'purchase_attempt_failed', 'session_end', 'lease_signed', 'delivery_dispatched', 'story_resolved',
  // Phase 0 funnel
  'tutorial_step', 'tutorial_skipped', 'hq_level_up', 'boss_order_go', 'hq_locked_view',
] as const;
export type GameplayEvent = typeof GAMEPLAY_EVENTS[number];

const range = (from: number, to: number, prefix: string) =>
  Array.from({ length: to - from + 1 }, (_, i) => `${prefix}${from + i}`);

export const GAMEPLAY_BUCKETS: readonly string[] = [
  'families', 'startups', 'retail', 'corporate', 'road', 'rail', 'sea', 'air', 'supplier', 'tenant', 'smuggling', 'litigation',
  // Funnel: tutorial steps, HQ levels, Boss's-Order destinations, locked features.
  ...range(0, TUTORIAL_COMPLETE, 'step_'),
  ...range(2, HQ_MAX_LEVEL, 'hq_'),
  'dashboard', 'empire', 'portfolio', 'hq', 'crime', 'army', 'legal',
  'ventures', 'black_market', 'auctions',
];

export const tutorialBucket = (step: number) => `step_${Math.max(0, Math.min(TUTORIAL_COMPLETE, Math.floor(step)))}`;
export const hqBucket = (level: number) => `hq_${Math.max(2, Math.min(HQ_MAX_LEVEL, Math.floor(level)))}`;
export const destinationBucket = (d: HQDestination) => d.tab.toLowerCase();
const FEATURE_BUCKET: Record<HQFeature, string> = {
  army: 'army', crime: 'crime', legal: 'legal', ventures: 'ventures', blackMarket: 'black_market', auctions: 'auctions',
};
export const featureBucket = (f: HQFeature) => FEATURE_BUCKET[f];
