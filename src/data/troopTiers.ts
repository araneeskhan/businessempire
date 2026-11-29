/**
 * Troop tiers (Phase B) — T1 → T2 → T3 per combat class, opened by the Empire HQ.
 *
 * Pure and store-free. A tier belongs to a CLASS, not to individual troops: when
 * you promote Enforcers to T2, every Enforcer you hold and every one you train
 * afterwards fights as a T2. That keeps one count per class everywhere (combat,
 * hospital, marches, saves, the World map) — a per-troop tier would need a second
 * roster dimension in every one of those.
 *
 *   stats   — attack, defense and health × `TIER_STAT_MULT` in combat;
 *   upkeep  — training a higher-tier troop costs × `TIER_TRAIN_COST_MULT`
 *             (cash, food, materials and fuel alike);
 *   price   — a one-off promotion: cash priced off the HQ upgrade that opens the
 *             tier (flat, never income), plus materials and fuel.
 *
 * Operatives (spies) have no tier: they never enter a battle composition.
 */
import { HQ_LEVELS } from './empireHQ';
import { COMBAT_CLASSES, type CombatClassId } from './troops';

export type TroopTier = 1 | 2 | 3;
export const MAX_TROOP_TIER: TroopTier = 3;

/** Empire HQ level that opens each tier. */
export const TIER_HQ_LEVEL: Record<TroopTier, number> = { 1: 1, 2: 5, 3: 8 };
export const TIER_STAT_MULT: Record<TroopTier, number> = { 1: 1, 2: 1.25, 3: 1.6 };
export const TIER_TRAIN_COST_MULT: Record<TroopTier, number> = { 1: 1, 2: 1.5, 3: 2.25 };
/** Promotion cash = this share of the HQ upgrade that opens the tier, per class. */
export const TIER_PROMOTE_COST_SHARE = 0.5;
export const TIER_PROMOTE_RESOURCES: Record<2 | 3, { materials: number; fuel: number }> = {
  2: { materials: 400, fuel: 300 },
  3: { materials: 1500, fuel: 1200 },
};

export type TroopTiers = Partial<Record<CombatClassId, TroopTier>>;

export function clampTier(t: unknown): TroopTier {
  const n = typeof t === 'number' && Number.isFinite(t) ? Math.floor(t) : 1;
  return (n >= 3 ? 3 : n <= 1 ? 1 : 2) as TroopTier;
}

/** A save's tier map, with junk keys and values dropped (T1 is stored as absent). */
export function sanitizeTroopTiers(raw: unknown): TroopTiers {
  const out: TroopTiers = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const id of COMBAT_CLASSES) {
    const t = clampTier((raw as Record<string, unknown>)[id]);
    if (t > 1) out[id] = t;
  }
  return out;
}

export function tierOf(tiers: TroopTiers | undefined, id: string): TroopTier {
  return clampTier((tiers as Record<string, unknown> | undefined)?.[id]);
}

/** Training cost multiplier for a class at its current tier (1 for spies). */
export function trainCostMultFor(tiers: TroopTiers | undefined, id: string): number {
  return TIER_TRAIN_COST_MULT[tierOf(tiers, id)];
}

/** Per-class combat stat multipliers, only for classes above T1. */
export function tierClassMult(tiers: TroopTiers | undefined): Partial<Record<CombatClassId, number>> {
  const out: Partial<Record<CombatClassId, number>> = {};
  for (const id of COMBAT_CLASSES) {
    const t = tierOf(tiers, id);
    if (t > 1) out[id] = TIER_STAT_MULT[t];
  }
  return out;
}

export interface PromotionQuote {
  to: TroopTier;
  minHQLevel: number;
  money: number;
  materials: number;
  fuel: number;
}

export function promotionQuote(current: TroopTier): PromotionQuote | null {
  if (current >= MAX_TROOP_TIER) return null;
  const to = (current + 1) as 2 | 3;
  const minHQLevel = TIER_HQ_LEVEL[to];
  const hqCost = HQ_LEVELS.find(l => l.level === minHQLevel)?.cost ?? 0;
  return { to, minHQLevel, money: Math.round(hqCost * TIER_PROMOTE_COST_SHARE), ...TIER_PROMOTE_RESOURCES[to] };
}

export type PromotionVerdict =
  | { ok: true; quote: PromotionQuote }
  | { ok: false; blocker: 'max' | 'hq' | 'unlock' | 'cash' | 'materials' | 'fuel'; quote: PromotionQuote | null };

export interface PromotionWallet { hqLevel: number; cash: number; materials: number; fuel: number; classUnlocked: boolean }

/** Whether a class can be promoted now. The store re-checks with this and never trusts the caller. */
export function canPromote(current: TroopTier, w: PromotionWallet): PromotionVerdict {
  const quote = promotionQuote(current);
  if (!quote) return { ok: false, blocker: 'max', quote: null };
  if (!w.classUnlocked) return { ok: false, blocker: 'unlock', quote };
  if (w.hqLevel < quote.minHQLevel) return { ok: false, blocker: 'hq', quote };
  if (!(w.cash >= quote.money)) return { ok: false, blocker: 'cash', quote };
  if (!(w.materials >= quote.materials)) return { ok: false, blocker: 'materials', quote };
  if (!(w.fuel >= quote.fuel)) return { ok: false, blocker: 'fuel', quote };
  return { ok: true, quote };
}
