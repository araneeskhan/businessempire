import type { StateCreator } from 'zustand';
import {
  drawCeoEvent, CEO_EVENT_BY_ID, CEO_EVENT_MIN_INTERVAL_SEC, CEO_EVENT_FIRE_CHANCE,
  CEO_EVENT_RECENT_MEMORY, CEO_EFFECT_BOUNDS,
  type CeoEventDef, type CeoEffect,
} from '../../data/ceoEvents';
import { EVENT_RESPONSE_MS, EVENT_HISTORY_LIMIT, EVENT_TYPES, freshEventCareer, eventKind,
  eventOutcome, eventIncomeQuote, describeEventOutcome, eventChoiceBlocker, eligibleEmpireEvent,
  type EventChoice, type EventReport, type EventCareer } from '../../data/empireEvents';
import { LIVING_DISTRICTS, districtOwnedCount, newDistrictState, clampMetric } from '../../data/livingDistricts';
import { Decimal, D } from '../../lib/num';
import type { GameState } from '../types';
import { useAuthStore } from '../authStore';
import { useWorldInbox } from '../worldStore';
import { worldArmyCount } from '../../data/world';
import { toNumberSafe } from '../../lib/num';

function eligibleForPlayer(event: CeoEventDef, state: GameState) {
  const userId = useAuthStore.getState().user?.id;
  if (!userId) return eligibleEmpireEvent(event, state);
  const inbox = useWorldInbox.getState(), account = inbox.userId === userId ? inbox.snapshot?.account : null;
  return eligibleEmpireEvent(event, state, { verified: true, ready: account ? worldArmyCount(account.troops) : 0 });
}

export interface CeoEventsSlice {
  activeCeoEvent: CeoEventDef | null;
  valePactEndsAt: number | null;
  lastCeoEventTime: number;
  /**
   * Rolling window of recently-seen event ids, capped at
   * CEO_EVENT_RECENT_MEMORY. Named "completed" for save-compatibility — the
   * field is persisted — but it is an exclusion window, not a completion log.
   */
  completedCeoEventIds: string[];
  tryFireCeoEvent: () => void;
  ceoEventOpenedAt: number;
  ceoEventExpiresAt: number;
  ceoEventIncomeSnapshot: number;
  eventReports: EventReport[];
  eventCareer: EventCareer;
  expireCeoEvent: (now?: number) => boolean;
  respondToCeoEvent: (choice: EventChoice, expectedEventId?: string) => boolean;
}

/** Which GameState field each standing effect writes to. */
const STANDING_FIELD = {
  reputation: 'reputation',
  govTrust:   'govTrust',
  suspicion:  'suspicionPoints',
  heat:       'heat',
  wanted:     'wantedLevel',
} as const;

type StandingKind = keyof typeof STANDING_FIELD;

export interface CeoEffectApplication {
  updates: Partial<GameState>;
  /** Applied via addSurge AFTER the updates land — never written directly. */
  surges: { mult: number; durationMs: number }[];
}

/**
 * Turns a list of effects into a state patch. Pure: no `set`, no `Date.now()`,
 * income passed in — so the whole outcome table is unit-testable without a
 * store, the same way combat.ts is.
 *
 * Standing stats are accumulated across ALL effects first and clamped once at
 * the end. Clamping per-effect would let an outcome that both raises and lowers
 * the same stat land somewhere the arithmetic never said it should.
 */
