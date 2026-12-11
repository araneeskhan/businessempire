/**
 * The ONLY file that knows where each Empire HQ metric lives in GameState.
 * `data/empireHQ.ts` stays pure; if a field moves, this is the one place to fix.
 *
 * Cheap by construction: one pass over owned properties, fleet, troops and
 * control sites, plus the memoised `netWorth`. Safe to call on a 2s clock.
 */
import type { GameState } from './types';
import { netWorth } from './derived';
import { HQ_MAX_LEVEL, canUpgradeHQ, clampHQLevel, emptyHQSnapshot, hqLevelDef, type HQSnapshot } from '../data/empireHQ';
import { buildFor, builderIssue } from '../data/cityBuilder';
import { toNumberSafe } from '../lib/num';

const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);

export type HQSourceState = Pick<GameState,
  'ownedProperties' | 'ownedFleets' | 'troops' | 'totalBattlesWon' | 'controlSites' | 'nemesisChapter' | 'nemesisDefeated'> & Partial<Pick<GameState, 'worldArmy'>>;

/** Everything except net worth — pure over the picked fields, used by tests and the migration. */
export function hqSnapshotOf(s: HQSourceState, netWorthValue: number): HQSnapshot {
  const snap = emptyHQSnapshot();
  for (const p of Object.values(s.ownedProperties ?? {})) {
    const c = count(p?.count);
    if (c > 0) { snap.properties += c; snap.propertyTypes += 1; }
  }
  for (const f of Object.values(s.ownedFleets ?? {})) snap.fleet += count(f?.count);
  // One online army (Dec 2026): the World army counts. Troops and wins still on
  // the retired home army keep counting too, so no save drops below an HQ
  // requirement it already met.
  for (const n of Object.values(s.troops ?? {})) snap.troops += count(n);
  snap.troops += count(s.worldArmy?.troops);
  snap.battlesWon = count(s.totalBattlesWon) + count(s.worldArmy?.wins);
  snap.districts = Object.values(s.controlSites ?? {}).filter(Boolean).length;
  snap.valeChapter = s.nemesisDefeated ? 7 : Math.max(1, Math.floor(count(s.nemesisChapter)) || 1);
  snap.netWorth = Number.isFinite(netWorthValue) ? netWorthValue : 0;
  return snap;
}

export function selectHQSnapshot(s: GameState): HQSnapshot {
  return hqSnapshotOf(s, netWorth(s));
}

/**
 * One answer to "can the HQ be upgraded right now", shared by the HQ card, the
 * city's HQ sheet and the header button so the three can never disagree.
 * Read imperatively on a clock; never pass it to `useGameStore` (fresh object).
 */
export interface HQUpgradeState {
  /** An HQ job is queued or running. */
  building: boolean;
  /** When that job ends (local clock), or 0. */
  endsAt: number;
  /** Ready to press Upgrade now. */
  ok: boolean;
  /** Why not (already translated-ready English copy), or null. */
  blocker: string | null;
  cost: number;
  to: number;
}

export function selectHQUpgradeState(s: GameState, now: number): HQUpgradeState {
  const level = clampHQLevel(s.hqLevel);
  const job = buildFor(s.cityBuilds, 'hq');
  const next = level < HQ_MAX_LEVEL ? hqLevelDef(level + 1) : null;
  const base = { building: !!job, endsAt: job?.endsAt ?? 0, cost: next?.cost ?? 0, to: next?.level ?? level };
  if (job) return { ...base, ok: false, blocker: 'Your HQ is already being upgraded' };
  const busy = builderIssue(s.cityBuilds, level, now);
  if (busy) return { ...base, ok: false, blocker: busy };
  const verdict = canUpgradeHQ(level, selectHQSnapshot(s), toNumberSafe(s.money));
  return verdict.ok ? { ...base, ok: true, blocker: null, cost: verdict.cost, to: verdict.to }
    : { ...base, ok: false, blocker: verdict.reason };
}
