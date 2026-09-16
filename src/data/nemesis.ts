/**
 * nemesis — Cassian Vale, the one antagonist who is actually coming for you.
 *
 * ── Why this exists, and why it is not `rivals.ts` ─────────────────────────
 * `rivals.ts` is a RACE: seven names on a leaderboard whose net worth grows on
 * their own clock. You can lose the race, but a rival has never once reached
 * into your pocket. Nothing in this game can currently hurt you.
 *
 * Vale can. He skims a slice of your income every second, and he raids your
 * on-hand cash on a timer. That is the whole point of him — he supplies the
 * downside the economy has never had, and the six-chapter arc is the path to
 * making it stop. He is one named character with a grudge, not a statistic.
 *
 * ── Pure and store-free, exactly like `combat.ts` ──────────────────────────
 * No zustand, no React, no `Date.now()` — every function takes the clock or a
 * state snapshot as an argument. That is what makes the escalation curve and
 * the loot rules unit-testable, and it is what would let a future
 * server-authoritative version run this identical file inside a Supabase edge
 * function. Keep it that way.
 *
 * ── The two hard rules ─────────────────────────────────────────────────────
 *
 * 1. **The vault is never lootable.** `legalVaultBalance` is immune, full
 *    stop — the same rule raids already follow (see the Army section of
 *    CLAUDE.md). Vale takes on-hand cash and dirty money only. The vault is
 *    the counterplay: bank it and he cannot touch it. If you add a code path
 *    here that reads the vault, you have broken the one promise the feature
 *    makes.
 *
 * 2. **The skim is capped and it is a multiplier, never a subtraction.**
 *    `MAX_SKIM` is 18%. An uncapped or additive drain can take a player's
 *    income to zero and soft-lock the run — at which point the only exit is
 *    the arc, which they now cannot afford to progress. It must always sting
 *    and never stall.
 */
import type { ArmyComposition } from './combat';

export interface NemesisDef {
  id: string;
  name: string;
  alias: string;
  emoji: string;
  color: string;
  backstory: string;
}

export const VALE: NemesisDef = {
  id: 'vale',
  name: 'Cassian Vale',
  alias: 'The Silent Partner',
  emoji: '🕴️',
  color: '#8B5CF6',
  backstory:
    'He fronted the $500 you started with. You never asked whose money it was. '
    + 'He has been reading your books ever since, and he considers every brick '
    + 'you have laid since then to be collateral on a loan you did not know you took.',
};

// ─────────────────────────────────────────────────────────────────────────────
// Escalation constants
// ─────────────────────────────────────────────────────────────────────────────

/** Hard ceiling on the income skim. See rule 2 in the header. */
export const MAX_SKIM = 0.18;
/** Hard ceiling on the share of ON-HAND cash one raid may take. */
export const MAX_CASH_TAKE = 0.12;
/** Dirty money is easier for him to move, so it bleeds faster than clean cash. */
export const MAX_DIRTY_TAKE = 0.20;
/** Grudge is 0–100. It scales pressure WITHIN a chapter. */
export const MAX_GRUDGE = 100;

// ─────────────────────────────────────────────────────────────────────────────
// Chapters
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Every gate is a requirement against a system that ALREADY EXISTS.
 *
 * That is the design constraint that makes this arc worth building: it turns
 * flat level-gating ("Crime unlocks at 10, Army at 15") into a reason. You do
 * not train 200 troops because a number said so; you train them because Vale
 * has a compound on the water and you intend to burn it down.
 */
export type GateKind =
  | 'properties'      // Loop 1 — total properties owned
  | 'netWorth'        // Loop 1/3 — net worth
  | 'laundered'       // Crime — lifetime dirty money cleaned
  | 'infamy'          // Crime — infamy level
  | 'officials'       // Crime — corrupt officials on the payroll
  | 'fleet'           // Loop 4 — vehicles owned
  | 'troops'          // Loop 5 — troops in the roster
  | 'battle';         // Loop 5 — beat him in the field

