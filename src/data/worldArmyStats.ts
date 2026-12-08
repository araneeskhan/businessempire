/**
 * The ONE army's headline numbers, kept in the game save (one online army,
 * Dec 2026). The army itself lives on the server; the Empire HQ spine, goals
 * and Vale need its size and record even before the World screen has loaded,
 * so the last snapshot's figures are cached here. Pure and store-free.
 *
 * Monotone where progress matters: a fresh snapshot replaces the troop count
 * and power (troops die, that is real), but `wins` never goes down — a stale
 * or partial snapshot must not take back an HQ requirement already met.
 */
import { armyRoster } from './armyRoster';
import type { WorldSnapshot } from './world';

export interface WorldArmyStats {
  /** Living troops: ready + marching + wounded + healing. */
  troops: number;
  /** Battles won on the World (raids and defenses). */
  wins: number;
  /** Total army power as the server reports it. */
  power: number;
  /** Server time of the snapshot these came from (ms). 0 = never seen. */
  at: number;
}

export const EMPTY_WORLD_ARMY: WorldArmyStats = { troops: 0, wins: 0, power: 0, at: 0 };

const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function sanitizeWorldArmy(raw: unknown): WorldArmyStats {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_WORLD_ARMY };
  const r = raw as Record<string, unknown>;
  return { troops: n(r.troops), wins: n(r.wins), power: n(r.power), at: n(r.at) };
}

/** Figures from a World snapshot, or null when it carries no account. */
export function worldArmyFromSnapshot(snapshot: WorldSnapshot | null | undefined): WorldArmyStats | null {
  const account = snapshot?.account;
  if (!account) return null;
  const roster = armyRoster(account, snapshot.jobs ?? []);
  return { troops: n(roster.living), wins: n(account.wins), power: n(account.power), at: n(Date.parse(snapshot.server_now)) };
}

/** Merge a newer snapshot into the cached stats; older snapshots are ignored. */
export function mergeWorldArmy(prev: WorldArmyStats, next: WorldArmyStats | null): WorldArmyStats {
  if (!next || next.at < prev.at) return prev;
  const merged = { troops: next.troops, wins: Math.max(prev.wins, next.wins), power: next.power, at: next.at };
  return merged.troops === prev.troops && merged.wins === prev.wins && merged.power === prev.power && merged.at === prev.at ? prev : merged;
}
