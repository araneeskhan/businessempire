import type { DistrictId, DistrictMetric } from './livingDistricts';
import type { WorldEstate } from './world';

export type VenueId = 'stadium' | 'exchange' | 'harbor' | 'laboratory';
export type VenueSection = 'manage' | 'play' | 'develop' | 'record';
export const WORLD_VENUES = [
  { id: 'stadium', name: 'Victory Stadium', district: 'leisure_coast', metric: 'morale', color: '#D46672', x: 2, y: -2, cost: 2500, detail: 'Match nights, supporters and hospitality', project: 'Expand the stands' },
  { id: 'exchange', name: 'Meridian Exchange', district: 'financial_hub', metric: 'demand', color: '#D6AC3F', x: -2, y: -2, cost: 4000, detail: 'Commercial confidence and investor activity', project: 'Develop the trading quarter' },
  { id: 'harbor', name: 'Civic Harbor', district: 'civic_quarter', metric: 'occupancy', color: '#42A7BF', x: 2, y: 2, cost: 3000, detail: 'Waterfront access and neighborhood commerce', project: 'Revitalize the waterfront' },
  { id: 'laboratory', name: 'Aurora Campus', district: 'innovation_belt', metric: 'reputation', color: '#916DC0', x: -2, y: 2, cost: 4500, detail: 'Research partnerships and skilled employment', project: 'Build a research wing' },
] as const satisfies readonly { id: VenueId; name: string; district: DistrictId; metric: DistrictMetric; color: string; x: number; y: number; cost: number; detail: string; project: string }[];
export interface VenueDevelopment { level: number; invested: number; completedAt: number;
  project: { level: number; cost: number; startedAt: number; completesAt: number } | null; }
export interface StadiumMatch { id: number; startedAt: number; shotAt: number; expiresAt: number; ticket: number; scores: number[]; }
export interface VenueReport { id: string; venue: VenueId; at: number; title: string; detail: string; }
export interface VenuePosition { id: VenueId; x: number; y: number; }
export const newVenue = (): VenueDevelopment => ({ level: 0, invested: 0, completedAt: 0, project: null });
export const venueRule = (id: VenueId) => WORLD_VENUES.find(v => v.id === id);
export function venueQuote(id: VenueId, level: number, income: number) {
  const rule = venueRule(id);
  const n = Math.max(1, Math.min(3, level + 1));
  return { cost: Math.ceil(Math.min(1e15, Math.max(rule?.cost ?? 4500, Number.isFinite(income) ? Math.max(0, income) * 90 : 1e15) * n * n)), seconds: 60 * n, next: n };
}
export const stadiumTicket = (income: number) => Math.ceil(Math.min(1e12, Math.max(150, Number.isFinite(income) ? Math.max(0, income) * 12 : 1e12)));
/** Five completed shots pay 50–300% of the entry ticket, depending on accuracy. */
export function stadiumPayout(ticket: number, accuracy: number): number {
  const paid = Number.isFinite(ticket) ? Math.max(0, Math.min(1e12, ticket)) : 0;
  const score = Number.isFinite(accuracy) ? Math.max(0, Math.min(100, accuracy)) : 0;
  return Math.floor(paid * (100 + 5 * score) / 200);
}
export function stadiumTarget(id: number, shot: number) { return 0.3 + ((id * 31 + shot * 17) % 41) / 100; }
export function stadiumPosition(elapsed: number) {
  const t = Math.max(0, elapsed) % 1800 / 900;
  return t <= 1 ? t : 2 - t;
}
export const stadiumPrecision = (position: number, target: number) => Math.round(Math.max(0, 1 - Math.abs(position - target) / 0.28) * 100);
export function venuePositions(home: { x: number; y: number }, estates: readonly WorldEstate[], previous: readonly VenuePosition[] = []): VenuePosition[] {
  const occupied = new Set(estates.map(e => `${e.x}:${e.y}`));
  return WORLD_VENUES.map(rule => {
    const existing = previous.find(venue => venue.id === rule.id);
    if (existing && existing.x >= 1 && existing.x <= 94 && existing.y >= 1 && existing.y <= 94
      && !occupied.has(`${existing.x}:${existing.y}`)) {
      occupied.add(`${existing.x}:${existing.y}`);
      return existing;
    }
    for (let step = 0; step < 12; step++) {
      const x = Math.max(1, Math.min(94, home.x + rule.x + (step ? (step % 3) - 1 : 0)));
      const y = Math.max(1, Math.min(94, home.y + rule.y + (step ? Math.floor(step / 3) - 1 : 0)));
      const key = `${x}:${y}`;
      if (!occupied.has(key)) { occupied.add(key); return { id: rule.id, x, y }; }
    }
    // Dense regions hide a venue rather than overlap another player's estate.
    return null;
  }).filter((v): v is VenuePosition => v !== null);
}