export interface ChapterGate {
  kind: GateKind;
  target: number;
  /** Shown as the objective. Keep it imperative. */
  label: string;
  /** Where the player should go to do it. */
  hint: string;
}

export interface ChapterPressure {
  /** Fraction of income Vale takes, at grudge 0. */
  skimBase: number;
  /** Additional fraction at grudge 100. */
  skimAtMaxGrudge: number;
  /** Seconds between raid attempts. 0 = he does not raid this chapter. */
  raidEverySec: number;
}

export interface ChapterDef {
  index: number;
  title: string;
  subtitle: string;
  gate: ChapterGate;
  pressure: ChapterPressure;
  /** Fired into the inbox when the chapter opens. */
  entry: string;
  /** Fired when the gate is satisfied and the confrontation unlocks. */
  ready: string;
  /** Fired when the player clears the chapter. */
  cleared: string;
  /**
   * Chapters that end in a fight name the size of the garrison he holds it
   * with. A FIXED number, not a multiple of the player's army — see
   * `deriveValeArmy` for why that distinction is load-bearing.
   */
  garrison?: number;
  reward: { cash: number; xp: number; note: string };
}

export const CHAPTERS: ChapterDef[] = [
  {
    index: 1,
    title: 'The Silent Partner',
    subtitle: 'He wants you to know he was always there.',
    gate: { kind: 'properties', target: 25, label: 'Own 25 properties', hint: 'Empire → Properties' },
    pressure: { skimBase: 0.02, skimAtMaxGrudge: 0.04, raidEverySec: 0 },
    entry:
      'You do not know me yet. That is fine — I have known you since the day you '
      + 'signed for five hundred dollars you could not repay. Build. I like watching '
      + 'a thing get valuable before I take it.',
    ready:
      'Twenty-five doors with your name on them. Good. Now there is enough of you '
      + 'to be worth collecting.',
    cleared:
      'You bought out my paper. Cute. There are other kinds of leverage.',
    reward: { cash: 25_000, xp: 400, note: 'Bought out Vale\'s stake' },
  },
  {
    index: 2,
    title: 'Skimming',
    subtitle: 'Two cents on every dollar. You will not miss it. He is counting on that.',
    gate: { kind: 'netWorth', target: 5_000_000, label: 'Reach $5M net worth', hint: 'Dashboard' },
    pressure: { skimBase: 0.04, skimAtMaxGrudge: 0.06, raidEverySec: 900 },
    entry:
      'Your books have a hole in them now. It is small. It is mine. Report it to '
      + 'anyone you like — the accountant who signs off on it also works for me.',
    ready:
      'Five million. You have finally grown into a target worth the paperwork.',
    cleared:
      'You found the hole and sealed it. I have three more. Enjoy the arithmetic.',
    reward: { cash: 400_000, xp: 900, note: 'Closed the skim' },
  },
  {
    index: 3,
    title: 'A Judge in His Pocket',
    subtitle: 'You cannot sue a man who owns the bench.',
    gate: { kind: 'officials', target: 2, label: 'Put 2 officials on your payroll', hint: 'Crime → Officials' },
    pressure: { skimBase: 0.06, skimAtMaxGrudge: 0.08, raidEverySec: 720 },
    entry:
      'I filed against you this morning. You will lose. Not because you are wrong '
      + '— because the man ruling on it has a boat, and I paid for it.',
    ready:
      'You bought judges. I taught you that. I am not sure whether to be proud or '
      + 'to double the price on mine.',
    cleared:
      'Fine. The courts are yours. I never much liked doing this politely.',
    reward: { cash: 4_000_000, xp: 1_800, note: 'Broke Vale\'s hold on the courts' },
  },
  {
    index: 4,
    title: 'The Blockade',
    subtitle: 'Nothing you own moves without passing something he owns.',
    gate: { kind: 'fleet', target: 30, label: 'Run a 30-vehicle fleet', hint: 'Empire → Transport' },
    pressure: { skimBase: 0.09, skimAtMaxGrudge: 0.05, raidEverySec: 600 },
    entry:
      'Every road out of your city has a weigh station on it. I own the scales. '
      + 'Your cargo is going to sit in the sun for a while.',
    ready:
      'Thirty trucks. You are going around me. I would have done the same.',
    cleared:
      'The roads are open. That was the last thing I could take from you quietly.',
    reward: { cash: 40_000_000, xp: 3_200, note: 'Broke the blockade' },
  },
  {
    index: 5,
    title: 'The Siege',
    subtitle: 'He is done being subtle.',
    gate: { kind: 'troops', target: 200, label: 'Field 200 troops', hint: 'Army → Barracks' },
    pressure: { skimBase: 0.12, skimAtMaxGrudge: 0.06, raidEverySec: 420 },
    entry:
      'I have people outside your buildings tonight. They are not there to talk. '
      + 'You should have kept more than accountants on the payroll.',
    ready:
      'Two hundred men. Now we are having a conversation in a language I respect.',
    cleared:
      'You broke the siege. I am at the harbour compound. Come alone or do not — '
      + 'it changes nothing about how this ends.',
    garrison: 260,
    reward: { cash: 250_000_000, xp: 6_000, note: 'Broke the siege' },
  },
  {
    index: 6,
    title: 'The Harbour Compound',
    subtitle: 'One of you keeps the city.',
    gate: { kind: 'battle', target: 1, label: 'Defeat Vale in the field', hint: 'Army → War Room' },
    pressure: { skimBase: 0.14, skimAtMaxGrudge: 0.04, raidEverySec: 300 },
    entry:
      'Harbour compound. Everything I have is standing on it. I fronted you five '
      + 'hundred dollars and you built all of this. I want you to understand that '
      + 'I am not angry. I am collecting.',
    ready: 'Come and take it.',
    cleared:
      'The compound is yours. So is the city. Nobody is skimming you any more.',
    garrison: 900,
    reward: { cash: 2_000_000_000, xp: 15_000, note: 'Ended Cassian Vale' },
  },
];