export function applyCeoEffects(
  state: GameState,
  effects: CeoEffect[],
  ips: number,
): CeoEffectApplication {
  const updates: Record<string, unknown> = {};
  const surges: { mult: number; durationMs: number }[] = [];

  let money       = state.money;
  let totalEarned = state.totalEarned;
  let moneyTouched = false;

  let dirty = state.dirtyMoney ?? 0;
  let dirtyTouched = false;

  const standing: Record<StandingKind, number> = {
    reputation: state.reputation ?? 0,
    govTrust:   state.govTrust ?? 0,
    suspicion:  state.suspicionPoints ?? 0,
    heat:       state.heat ?? 0,
    wanted:     state.wantedLevel ?? 0,
  };
  const standingTouched = new Set<StandingKind>();
  let conditionDelta = 0;
  let fuelPercent = 0;
  let suppliesPercent = 0;
  const districtDeltas = new Map<string, Partial<Record<'demand' | 'occupancy' | 'morale' | 'reputation', number>>>();

  for (const e of effects) {
    switch (e.kind) {
      case 'cashMinutes': {
        const amount = ips * 60 * e.minutes;
        if (amount >= 0) {
          money       = money.add(amount);
          // Only a GAIN counts toward lifetime earnings; paying a cost must
          // never rewind the totalEarned counter that goals rank on.
          totalEarned = totalEarned.add(amount);
        } else {
          // Costs are capped at what the player actually has, matching every
          // other spend in the game rather than pushing the balance negative.
          money = Decimal.max(D(0), money.subtract(Math.abs(amount)));
        }
        moneyTouched = true;
        break;
      }
      case 'dirtyMinutes': {
        dirty = Math.max(0, dirty + ips * 60 * e.minutes);
        dirtyTouched = true;
        break;
      }
      case 'incomeSurge':
        surges.push({ mult: e.mult, durationMs: e.minutes * 60_000 });
        break;
      case 'xp':
        updates.xp = Math.max(0, (updates.xp as number ?? state.xp ?? 0) + e.amount);
        break;
      case 'prestigeTokens':
        updates.prestigeTokens = Math.max(
          0, (updates.prestigeTokens as number ?? state.prestigeTokens ?? 0) + e.count,
        );
        break;
      case 'influence':
        updates.influence = Math.max(
          0, (updates.influence as number ?? state.influence ?? 0) + e.amount,
        );
        break;
      case 'valeSkimReduction':
        updates.valePactEndsAt = Date.now() + e.minutes * 60_000;
        break;
      case 'propertyCondition':
        conditionDelta += e.amount;
        break;
      case 'fleetFuelPercent':
        fuelPercent += e.percent;
        break;
      case 'armySuppliesPercent':
        suppliesPercent += e.percent;
        break;
      case 'districtMetric':
        for (const district of LIVING_DISTRICTS) {
          if (districtOwnedCount(state.ownedProperties, district.id) < 1) continue;
          const delta = districtDeltas.get(district.id) ?? {};
          delta[e.metric] = (delta[e.metric] ?? 0) + e.amount;
          districtDeltas.set(district.id, delta);
        }
        break;
      default: {
        const kind: StandingKind = e.kind;
        standing[kind] += e.amount;
        standingTouched.add(kind);
      }
    }
  }

  if (moneyTouched) { updates.money = money; updates.totalEarned = totalEarned; }
  if (dirtyTouched) { updates.dirtyMoney = dirty; }
  if (conditionDelta !== 0) {
    updates.ownedProperties = Object.fromEntries(
      Object.entries(state.ownedProperties ?? {}).map(([id, owned]) => [id, {
        ...owned,
        condition: state.propertyRefurbishments?.[id] ? owned.condition ?? 100
          : Math.min(100, Math.max(0, (owned.condition ?? 100) + conditionDelta)),
      }]),
    );
  }
  if (fuelPercent !== 0) {
    updates.fuelReserve = Math.min(state.fuelCapacity, Math.max(0,
      state.fuelReserve + Math.round(state.fuelCapacity * fuelPercent / 100),
    ));
  }
  if (suppliesPercent !== 0) {
    const cap = state.suppliesCap();
    updates.supplies = Math.min(cap, Math.max(0,
      state.supplies + Math.round(cap * suppliesPercent / 100),
    ));
  }

  if (districtDeltas.size) {
    const districts = { ...state.livingDistricts };
    for (const [id, delta] of districtDeltas) {
      const key = id as keyof typeof districts;
      const district = districts[key] ?? newDistrictState();
      const next = { ...district };
      for (const metric of ['demand', 'occupancy', 'morale', 'reputation'] as const) {
        next[metric] = clampMetric(district[metric] + (delta[metric] ?? 0));
      }
      districts[key] = next;
    }
    updates.livingDistricts = districts;
  }

  for (const kind of standingTouched) {
    const { min, max } = CEO_EFFECT_BOUNDS[kind];
    updates[STANDING_FIELD[kind]] = Math.min(max, Math.max(min, standing[kind]));
  }

  return { updates: updates as Partial<GameState>, surges };
}

