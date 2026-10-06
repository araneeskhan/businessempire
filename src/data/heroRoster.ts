/**
 * Hero roster maths — who is carrying the army, and who should be.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The roster panel showed three totals: +N% attack, +N% defense, +N% health.
 * Nothing anywhere said which of the three equipped heroes produced them, so
 * levelling a hero moved a number the player could not attribute, and the
 * decision the screen exists for — *is this the right three?* — had to be done
 * by opening every card and comparing four-digit stat pips by hand.
 *
 * Pure and store-free, same discipline as `combat.ts`, `warRoom.ts` and
 * `ledger.ts`: state in, numbers out. `heroRoster.test.ts` is what pins the
 * one rule that is genuinely easy to get wrong — see `rosterContributions`.
 */
import {
  HERO_BY_ID, heroStatsAt, heroPowerOf, heroVeterancy,
  HERO_ATTACK_BASELINE, HERO_DEFENSE_BASELINE, HERO_HEALTH_BASELINE, HERO_BONUS_CAP,
  type HeroOwned,
} from './heroes';

export interface HeroContribution {
  id: string;
  /** Fraction of army attack this hero is personally adding. 0.03 = +3%. */
  attack: number;
  defense: number;
  health: number;
  /** Their own display power, for ranking the bench against the roster. */
  power: number;
}

/**
 * What each equipped hero personally contributes.
 *
 * ⚠️ THE SHARES MUST SUM TO THE DISPLAYED TOTAL. `heroAttackBonus()` and its
 * siblings clamp the roster total at `HERO_BONUS_CAP`, so handing back raw
 * `stat / baseline` figures would produce three numbers that add up to more
 * than the total printed directly above them — the player would read the panel
 * as broken, and they would be right. Every share is therefore scaled by the
 * same factor the cap applied, per stat, independently.
 */
export function rosterContributions(
  activeIds: string[],
  owned: Record<string, HeroOwned>,
  xp: Record<string, number> = {},
): HeroContribution[] {
  const rows = activeIds
    .map(id => {
      const def = HERO_BY_ID[id];
      const o = owned[id];
      if (!def || !o) return null;
      const stats = heroStatsAt(def, o.level, o.star);
      const veterancy = 1 + heroVeterancy(xp[id] ?? 0);
      return {
        id,
        attack: stats.attack * veterancy / HERO_ATTACK_BASELINE,
        defense: stats.defense * veterancy / HERO_DEFENSE_BASELINE,
        health: stats.health * veterancy / HERO_HEALTH_BASELINE,
        power: heroPowerOf(stats) * veterancy,
      };
    })
    .filter((r): r is HeroContribution => r !== null);

  for (const key of ['attack', 'defense', 'health'] as const) {
    const sum = rows.reduce((n, r) => n + r[key], 0);
    if (sum > HERO_BONUS_CAP && sum > 0) {
      const k = HERO_BONUS_CAP / sum;
      for (const r of rows) r[key] *= k;
    }
  }
  return rows;
}

/**
 * The equip bays, as the UI draws them: exactly `slots` entries, `null` where
 * a bay is empty.
 *
 * An empty bay must be VISIBLE. "1/3" as a chip is a fact the player has to
 * act on, and a chip is the one shape in this kit that never looks pressable —
 * so the roster read as full when two thirds of its power was switched off.
 */
export function activeBays(activeIds: string[], slots: number): (string | null)[] {
  return Array.from({ length: Math.max(0, slots) }, (_, i) => activeIds[i] ?? null);
}

/** Every owned hero ranked by their own power, strongest first. */
export function heroRanking(owned: Record<string, HeroOwned>, xp: Record<string, number> = {}): { id: string; power: number }[] {
  return Object.keys(owned ?? {})
    .filter(id => HERO_BY_ID[id])
    .map(id => {
      const o = owned[id];
      return { id, power: heroPowerOf(heroStatsAt(HERO_BY_ID[id], o.level, o.star)) * (1 + heroVeterancy(xp[id] ?? 0)) };
    })
    .sort((a, b) => b.power - a.power);
}

export interface RosterSwap {
  /** The benched hero to bring on. */
  inId: string;
  /** Who they replace — `null` when there is a free bay. */
  outId: string | null;
  /** Power the roster gains by doing it. Always > 0. */
  gain: number;
}

/**
 * The single best change available to the roster right now, or `null` when it
 * is already the strongest three the player owns.
 *
 * Only ever proposes a strict improvement: a swap that gains nothing is worse
 * than no advice, because the player will take it and learn the panel lies.
 */
export function suggestSwap(
  activeIds: string[],
  owned: Record<string, HeroOwned>,
  slots: number,
  xp: Record<string, number> = {},
): RosterSwap | null {
  const ranked = heroRanking(owned, xp);
  const active = new Set(activeIds);
  const bench = ranked.filter(r => !active.has(r.id));
  if (bench.length === 0) return null;
  const best = bench[0];

  if (activeIds.length < slots) {
    return { inId: best.id, outId: null, gain: best.power };
  }

  const onField = ranked.filter(r => active.has(r.id));
  if (onField.length === 0) return null;
  const weakest = onField[onField.length - 1];

  if (best.power <= weakest.power) return null;
  return { inId: best.id, outId: weakest.id, gain: best.power - weakest.power };
}
