import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import type { ActionResult } from '../../data/empireOperations';
import { WORLD_VENUES, newVenue, venueQuote, venueRule, stadiumTicket, stadiumTarget, stadiumPosition, stadiumPrecision, stadiumPayout,
  type VenueId, type VenueDevelopment, type StadiumMatch, type VenueReport } from '../../data/worldVenues';
import { clampMetric, newDistrictState } from '../../data/livingDistricts';
import { toNumberSafe } from '../../lib/num';

export interface WorldVenuesSlice {
  worldVenues: Partial<Record<VenueId, VenueDevelopment>>; stadiumMatch: StadiumMatch | null;
  stadiumDay: number; stadiumEntries: number; stadiumBest: number; venueSeq: number; venueReports: VenueReport[];
  developWorldVenue: (id: VenueId) => ActionResult;
  enterStadium: () => ActionResult; takeStadiumShot: () => ActionResult; tickWorldVenues: (now?: number) => void;
}
const ok: ActionResult = { ok: true };
const fail = (reason: string): ActionResult => ({ ok: false, reason });
export const createWorldVenuesSlice: StateCreator<GameState, [], [], WorldVenuesSlice> = (set, get) => ({
  worldVenues: {}, stadiumMatch: null, stadiumDay: 0, stadiumEntries: 0, stadiumBest: 0, venueSeq: 0, venueReports: [],
  developWorldVenue: id => {
    const rule = venueRule(id); if (!rule) return fail('Unknown venue');
    get().tickWorldVenues(); const s = get(), now = Date.now(), venue = s.worldVenues[id] ?? newVenue();
    if (venue.project || venue.level >= 3) return fail(venue.project ? 'Development is already underway' : 'Venue fully developed');
    if (Object.values(s.worldVenues).filter(v => v?.project).length >= 2) return fail('Two district projects are already active');
    const quote = venueQuote(id, venue.level, toNumberSafe(s.incomePerSecond()));
    if (s.money.lt(quote.cost)) return fail('Not enough business cash');
    set({ money: s.money.subtract(quote.cost), worldVenues: { ...s.worldVenues, [id]: { ...venue,
      project: { level: quote.next, cost: quote.cost, startedAt: now, completesAt: now + quote.seconds * 1000 } } } });
    get()._logTx('expense', `${rule.name} development`, -quote.cost); return ok;
  },
  enterStadium: () => {
    get().tickWorldVenues(); const s = get(), now = Date.now(), day = Math.floor(now / 86400000);
    if (s.stadiumMatch) return fail('Finish your current match first');
    const entries = day <= s.stadiumDay ? s.stadiumEntries : 0;
    if (entries >= 3) return fail('Three matches played today. The stadium reopens tomorrow');
    const ticket = stadiumTicket(toNumberSafe(s.incomePerSecond())), id = s.venueSeq + 1;
    if (s.money.lt(ticket)) return fail('Not enough business cash for a ticket');
    set({ money: s.money.subtract(ticket), stadiumDay: Math.max(day, s.stadiumDay), stadiumEntries: entries + 1, venueSeq: id,
      stadiumMatch: { id, startedAt: now, shotAt: now, expiresAt: now + 60_000, ticket, scores: [] } });
    get()._logTx('expense', 'Victory Stadium match ticket', -ticket); return ok;
  },
  takeStadiumShot: () => {
    get().tickWorldVenues(); const s = get(), match = s.stadiumMatch, now = Date.now();
    if (!match) return fail('The match has ended');
    if (now < match.shotAt || now - match.shotAt < 250) return fail('Wait for the next shot');
    const score = stadiumPrecision(stadiumPosition(now - match.shotAt), stadiumTarget(match.id, match.scores.length));
    const scores = [...match.scores, score];
    if (scores.length < 5) { set({ stadiumMatch: { ...match, scores, shotAt: now } }); return ok; }
    const average = Math.round(scores.reduce((a, b) => a + b, 0) / 5), district = s.livingDistricts.leisure_coast ?? newDistrictState();
    const xp = Math.max(2, Math.round(average / 10)), prize = stadiumPayout(match.ticket, average);
    set({ stadiumMatch: null, stadiumBest: Math.max(s.stadiumBest, average), xp: s.xp + xp,
      money: s.money.add(prize), totalEarned: s.totalEarned.add(prize),
      livingDistricts: { ...s.livingDistricts, leisure_coast: { ...district, morale: clampMetric(district.morale + Math.round(average / 20)) } },
      venueReports: [{ id: `match-${match.id}`, venue: 'stadium' as const, at: now, title: `Match complete / ${average}% precision`,
        detail: `Five shots / Prize ${prize} / +${xp} XP / Leisure morale +${Math.round(average / 20)}.` }, ...s.venueReports].slice(0, 30) });
    if (prize) get()._logTx('income', 'Victory Stadium match prize', prize);
    return ok;
  },
  tickWorldVenues: (now = Date.now()) => {
    const initial = get();
    const due = WORLD_VENUES.filter(v => (initial.worldVenues[v.id]?.project?.completesAt ?? Infinity) <= now);
    const expired = initial.stadiumMatch && initial.stadiumMatch.expiresAt <= now;
    if (!due.length && !expired) return;
    // Settle district time under the old levels before a completed upgrade takes effect.
    if (due.length) get().tickLivingDistricts(now);
    const s = get(), venues = { ...s.worldVenues }, reports: VenueReport[] = [];
    for (const rule of due) {
      const venue = venues[rule.id]!, project = venue.project!;
      venues[rule.id] = { level: project.level, invested: venue.invested + project.cost, completedAt: project.completesAt, project: null };
      reports.push({ id: `venue-${rule.id}-${project.startedAt}`, venue: rule.id, at: project.completesAt,
        title: `${rule.name} / Level ${project.level} complete`, detail: `${rule.metric} target +${project.level * 3} in the linked district. Capital committed to community infrastructure.` });
    }
    if (expired && s.stadiumMatch) reports.push({ id: `match-${s.stadiumMatch.id}`, venue: 'stadium', at: s.stadiumMatch.expiresAt,
      title: 'Match time expired', detail: 'The ticket was used. No XP or community reward awarded.' });
    set({ worldVenues: venues, stadiumMatch: expired ? null : s.stadiumMatch, xp: s.xp + due.length * 25,
      venueReports: [...reports, ...s.venueReports].slice(0, 30) });
  },
});
