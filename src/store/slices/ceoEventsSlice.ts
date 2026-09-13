import type { StateCreator } from 'zustand';
import {
  drawCeoEvent, CEO_EVENT_MIN_INTERVAL_SEC, CEO_EVENT_FIRE_CHANCE,
  CEO_EVENT_RECENT_MEMORY, CEO_EFFECT_BOUNDS,
  type CeoEventDef, type CeoEffect,
} from '../../data/ceoEvents';
import { Decimal, D } from '../../lib/num';
import type { GameState } from '../types';

export interface CeoEventsSlice {
  activeCeoEvent: CeoEventDef | null;
  lastCeoEventTime: number;
  /**
   * Rolling window of recently-seen event ids, capped at
   * CEO_EVENT_RECENT_MEMORY. Named "completed" for save-compatibility — the
   * field is persisted — but it is an exclusion window, not a completion log.
   */
  completedCeoEventIds: string[];
  tryFireCeoEvent: () => void;
  respondToCeoEvent: (accept: boolean) => void;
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
      default: {
        const kind: StandingKind = e.kind;
        standing[kind] += e.amount;
        standingTouched.add(kind);
      }
    }
  }

  if (moneyTouched) { updates.money = money; updates.totalEarned = totalEarned; }
  if (dirtyTouched) { updates.dirtyMoney = dirty; }

  for (const kind of standingTouched) {
    const { min, max } = CEO_EFFECT_BOUNDS[kind];
    updates[STANDING_FIELD[kind]] = Math.min(max, Math.max(min, standing[kind]));
  }

  return { updates: updates as Partial<GameState>, surges };
}

export const createCeoEventsSlice: StateCreator<GameState, [], [], CeoEventsSlice> = (set, get) => ({
  activeCeoEvent: null,
  lastCeoEventTime: 0,
  completedCeoEventIds: [],

  tryFireCeoEvent: () => {
    const state = get();
    if (state.activeCeoEvent) return; // one at a time
    const secsAgo = (Date.now() - state.lastCeoEventTime) / 1000;
    if (secsAgo < CEO_EVENT_MIN_INTERVAL_SEC) return;
    if (Math.random() > CEO_EVENT_FIRE_CHANCE) return;

    let event = drawCeoEvent(state.completedCeoEventIds);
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

    set({ activeCeoEvent: event });
  },

  /**
   * Every consequence now comes from the chosen outcome's own effect list.
   * This used to be a switch over a single effect plus a stack of
   * `ev.id === 'charity_gala'`-style patches bolted on to express the costs the
   * type couldn't hold — two of which sat in an unreachable branch and silently
   * never ran. There is no per-event branching left here at all.
   */
  respondToCeoEvent: (accept) => {
    const state = get();
    if (!state.activeCeoEvent) return;

    const ev      = state.activeCeoEvent;
    const outcome = accept ? ev.accept : ev.decline;
    const ips     = state.incomePerSecond().toNumber();

    const { updates, surges } = applyCeoEffects(state, outcome.effects, ips);

    set({
      ...updates,
      activeCeoEvent:       null,
      lastCeoEventTime:     Date.now(),
      // Bounded window — see CEO_EVENT_RECENT_MEMORY. An unbounded list used to
      // permanently retire every event until the pool ran dry and the feature
      // stopped firing for good.
      completedCeoEventIds: [...state.completedCeoEventIds, ev.id].slice(-CEO_EVENT_RECENT_MEMORY),
    } as Partial<GameState>);

    // After the patch lands, so addSurge composes with fresh state rather than
    // racing the set() above. Surges stack via MAX inside addSurge — never
    // write incomeSurgeMult directly.
    for (const s of surges) get().addSurge(s.mult, s.durationMs);
  },
});
