import type { WorldEstate, WorldJob } from './world';
import { WORLD_VIEW_LIMIT } from './world';
import { PROPERTY_CATALOG } from './properties';
import { D } from '../lib/num';
import { fmt } from '../theme/tokens';
import { expeditionMapProgress } from './armyExpedition';
import { clamp } from './worldCamera';

export function marchRouteExtent(job: WorldJob): number {
  return job.status === 'returning' && typeof job.recall_progress === 'number' && Number.isFinite(job.recall_progress)
    ? clamp(job.recall_progress, 0, 1) : 1;
}

export function marchMapProgress(job: WorldJob, now: number): number {
  if (job.status === 'outbound' && job.stationed_at) return 1;
  const expedition = expeditionMapProgress(job, now);
  if (expedition !== null) return expedition;
  if (job.kind === 'mine' && (job.mining_phase === 'Mining silver' || job.mining_phase === 'Recovering supplies')) return 1;
  const start = Date.parse(job.started_at), end = Date.parse(job.due_at);
  const elapsed = Number.isFinite(now - start) && end > start ? clamp((now - start) / (end - start), 0, 1) : 0;
  return job.status === 'returning' ? marchRouteExtent(job) * (1 - elapsed) : elapsed;
}

export type EstateArchitecture = 'headquarters' | 'tower' | 'resort' | 'industrial' | 'campus' | 'harbor' | 'orbital';
const catalog = new Map(PROPERTY_CATALOG.map(p => [p.id, p]));
export function estateArchitecture(ids: readonly string[]): EstateArchitecture {
  let best: (typeof PROPERTY_CATALOG)[number] | undefined;
  for (const id of ids) {
    const candidate = catalog.get(id);
    if (candidate && (!best || candidate.cost > best.cost)) best = candidate;
  }
  switch (best?.tier) {
    case 'skyscraper': return 'tower';
    case 'hotel': case 'casino': case 'private_island': return 'resort';
    case 'airport': case 'oil_empire': return 'industrial';
    case 'tech_megacorp': return 'campus';
    case 'megayacht': return 'harbor';
    case 'space_station': return 'orbital';
    default: return 'headquarters';
  }
}
export function publishedWealth(value: WorldEstate['net_worth']): string {
  if (value == null || !/^(?:\d+\.?\d*|\d*\.\d+)(?:e[+-]?\d+)?$/i.test(String(value)) || String(value).length > 1000) return 'Not synced';
  const amount = D(value);
  if (!Number.isFinite(amount.mantissa) || !Number.isFinite(amount.exponent)) return 'Not synced';
  const number = amount.toNumber();
  return Number.isFinite(number) ? fmt(number) : `$${amount.mantissa.toFixed(2)}e${amount.exponent}`;
}
export function recentlyActive(estate: WorldEstate, now: number): boolean {
  const at = Date.parse(estate.last_active_at ?? '');
  return Number.isFinite(at) && at <= now + 10_000 && now - at <= 120_000;
}

export type WorldMapLayer = 'all' | 'allies' | 'contested';
export function estateMatchesLayer(estate: WorldEstate, layer: WorldMapLayer): boolean {
  if (layer === 'all') return true;
  if (estate.mine) return false;
  return layer === 'allies' ? !!(estate.friend || estate.ally) : estate.raids && !estate.ally && !estate.friend;
}

export function mapLayerCounts(estates: readonly WorldEstate[]): Record<WorldMapLayer, number> {
  const unique = [...new Map(estates.map(e => [e.player_code, e])).values()];
  return { all: unique.length, allies: unique.filter(e => estateMatchesLayer(e, 'allies')).length,
    contested: unique.filter(e => estateMatchesLayer(e, 'contested')).length };
}

export function mapEstates(estates: readonly WorldEstate[], layer: WorldMapLayer, selected: string | null): WorldEstate[] {
  const unique = new Map(estates.map(e => [e.player_code, e]));
  return [...unique.values()].filter(e => e.mine || e.player_code === selected || estateMatchesLayer(e, layer))
    .sort((a, b) => Number(b.mine) - Number(a.mine) || Number(b.player_code === selected) - Number(a.player_code === selected)).slice(0, WORLD_VIEW_LIMIT);
}
