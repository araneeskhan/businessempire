import type { StateCreator } from 'zustand';
import { useWorldInbox } from '../worldStore';
import { homeClassForWorld } from '../../data/rosterIdentity';
import { WORLD_ALL_UNITS } from '../../data/world';
import { track } from '../../lib/analytics';
import { toNumberSafe } from '../../lib/num';
import {
  VALE, CHAPTERS, FINAL_CHAPTER, chapterFor, gateProgress, skimMultiplier,
  skimFraction, nextRaidAt, raidTake, deriveValeArmy, grudgeAfterElapsed,
  grudgeAfterProgress, tauntFor, raidMessage, makeMessage, pushMessage,
  type GateSnapshot, type GateProgress, type NemesisMessage,
} from '../../data/nemesis';
import { resolveBattle, NO_MODS, rngForBattle, compositionTotal, compositionPower, type BattleResult } from '../../data/combat';
import { raidCover, coveredTake } from '../../data/protection';
import { COMBAT_CLASSES } from '../../data/troops';
import { netWorth } from '../derived';
import type { GameState } from '../types';

/**
 * The arc does not open on turn one. A player who has not yet worked out what
 * a property is should not be losing income to a man they have never met — so
 * Vale stays off the board until the empire is real enough for the threat to
 * land, and the intro then reframes the $500 they already spent.
 */
export const NEMESIS_INTRO_PROPERTIES = 10;

/** How often the arc ticks. The game loop calls in more often than this. */
const TICK_MS = 15_000;

export interface NemesisSlice {
  nemesisIntroduced: boolean;
  nemesisChapter: number;
  nemesisGrudge: number;
  nemesisDefeated: boolean;
  nemesisInbox: NemesisMessage[];
  nemesisLastRaidAt: number;
  nemesisLastTickAt: number;
  /** Cleared on every chapter advance — chapter 6 needs its own win. */
  nemesisBattleWon: boolean;
  /** Monotonic, so message ids stay unique without a clock. */
  nemesisSeq: number;
  /** Lifetime, for the "he has taken X from you" line. */
  nemesisStolen: number;
  /** Snapshot of gate progress at the last tick, to detect forward movement. */
  nemesisLastGatePct: number;
  /** Guards the one-shot "objective reachable" message against re-firing each tick. */
  nemesisLastGateMetLogged: boolean;

  tickNemesis: () => void;
  nemesisGateSnapshot: () => GateSnapshot;
  nemesisGate: () => GateProgress | null;
  /** Income multiplier Vale is currently imposing. Always in (0, 1]. */
  nemesisSkimMult: () => number;
  nemesisSkimPct: () => number;
  advanceNemesisChapter: () => boolean;
  fightVale: () => BattleResult | null;
  markNemesisInboxRead: () => void;
  nemesisUnreadCount: () => number;
}