export function normalizeWorldVenues(raw: Record<string, unknown>): Record<string, unknown> {
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  const number = (v: unknown, max = 1e15): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
  const integer = (v: unknown, max: number): v is number => number(v, max) && Number.isSafeInteger(v);
  const saved = obj(raw.worldVenues) ? raw.worldVenues : {};
  const venues: Partial<Record<VenueId, VenueDevelopment>> = {};
  for (const rule of WORLD_VENUES) {
    const v = saved[rule.id];
    if (!obj(v) || !integer(v.level, 3) || !number(v.invested, 3e15) || !number(v.completedAt)) continue;
    const project = v.project;
    const next: VenueDevelopment = { level: v.level, invested: v.invested, completedAt: v.completedAt, project: null };
    if (v.level < 3 && obj(project) && project.level === v.level + 1 && number(project.cost) && project.cost > 0
      && number(project.startedAt) && number(project.completesAt)
      && project.completesAt - project.startedAt === 60_000 * Number(project.level)) {
      next.project = { level: v.level + 1, cost: project.cost, startedAt: project.startedAt, completesAt: project.completesAt };
    }
    venues[rule.id] = next;
  }
  const seq = integer(raw.venueSeq, 1e12) ? raw.venueSeq : 0;
  const match = raw.stadiumMatch;
  const validMatch = (value: unknown): value is StadiumMatch => obj(value) && integer(value.id, seq) && value.id > 0
    && number(value.startedAt) && number(value.shotAt) && value.shotAt >= value.startedAt
    && value.expiresAt === value.startedAt + 60_000 && value.shotAt < Number(value.expiresAt)
    && number(value.ticket, 1e12) && value.ticket >= 150 && Array.isArray(value.scores) && value.scores.length < 5
    && value.scores.every(n => integer(n, 100));
  const reports = Array.isArray(raw.venueReports) ? raw.venueReports.slice(0, 30).filter(v => obj(v) && typeof v.id === 'string'
    && WORLD_VENUES.some(rule => rule.id === v.venue) && number(v.at) && typeof v.title === 'string' && typeof v.detail === 'string')
    .map(v => {
      const report = v as VenueReport;
      return { id: report.id.slice(0, 120), venue: report.venue, at: report.at,
        title: report.title.slice(0, 100), detail: report.detail.slice(0, 250) };
    }) : [];
  const paidMatch: StadiumMatch | null = validMatch(match) ? { id: match.id, startedAt: match.startedAt, shotAt: match.shotAt,
    expiresAt: Number(match.expiresAt), ticket: match.ticket, scores: [...match.scores] } : null;
  return { worldVenues: venues, venueSeq: seq, stadiumMatch: paidMatch,
    stadiumDay: integer(raw.stadiumDay, 1e9) ? raw.stadiumDay : 0, stadiumEntries: integer(raw.stadiumEntries, 3) ? raw.stadiumEntries : 0,
    stadiumBest: integer(raw.stadiumBest, 100) ? raw.stadiumBest : 0, venueReports: reports };
}
