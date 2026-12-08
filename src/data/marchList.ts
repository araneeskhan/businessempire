/**
 * One list of everything on the march (Dragons of Atlantis' march bar).
 * Pure and store-free: local attacks and spy missions in, display rows out.
 *
 * A local attack is resolved when it RETURNS, so for display it reaches its
 * target at the midpoint. A recalled march is always on its way home.
 */
export type MarchKind = 'attack' | 'scout' | 'world';
export type WorldMarchKind = 'raid' | 'duel' | 'spy' | 'mine' | 'transport' | 'objective';
export type MarchPhase = 'outbound' | 'returning';

export interface MarchSource {
  targetId: string; targetName: string; returnsAt: number; startedAt?: number; recalled?: boolean;
  troops: number;
}
export interface SpySource { targetId: string; targetName: string; returnsAt: number; spies: number; }

export interface MarchRow {
  id: string; kind: MarchKind; targetId: string; targetName: string; troops: number;
  phase: MarchPhase; startedAt: number; returnsAt: number;
  /** 0..1 along the whole round trip. */
  progress: number;
  /** When the current leg ends: arrival while outbound, home while returning. */
  legEndsAt: number;
  recallable: boolean;
  /** Shared-World marches only: which server mission this is. */
  worldKind?: WorldMarchKind;
}

/** Spy missions carry no start time; this is their length (SPY_MISSION_SEC). */
export function marchRows(marches: MarchSource[], spies: SpySource[], spyMissionMs: number, now: number): MarchRow[] {
  const rows: MarchRow[] = [];
  for (const m of marches) {
    const startedAt = m.startedAt ?? m.returnsAt - 60_000;
    const arriveAt = startedAt + (m.returnsAt - startedAt) / 2;
    const phase: MarchPhase = m.recalled || now >= arriveAt ? 'returning' : 'outbound';
    rows.push({
      id: `atk:${m.targetId}`, kind: 'attack', targetId: m.targetId, targetName: m.targetName, troops: m.troops,
      phase, startedAt, returnsAt: m.returnsAt,
      progress: span(startedAt, m.returnsAt, now),
      legEndsAt: phase === 'outbound' ? arriveAt : m.returnsAt,
      recallable: !m.recalled && !!m.startedAt && phase === 'outbound',
    });
  }
  for (const s of spies) {
    const startedAt = s.returnsAt - spyMissionMs;
    const arriveAt = startedAt + spyMissionMs / 2;
    const phase: MarchPhase = now >= arriveAt ? 'returning' : 'outbound';
    rows.push({
      id: `spy:${s.targetId}`, kind: 'scout', targetId: s.targetId, targetName: s.targetName, troops: s.spies,
      phase, startedAt, returnsAt: s.returnsAt, progress: span(startedAt, s.returnsAt, now),
      legEndsAt: phase === 'outbound' ? arriveAt : s.returnsAt, recallable: false,
    });
  }
  return rows.sort((a, b) => a.legEndsAt - b.legEndsAt);
}

function span(from: number, to: number, now: number) {
  return to <= from ? 1 : Math.min(1, Math.max(0, (now - from) / (to - from)));
}

export interface WorldMarchSource {
  id: string; kind: string; status: 'outbound' | 'returning'; target_name: string; started_at: string; due_at: string;
  army?: Record<string, number | undefined>;
}
const WORLD_KINDS: ReadonlySet<string> = new Set(['raid', 'duel', 'spy', 'mine', 'transport', 'objective']);

/**
 * Shared-World marches from the last World snapshot (server time). Training,
 * healing and upgrades are jobs too, but not marches, so they are left out.
 * Each leg is its own bar: the server reports the current leg only.
 */
export function worldMarchRows(jobs: readonly WorldMarchSource[] | null | undefined, serverNow: number): MarchRow[] {
  const rows: MarchRow[] = [];
  for (const j of jobs ?? []) {
    if (!WORLD_KINDS.has(j.kind)) continue;
    const startedAt = Date.parse(j.started_at), endsAt = Date.parse(j.due_at);
    if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt) || endsAt < serverNow - 60_000) continue;
    const troops = Object.values(j.army ?? {}).reduce<number>((n, v) => n + (typeof v === 'number' && v > 0 ? v : 0), 0);
    rows.push({
      id: `world:${j.id}`, kind: 'world', worldKind: j.kind as WorldMarchKind, targetId: j.id, targetName: j.target_name || 'World',
      troops, phase: j.status === 'returning' ? 'returning' : 'outbound', startedAt, returnsAt: endsAt,
      progress: span(startedAt, endsAt, serverNow), legEndsAt: endsAt, recallable: false,
    });
  }
  return rows.sort((a, b) => a.legEndsAt - b.legEndsAt);
}