export const createNemesisSlice: StateCreator<GameState, [], [], NemesisSlice> = (set, get) => ({
  nemesisIntroduced: false,
  nemesisChapter: 1,
  nemesisGrudge: 0,
  nemesisDefeated: false,
  nemesisInbox: [],
  nemesisLastRaidAt: 0,
  nemesisLastTickAt: 0,
  nemesisBattleWon: false,
  nemesisSeq: 0,
  nemesisStolen: 0,
  nemesisLastGatePct: 0,
  nemesisLastGateMetLogged: false,

  /** Flattens the store into the plain numbers `data/nemesis.ts` understands. */
  nemesisGateSnapshot: () => {
    const s = get();
    const properties = Object.values(s.ownedProperties ?? {})
      .reduce((n, p) => n + (p?.count ?? 0), 0);
    const fleet = Object.values(s.ownedFleets ?? {})
      .reduce((n, f) => n + (f?.count ?? 0), 0);
    // One online army: the World army's troops count alongside any left at home.
    const troops = COMBAT_CLASSES.reduce((n, id) => n + (s.troops?.[id] ?? 0), 0) + (s.worldArmy?.troops ?? 0);
    return {
      properties,
      netWorth: netWorth(s),
      laundered: 0,
      infamy: s.infamy ?? 0,
      officials: (s.bribedOfficials ?? []).length,
      fleet,
      troops,
      battle: s.nemesisBattleWon ? 1 : 0,
    };
  },

  nemesisGate: () => {
    const s = get();
    const ch = chapterFor(s.nemesisChapter);
    if (!ch || s.nemesisDefeated) return null;
    return gateProgress(ch.gate, s.nemesisGateSnapshot());
  },

  nemesisSkimMult: () => {
    const s = get();
    if (!s.nemesisIntroduced) return 1;
    return skimMultiplier(s.nemesisChapter, s.nemesisGrudge, s.nemesisDefeated);
  },

  nemesisSkimPct: () => {
    const s = get();
    if (!s.nemesisIntroduced) return 0;
    return skimFraction(s.nemesisChapter, s.nemesisGrudge, s.nemesisDefeated);
  },

  nemesisUnreadCount: () => get().nemesisInbox.filter(m => !m.read).length,

  markNemesisInboxRead: () => {
    set(s => ({ nemesisInbox: s.nemesisInbox.map(m => (m.read ? m : { ...m, read: true })) }));
  },

  /**
   * One arc tick: introduce him, drift the grudge, fire taunts, run raids.
   *
   * Rate-limited internally rather than at the call site so the game loop can
   * call it every second without thinking about it, and so offline catch-up
   * (which replays a long elapsed span) cannot fire fifty raids at once — the
   * elapsed time feeds the GRUDGE, but only one raid resolves per tick.
   */
  tickNemesis: () => {
    const s = get();
    if (s.nemesisDefeated) return;

    const now = Date.now();

    // ── Introduction ────────────────────────────────────────────────────────
    if (!s.nemesisIntroduced) {
      const props = s.nemesisGateSnapshot().properties;
      if (props < NEMESIS_INTRO_PROPERTIES) return;
      const ch = CHAPTERS[0];
      set(st => ({
        nemesisIntroduced: true,
        nemesisLastTickAt: now,
        nemesisLastRaidAt: now,
        nemesisSeq: st.nemesisSeq + 1,
        nemesisInbox: pushMessage(st.nemesisInbox,
          makeMessage('chapter', now, 1, ch.entry, st.nemesisSeq + 1)),
      }));
      track('nemesis_introduced', { chapter: 1 });
      return;
    }

    if (now - s.nemesisLastTickAt < TICK_MS) return;
    const elapsed = now - s.nemesisLastTickAt;

    const gate = s.nemesisGate();
    const gatePct = gate?.pct ?? 0;
    // Forward movement on the objective is the only thing that calms him.
    const gained = Math.max(0, gatePct - s.nemesisLastGatePct);
    let grudge = grudgeAfterElapsed(s.nemesisGrudge, elapsed);
    if (gained > 0) grudge = grudgeAfterProgress(grudge, gained);

    let inbox = s.nemesisInbox;
    let seq = s.nemesisSeq;
    let stolen = s.nemesisStolen;
    let lastRaidAt = s.nemesisLastRaidAt;
    const patch: Partial<GameState> = {};

    // ── The objective just became reachable ────────────────────────────────
    const ch = chapterFor(s.nemesisChapter);
    if (ch && gate?.met && !s.nemesisLastGateMetLogged) {
      seq += 1;
      inbox = pushMessage(inbox, makeMessage('chapter', now, ch.index, ch.ready, seq));
      (patch as Record<string, unknown>).nemesisLastGateMetLogged = true;
    }

    // ── Raids ───────────────────────────────────────────────────────────────
    const due = nextRaidAt(s.nemesisChapter, lastRaidAt, s.nemesisDefeated);
    if (due !== null && now >= due) {
      const cashOnHand = toNumberSafe(s.money);
      const raw = raidTake(s.nemesisChapter, grudge, cashOnHand, s.dirtyMoney ?? 0, false);
      // Protect pillar: the standing garrison covers part of every raid (data/protection.ts).
      const troopCount = COMBAT_CLASSES.reduce((n, id) => n + (s.troops?.[id] ?? 0), 0) + (s.worldArmy?.troops ?? 0);
      const cover = raidCover(s.armyPower() + (s.worldArmy?.power ?? 0), compositionPower(deriveValeArmy(s.nemesisChapter, troopCount)));
      const cash = coveredTake(raw.cash, cover), dirty = coveredTake(raw.dirty, cover);
      const take = { cash, dirty, empty: cash <= 0 && dirty <= 0 };
      lastRaidAt = now;
      seq += 1;
      inbox = pushMessage(inbox, makeMessage('raid', now, s.nemesisChapter,
        raidMessage(take, n => `$${Math.round(n).toLocaleString()}`), seq));

      if (!take.empty) {
        // ⚠️ `legalVaultBalance` is not read here and must never be. Banking is
        // the counterplay — see rule 1 in data/nemesis.ts.
        patch.money = s.money.subtract(Math.min(take.cash, cashOnHand));
        patch.dirtyMoney = Math.max(0, (s.dirtyMoney ?? 0) - take.dirty);
        stolen += take.cash + take.dirty;
        track('nemesis_raid', { chapter: s.nemesisChapter, cash: take.cash, dirty: take.dirty, cover: Math.round(cover * 100) });
      }
    } else if (elapsed >= TICK_MS * 8) {
      // Idle taunt, only when he has been quiet for a while — the inbox should
      // feel like a person writing to you, not a log file.
      seq += 1;
      inbox = pushMessage(inbox, makeMessage('taunt', now, s.nemesisChapter,
        tauntFor(s.nemesisChapter, seq), seq));
    }

    set({
      ...patch,
      nemesisGrudge: grudge,
      nemesisLastTickAt: now,
      nemesisLastGatePct: gatePct,
      nemesisLastRaidAt: lastRaidAt,
      nemesisInbox: inbox,
      nemesisSeq: seq,
      nemesisStolen: stolen,
    } as Partial<GameState>);
  },

  /**
   * Claim the current chapter. Only legal once its gate is satisfied — for the
   * last chapter that means `fightVale()` has already been won.
   */
  advanceNemesisChapter: () => {
    const s = get();
    if (s.nemesisDefeated || !s.nemesisIntroduced) return false;
    const ch = chapterFor(s.nemesisChapter);
    if (!ch) return false;
    const gate = gateProgress(ch.gate, s.nemesisGateSnapshot());
    if (!gate.met) return false;

    const now = Date.now();
    const isFinal = ch.index >= FINAL_CHAPTER;
    const seq = s.nemesisSeq + 1;

    set(st => {
      st.logChronicleEvent({
        message: isFinal ? `Defeated Cassian Vale for good.` : `Weathered Vale's Chapter ${ch.index} raid.`,
        glyph: 'shield',
        material: 'purple',
        tab: 'Dashboard',
      });
      return {
        money: st.money.add(ch.reward.cash),
        xp: st.xp + ch.reward.xp,
        nemesisChapter: isFinal ? st.nemesisChapter : st.nemesisChapter + 1,
        nemesisDefeated: isFinal,
        // A cleared chapter resets the pressure — the arc should feel like
        // relief, then a fresh squeeze, not one unbroken grind.
        nemesisGrudge: 0,
        nemesisBattleWon: false,
        nemesisLastGatePct: 0,
        nemesisLastGateMetLogged: false,
        nemesisLastRaidAt: now,
        nemesisSeq: seq,
        nemesisStolen: st.nemesisStolen,
        nemesisInbox: pushMessage(
          st.nemesisInbox,
          makeMessage(isFinal ? 'victory' : 'chapter', now, ch.index, ch.cleared, seq),
        ),
      } as Partial<GameState>;
    });

    get()._logTx('nemesis_chapter', ch.reward.note, ch.reward.cash);
    track('nemesis_chapter_cleared', { chapter: ch.index, final: isFinal });
    return true;
  },

  /**
   * Fight him. Uses the same `resolveBattle` as every other engagement, with
   * the player attacking — Vale is dug in, so he gets the defender's edge.
   */
  fightVale: () => {
    const s = get();
    if (s.nemesisDefeated || !s.nemesisIntroduced) return null;
    const ch = chapterFor(s.nemesisChapter);
    if (!ch || ch.garrison == null) return null;

    const home = COMBAT_CLASSES.reduce((acc, id) => {
      acc[id] = s.troops?.[id] ?? 0;
      return acc;
    }, {} as Record<string, number>) as Parameters<typeof resolveBattle>[0];
    // One online army (Dec 2026): with no troops left at home, the World army's
    // ready troops fight, mapped onto their home classes. The server owns those
    // troops, so this battle cannot write casualties back to them.
    const fromWorld = compositionTotal(home) <= 0;
    const attacker = fromWorld ? worldAttacker() : home;
    if (compositionTotal(attacker) <= 0) return null;

    const playerTroops = compositionTotal(attacker);
    const defender = deriveValeArmy(ch.index, playerTroops);
    // Seeded on the chapter and the force brought, so a given attempt is
    // reproducible but a re-attempt with a rebuilt army is a genuinely new roll.
    const rng = rngForBattle(`vale-${ch.index}-${playerTroops}-${s.nemesisSeq}`);
    const result = resolveBattle(attacker, NO_MODS, defender, NO_MODS, rng);

    const now = Date.now();
    const seq = s.nemesisSeq + 1;
    const survivors = COMBAT_CLASSES.reduce((acc, id) => {
      acc[id] = result.attackerSurvivors[id] ?? 0;
      return acc;
    }, {} as Record<string, number>);

    set(st => ({
      ...(fromWorld ? {} : { troops: { ...st.troops, ...survivors } }),
      nemesisBattleWon: st.nemesisBattleWon || (result.outcome === 'attacker_win'),
      nemesisSeq: seq,
      nemesisInbox: pushMessage(st.nemesisInbox, makeMessage(
        'intel', now, ch.index,
        (result.outcome === 'attacker_win')
          ? `Your force broke his line at the ${ch.index >= FINAL_CHAPTER ? 'harbour compound' : 'siege line'}.`
          : 'His line held. What came back is being counted.',
        seq,
      )),
    } as Partial<GameState>));

    track('nemesis_battle', { chapter: ch.index, won: (result.outcome === 'attacker_win') });
    return result;
  },
});

export { VALE };

/** The World army's ready combat troops as a home-class composition (spies stay out). */
function worldAttacker() {
  const troops = useWorldInbox.getState().snapshot?.account?.troops ?? {};
  const army = COMBAT_CLASSES.reduce((acc, id) => { acc[id] = 0; return acc; }, {} as Record<string, number>);
  for (const unit of WORLD_ALL_UNITS) {
    const id = homeClassForWorld(unit) as string, n = Number((troops as Record<string, unknown>)[unit]) || 0;
    if (n > 0 && id in army) army[id] += Math.floor(n);
  }
  return army as Parameters<typeof resolveBattle>[0];
}