export const FINAL_CHAPTER = CHAPTERS.length;

export function chapterFor(index: number): ChapterDef | null {
  return CHAPTERS.find(c => c.index === index) ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Gates
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Everything a gate can be measured against, flattened into plain numbers.
 *
 * Passing a snapshot rather than the store is what keeps this file pure. The
 * slice is responsible for filling it; this module never learns where any of
 * it came from.
 */
export interface GateSnapshot {
  properties: number;
  netWorth: number;
  laundered: number;
  infamy: number;
  officials: number;
  fleet: number;
  troops: number;
  /** 1 once the player has beaten him in the field this chapter. */
  battle: number;
}

export interface GateProgress {
  current: number;
  target: number;
  /** 0–1, clamped. */
  pct: number;
  met: boolean;
}

export function gateProgress(gate: ChapterGate, snap: GateSnapshot): GateProgress {
  const current = snap[gate.kind] ?? 0;
  const target = Math.max(1, gate.target);
  return {
    current,
    target,
    pct: Math.min(1, Math.max(0, current / target)),
    met: current >= target,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Pressure
// ─────────────────────────────────────────────────────────────────────────────

export function clampGrudge(g: number): number {
  if (!Number.isFinite(g)) return 0;
  return Math.min(MAX_GRUDGE, Math.max(0, g));
}

/**
 * The fraction of income Vale is taking right now.
 *
 * Always ≤ MAX_SKIM, and always 0 once he is dead. Chapter sets the floor,
 * grudge scales it the rest of the way — so a player who fights back feels the
 * drain ease immediately, which is the feedback that makes hitting back read
 * as worth doing.
 */
export function skimFraction(chapterIndex: number, grudge: number, defeated: boolean): number {
  if (defeated) return 0;
  const ch = chapterFor(chapterIndex);
  if (!ch) return 0;
  const g = clampGrudge(grudge) / MAX_GRUDGE;
  const raw = ch.pressure.skimBase + ch.pressure.skimAtMaxGrudge * g;
  return Math.min(MAX_SKIM, Math.max(0, raw));
}

/** The multiplier to apply to income. Always in (0, 1]. */
export function skimMultiplier(chapterIndex: number, grudge: number, defeated: boolean): number {
  return 1 - skimFraction(chapterIndex, grudge, defeated);
}

/** When the next raid is due, or `null` if this chapter has no raids. */
export function nextRaidAt(chapterIndex: number, lastRaidAt: number, defeated: boolean): number | null {
  if (defeated) return null;
  const ch = chapterFor(chapterIndex);
  if (!ch || ch.pressure.raidEverySec <= 0) return null;
  return lastRaidAt + ch.pressure.raidEverySec * 1000;
}

export interface RaidTake {
  cash: number;
  dirty: number;
  /** True when there was nothing worth taking — used to skip the inbox spam. */
  empty: boolean;
}

/**
 * What one raid takes.
 *
 * ⚠️ Reads on-hand cash and dirty money ONLY. There is deliberately no vault
 * parameter — see rule 1 in the header. Banking is the counterplay, and a
 * player who banks everything should be able to reduce a raid to nothing.
 */
export function raidTake(
  chapterIndex: number,
  grudge: number,
  cashOnHand: number,
  dirtyMoney: number,
  defeated: boolean,
): RaidTake {
  const ch = chapterFor(chapterIndex);
  if (defeated || !ch || ch.pressure.raidEverySec <= 0) {
    return { cash: 0, dirty: 0, empty: true };
  }
  // Scale from a third of the ceiling at grudge 0 up to the full ceiling at 100,
  // so an ignored Vale hurts materially more than a harried one.
  const scale = (1 / 3) + (2 / 3) * (clampGrudge(grudge) / MAX_GRUDGE);
  const chapterWeight = ch.index / FINAL_CHAPTER;

  const cash = Math.floor(Math.max(0, cashOnHand) * MAX_CASH_TAKE * scale * chapterWeight);
  const dirty = Math.floor(Math.max(0, dirtyMoney) * MAX_DIRTY_TAKE * scale * chapterWeight);
  return { cash, dirty, empty: cash <= 0 && dirty <= 0 };
}

/**
 * Grudge drift per elapsed minute.
 *
 * Ignoring him is not neutral — it compounds. Progress on the current gate is
 * what pushes back, so the number on screen always has an action attached to
 * it. Rate is per real minute; the caller supplies elapsed time.
 */
export const GRUDGE_GAIN_PER_MIN = 0.35;
export const GRUDGE_DROP_PER_GATE_PCT = 45;

export function grudgeAfterElapsed(grudge: number, elapsedMs: number): number {
  const mins = Math.max(0, elapsedMs) / 60_000;
  return clampGrudge(grudge + GRUDGE_GAIN_PER_MIN * mins);
}

/** Progress on the chapter's objective is what actually calms him down. */
export function grudgeAfterProgress(grudge: number, gainedPct: number): number {
  return clampGrudge(grudge - GRUDGE_DROP_PER_GATE_PCT * Math.max(0, gainedPct));
}

// ─────────────────────────────────────────────────────────────────────────────
// The fight
// ─────────────────────────────────────────────────────────────────────────────

/**
 * How much of the player's own army size Vale's garrison grows by.
 *
 * ⚠️ This must stay WELL below 1, and the fixed `garrison` must do most of the
 * work. An earlier version derived his whole force as `playerTroops × 1.85`,
 * which is structurally unwinnable: he is then always exactly 85% ahead of you,
 * by definition, forever — bringing a bigger army brings him a bigger one.
 * `rivals.ts` documents this exact failure for net worth ("unbeatable for any
 * multiplier > 1"); it is the same mistake in a different currency.
 *
 * A fixed wall plus a shallow slope is what makes the arc a goal: the finale is
 * a hard target you build PAST, and it never goes stale at extreme scale.
 */
export const VALE_PLAYER_SCALE = 0.15;

/**
 * The force Vale fields, derived DETERMINISTICALLY from the chapter and the
 * player's own troop count.
 *
 * Deterministic so it cannot be re-rolled by backing out of the screen and
 * returning — the same principle as `deriveGhostArmy`.
 *
 * The composition is a deliberate counter-spread rather than a single class:
 * a mono-class defender is trivially countered once by the matrix and then
 * forever, which turns the finale into a lookup rather than a battle.
 */
export function deriveValeArmy(chapterIndex: number, playerTroops: number): ArmyComposition {
  const ch = chapterFor(chapterIndex);
  const garrison = ch?.garrison ?? 120;
  const size = Math.floor(garrison + Math.max(0, playerTroops) * VALE_PLAYER_SCALE);
  return {
      infantry: Math.floor(size * 0.30),
      ranged:   Math.floor(size * 0.20),
      raider:   Math.floor(size * 0.15),
      guard:    Math.floor(size * 0.15),
      heavy:    Math.floor(size * 0.10),
      air:      Math.floor(size * 0.10),
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Inbox
// ─────────────────────────────────────────────────────────────────────────────

export type MessageKind = 'taunt' | 'raid' | 'chapter' | 'intel' | 'victory';

export interface NemesisMessage {
  id: string;
  kind: MessageKind;
  /** Wall-clock ms. Supplied by the caller — this module never reads the clock. */
  at: number;
  chapter: number;
  body: string;
  read: boolean;
}

/**
 * Idle taunts, keyed off the chapter so his tone tracks the arc: amused early,
 * businesslike in the middle, openly hostile once troops are involved.
 */
const TAUNTS: Record<number, string[]> = {
  1: [
    'I looked at your books this morning. You are doing better than I expected. Keep going.',
    'You have not asked where the five hundred came from. That incuriosity is going to cost you.',
  ],
  2: [
    'Check your margins against last week. Do not bother checking twice — the number is correct, it is just not all yours.',
    'Two cents on the dollar is nothing. That is the point. Nobody fights a war over two cents.',
  ],
  3: [
    'Your lawyer called mine. They had a nice lunch. I paid.',
    'The filing went through. You will hear about it in about a week, from someone apologetic.',
  ],
  4: [
    'Three of your trucks are parked outside a weigh station in the rain. They will be there tomorrow too.',
    'I do not need to take your cargo. I only need it to be late.',
  ],
  5: [
    'Count the cars outside your building tonight. Then count them again in an hour.',
    'I have stopped sending accountants.',
  ],
  6: [
    'Harbour compound. I am not going anywhere.',
    'You built something worth taking. That was always the arrangement.',
  ],
};

/**
 * Pick a taunt without a clock or a random source, so the same tick always
 * produces the same line and the inbox cannot be re-rolled.
 */
export function tauntFor(chapterIndex: number, sequence: number): string {
  const pool = TAUNTS[chapterIndex] ?? TAUNTS[1];
  return pool[Math.abs(Math.floor(sequence)) % pool.length];
}

export function raidMessage(take: RaidTake, fmt: (n: number) => string): string {
  const parts: string[] = [];
  if (take.cash > 0) parts.push(`${fmt(take.cash)} in cash`);
  if (take.dirty > 0) parts.push(`${fmt(take.dirty)} in unwashed money`);
  if (parts.length === 0) {
    return 'His people came for the safe and found it empty. Banked money is money he cannot reach.';
  }
  return `His people took ${parts.join(' and ')} off the premises. The vault held.`;
}

export function makeMessage(
  kind: MessageKind, at: number, chapter: number, body: string, seq: number,
): NemesisMessage {
  return { id: `${kind}-${chapter}-${seq}`, kind, at, chapter, body, read: false };
}

/** Inbox cap. Old mail is dropped so a long save cannot grow it without bound. */
export const MAX_INBOX = 40;

export function pushMessage(inbox: NemesisMessage[], msg: NemesisMessage): NemesisMessage[] {
  if (inbox.some(m => m.id === msg.id)) return inbox;
  return [msg, ...inbox].slice(0, MAX_INBOX);
}
