/**
 * One list of everything on the march (Dragons of Atlantis' march bar).
 * Pure and store-free: local attacks and spy missions in, display rows out.
 *
 * A local attack is resolved when it RETURNS, so for display it reaches its
 * target at the midpoint. A recalled march is always on its way home.
 */
export type MarchKind = 'attack' | 'scout';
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