export const createCeoEventsSlice: StateCreator<GameState, [], [], CeoEventsSlice> = (set, get) => ({
  activeCeoEvent: null,
  valePactEndsAt: null,
  lastCeoEventTime: 0,
  completedCeoEventIds: [],
  ceoEventOpenedAt: 0, ceoEventExpiresAt: 0, ceoEventIncomeSnapshot: 0,
  eventReports: [], eventCareer: freshEventCareer(),

  expireCeoEvent: (now = Date.now()) => {
    const state = get();
    const event = state.activeCeoEvent;
    if (!event) return false;
    const expired = state.ceoEventExpiresAt > 0 && state.ceoEventExpiresAt <= now;
    if (!expired && eligibleForPlayer(event, state)) return false;
    const report: EventReport = { id: `${event.id}_${state.ceoEventOpenedAt}`, eventId: event.id,
      title: event.title, kind: eventKind(event), choice: expired ? 'Offer passed' : 'Circumstances changed', outcome: 'passed',
      at: expired ? state.ceoEventExpiresAt : now, effects: [] };
    set({ activeCeoEvent: null, ceoEventOpenedAt: 0, ceoEventExpiresAt: 0, ceoEventIncomeSnapshot: 0,
      lastCeoEventTime: now, eventReports: [report, ...state.eventReports].slice(0, EVENT_HISTORY_LIMIT),
      eventCareer: { ...state.eventCareer, passed: state.eventCareer.passed + 1 },
      completedCeoEventIds: [...state.completedCeoEventIds, event.id].slice(-CEO_EVENT_RECENT_MEMORY) });
    return true;
  },

  tryFireCeoEvent: () => {
    const now = Date.now();
    if (get().expireCeoEvent(now)) return;
    const state = get();
    if (state.activeCeoEvent) {
      if (!state.ceoEventExpiresAt || state.ceoEventIncomeSnapshot <= 0) set({
        ...(!state.ceoEventExpiresAt ? { ceoEventOpenedAt: now, ceoEventExpiresAt: now + EVENT_RESPONSE_MS } : {}),
        ceoEventIncomeSnapshot: state.ceoEventIncomeSnapshot > 0 ? state.ceoEventIncomeSnapshot
          : eventIncomeQuote(toNumberSafe(state.incomePerSecond())),
      });
      return;
    }
    const secsAgo = (now - state.lastCeoEventTime) / 1000;
    if (secsAgo < CEO_EVENT_MIN_INTERVAL_SEC) return;
    const firstBrief = state.eventCareer.resolved + state.eventCareer.passed === 0 && state.completedCeoEventIds.length === 0;
    if (!firstBrief && Math.random() > CEO_EVENT_FIRE_CHANCE) return;
    let event = firstBrief ? CEO_EVENT_BY_ID.empire_debut
      : drawCeoEvent(state.completedCeoEventIds, Math.random, candidate => eligibleForPlayer(candidate, state));
    if (!event) return;

    if (event.id === 'rival_opportunist_pact') {
      const { RIVAL_CATALOG } = require('../../data/rivals');
      const opportunists = RIVAL_CATALOG.filter((r: any) => r.personality === 'opportunist');
      if (opportunists.length > 0) {
        const r = opportunists[Math.floor(Math.random() * opportunists.length)];
        event = {
          ...event,
          title: event.title.replace('{rivalName}', r.name),
          situation: event.situation.replace('{rivalName}', r.name)
        };
      }
    }

    set({ activeCeoEvent: event, ceoEventOpenedAt: now, ceoEventExpiresAt: now + EVENT_RESPONSE_MS,
      ceoEventIncomeSnapshot: eventIncomeQuote(toNumberSafe(state.incomePerSecond())) });
  },

  /**
   * Every consequence now comes from the chosen outcome's own effect list.
   * This used to be a switch over a single effect plus a stack of
   * `ev.id === 'charity_gala'`-style patches bolted on to express the costs the
   * type couldn't hold — two of which sat in an unreachable branch and silently
   * never ran. There is no per-event branching left here at all.
   */
  respondToCeoEvent: (choice, expectedEventId) => {
    if (typeof choice !== 'boolean' && choice !== 'alternate') return false;
    if (get().expireCeoEvent()) return false;
    const state = get();
    const event = state.activeCeoEvent;
    if (!event || expectedEventId && event.id !== expectedEventId) return false;
    const outcome = eventOutcome(event, choice);
    if (!outcome) return false;
    const quotedIncome = state.ceoEventIncomeSnapshot > 0
      ? state.ceoEventIncomeSnapshot : eventIncomeQuote(toNumberSafe(state.incomePerSecond()));
    if (eventChoiceBlocker(state, outcome, quotedIncome)) return false;
    const { updates, surges } = applyCeoEffects(state, outcome.effects, quotedIncome);
    const kind = eventKind(event);
    const report: EventReport = { id: `${event.id}_${state.ceoEventOpenedAt}`, eventId: event.id,
      title: event.title, kind, choice: outcome.label, outcome: 'resolved', at: Date.now(),
      effects: describeEventOutcome(outcome, quotedIncome) };
    set({ ...updates, activeCeoEvent: null, ceoEventOpenedAt: 0, ceoEventExpiresAt: 0,
      ceoEventIncomeSnapshot: 0, lastCeoEventTime: Date.now(),
      completedCeoEventIds: [...state.completedCeoEventIds, event.id].slice(-CEO_EVENT_RECENT_MEMORY),
      eventReports: [report, ...state.eventReports].slice(0, EVENT_HISTORY_LIMIT),
      eventCareer: { ...state.eventCareer, resolved: state.eventCareer.resolved + 1,
        byType: { ...state.eventCareer.byType, [kind]: state.eventCareer.byType[kind] + 1 } },
    });
    for (const surge of surges) get().addSurge(surge.mult, surge.durationMs);
    const cashDelta = outcome.effects.reduce((sum, effect) => sum + (effect.kind === 'cashMinutes' ? effect.minutes * 60 * quotedIncome : 0), 0);
    if (cashDelta !== 0) get()._logTx('event_decision', `${event.title}: ${outcome.label}`, cashDelta);
    const destination = EVENT_TYPES[kind];
    get().logChronicleEvent({ id: report.id, message: `${event.title}: ${outcome.label}`,
      glyph: destination.glyph, material: destination.material, tab: destination.tab, focus: destination.focus });
    get()._checkAchievements();
    return true;
  },
});
