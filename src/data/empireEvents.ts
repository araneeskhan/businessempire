import { CEO_EVENT_BY_ID, describeCeoEffect, type CeoEventDef, type CeoOutcome } from './ceoEvents';
import type { GameState } from '../store/types';
import { LIVING_DISTRICTS, districtOwnedCount, type DistrictMetric } from './livingDistricts';
import { formatMoney as fmt } from '../utils/formatMoney';
import { getPlayerLevel } from './properties';

export type EmpireEventKind = 'business' | 'district' | 'logistics' | 'legal' | 'underworld' | 'military';
export type EventChoice = boolean | 'alternate';
export const EVENT_RESPONSE_MS = 10 * 60_000;
export const EVENT_HISTORY_LIMIT = 24;
export const EVENT_TYPES = {
  business: { label: 'Business', material: 'blue', glyph: 'briefcase', badge: 'Deal Maker', tab: 'HQ', focus: 'economy', property: 'mall' },
  district: { label: 'Districts', material: 'teal', glyph: 'property', badge: 'Community Ally', tab: 'Empire', focus: 'properties', property: 'apartment' },
  logistics: { label: 'Logistics', material: 'orange', glyph: 'globe', badge: 'Fleet Coordinator', tab: 'Empire', focus: 'transport', property: 'airport' },
  legal: { label: 'Legal', material: 'green', glyph: 'shield', badge: 'Compliance Leader', tab: 'Legal', focus: 'casework', property: 'office' },
  underworld: { label: 'Underworld', material: 'red', glyph: 'crime', badge: 'Shadow Broker', tab: 'Crime', focus: 'operations', property: 'casino' },
  military: { label: 'Military', material: 'gold', glyph: 'army', badge: 'Field Commander', tab: 'Army', focus: 'war', property: '' },
} as const;
export const EVENT_KINDS = Object.keys(EVENT_TYPES) as EmpireEventKind[];
const CATEGORY_REQUIREMENT: Partial<Record<EmpireEventKind, CeoEventDef['requires']>> = {
  district: 'property', logistics: 'transport', military: 'army', underworld: 'crime',
};
export const DISTRICT_METRIC_LABELS: Record<DistrictMetric, string> = {
  demand: 'demand', occupancy: 'occupancy', morale: 'workforce morale', reputation: 'district reputation',
};
export interface EventCareer { resolved: number; passed: number; byType: Record<EmpireEventKind, number>; }
export interface EventReport {
  id: string; eventId: string; kind: EmpireEventKind; title: string; choice: string;
  outcome: 'resolved' | 'passed'; at: number; effects: { text: string; tone: 'good' | 'bad' }[];
}
export function freshEventCareer(): EventCareer {
  return { resolved: 0, passed: 0, byType: { business: 0, district: 0, logistics: 0, legal: 0, underworld: 0, military: 0 } };
}
export function eventKind(event: CeoEventDef): EmpireEventKind {
  return event.kind ?? 'business';
}
export function eventOutcome(event: CeoEventDef, choice: EventChoice): CeoOutcome | undefined {
  return choice === 'alternate' ? event.alternate : choice ? event.accept : event.decline;
}
export function eventIncomeQuote(ips: number): number {
  return Number.isFinite(ips) ? Math.max(1, Math.min(1e300, ips)) : 1;
}
export function describeEventOutcome(outcome: CeoOutcome, quotedIncome: number): EventReport['effects'] {
  return outcome.effects.map(effect => {
    if (effect.kind === 'cashMinutes' || effect.kind === 'dirtyMinutes') {
      const amount = effect.minutes * 60 * eventIncomeQuote(quotedIncome);
      return { text: `${amount >= 0 ? '+' : '-'}${fmt(Math.abs(amount))}${effect.kind === 'dirtyMinutes' ? ' dirty money' : ' cash'}`,
        tone: amount >= 0 ? 'good' as const : 'bad' as const };
    }
    return describeCeoEffect(effect);
  });
}
/** The same resource checks drive disabled controls and the authoritative local action. */
export function eventChoiceBlocker(state: GameState, outcome: CeoOutcome, quotedIncome: number): string | null {
  let cash = 0; let fuel = 0; let supplies = 0;
  for (const effect of outcome.effects) {
    if (effect.kind === 'cashMinutes' && effect.minutes < 0) cash -= effect.minutes * 60 * eventIncomeQuote(quotedIncome);
    if (effect.kind === 'fleetFuelPercent' && effect.percent < 0) fuel -= state.fuelCapacity * effect.percent / 100;
    if (effect.kind === 'armySuppliesPercent' && effect.percent < 0) supplies -= state.suppliesCap() * effect.percent / 100;
  }
  if (state.money.lt(cash)) return `Need ${fmt(cash)} cash`;
  if (state.fuelReserve < Math.round(fuel)) return `Need ${Math.round(fuel)} fuel`;
  if (state.supplies < Math.round(supplies)) return `Need ${Math.round(supplies)} supplies`;
  return null;
}
export function eligibleEmpireEvent(event: CeoEventDef, state: GameState, army?: { verified: boolean; ready: number }): boolean {
  const requirement = event.requires ?? CATEGORY_REQUIREMENT[eventKind(event)];
  if (requirement === 'property') return LIVING_DISTRICTS.some(d => districtOwnedCount(state.ownedProperties, d.id) > 0);
  if (requirement === 'transport') return state.activeRoutes.length > 0;
  if (requirement === 'army') {
    if (army?.verified) {
      // Local event effects cannot debit a server-owned supply balance.
      const affectsLocalSupplies = [event.accept, event.decline, event.alternate].some(outcome => outcome?.effects.some(effect => effect.kind === 'armySuppliesPercent'));
      return !affectsLocalSupplies && army.ready > 0;
    }
    return Object.values(state.troops).some(n => n > 0);
  }
  if (requirement === 'crime') return getPlayerLevel(state.xp) >= 10 || state.totalCrimeEarnings > 0 || state.hiredCrew.length > 0;
  return true;
}
export function normalizeEventCareer(value: unknown): EventCareer {
  const career = freshEventCareer();
  if (!value || typeof value !== 'object') return career;
  const saved = value as Partial<EventCareer>;
  const count = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0;
  for (const kind of EVENT_KINDS) career.byType[kind] = count(saved.byType?.[kind]);
  career.resolved = Object.values(career.byType).reduce((sum, n) => sum + n, 0);
  career.passed = count(saved.passed);
  return career;
}
export function normalizeEventReports(value: unknown): EventReport[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is EventReport => {
    if (!entry || typeof entry !== 'object') return false;
    return typeof entry.id === 'string' && entry.id.length <= 128 && !!CEO_EVENT_BY_ID[entry.eventId] && EVENT_KINDS.includes(entry.kind)
      && typeof entry.title === 'string' && entry.title.length <= 120 && typeof entry.choice === 'string' && entry.choice.length <= 120
      && ['resolved', 'passed'].includes(entry.outcome) && Number.isFinite(entry.at)
      && Array.isArray(entry.effects) && entry.effects.length <= 12
      && entry.effects.every((e: unknown) => !!e && typeof e === 'object' && typeof (e as {text?: unknown}).text === 'string' && (e as {text: string}).text.length <= 240
        && ['good', 'bad'].includes((e as {tone: string}).tone));
  }).slice(0, EVENT_HISTORY_LIMIT);
}
