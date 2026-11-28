/**
 * The server drops any event or bucket it does not list (a bucket falls back to
 * 'general'), so a client list that drifts from the SQL loses data silently.
 * These tests read the SQL file itself and hold the two lists equal.
 */
import fs from 'fs';
import path from 'path';
import { GAMEPLAY_BUCKETS, GAMEPLAY_EVENTS, destinationBucket, featureBucket, hqBucket, tutorialBucket } from './telemetry';
import { HQ_FEATURES, HQ_LEVELS, METRIC_DESTINATION } from './empireHQ';
import { TUTORIAL_COMPLETE } from './playerJourney';

const sql = fs.readFileSync(path.join(__dirname, '../../supabase/gameplay_analytics.sql'), 'utf8');
const sqlList = (column: string) => {
  const m = new RegExp(`${column} not in \\(([^)]*)\\)`).exec(sql);
  if (!m) throw new Error(`no allow-list for ${column} in gameplay_analytics.sql`);
  return [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]).sort();
};

describe('telemetry allow-lists match the server', () => {
  it('events', () => expect([...GAMEPLAY_EVENTS].sort()).toEqual(sqlList('event_name')));
  it('buckets', () => expect([...GAMEPLAY_BUCKETS].sort()).toEqual(sqlList('dimension')));
  it('have no duplicates', () => {
    expect(new Set(GAMEPLAY_EVENTS).size).toBe(GAMEPLAY_EVENTS.length);
    expect(new Set(GAMEPLAY_BUCKETS).size).toBe(GAMEPLAY_BUCKETS.length);
  });
});

describe('every funnel bucket the game can produce is on the list', () => {
  const allowed = new Set(GAMEPLAY_BUCKETS);
  it('tutorial steps 0..complete', () => {
    for (let step = 0; step <= TUTORIAL_COMPLETE; step++) expect(allowed.has(tutorialBucket(step))).toBe(true);
  });
  it('every HQ level above the first', () => {
    for (const l of HQ_LEVELS.slice(1)) expect(allowed.has(hqBucket(l.level))).toBe(true);
  });
  it("every Boss's Order destination and the Vale fallback tabs", () => {
    for (const d of Object.values(METRIC_DESTINATION)) expect(allowed.has(destinationBucket(d))).toBe(true);
    for (const tab of ['Dashboard', 'Crime', 'HQ'] as const) expect(allowed.has(destinationBucket({ tab }))).toBe(true);
  });
  it('every HQ-gated feature', () => {
    for (const f of HQ_FEATURES) expect(allowed.has(featureBucket(f))).toBe(true);
  });
});
