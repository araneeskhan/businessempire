/**
 * Phase 3 — the World army is funded by the business.
 *
 * War credits and World supplies are bought with business Cash at a price set
 * by the Empire HQ level, so a bigger empire fields a bigger online army and
 * every credit has a real cost in the economy that pays for it.
 *
 * Rules (worldFunding.test.ts):
 *  · PRICES are a flat table per HQ level — never derived from income (a price
 *    that tracks income makes the army free at every size).
 *  · The caps here MIRROR supabase/world_business_funding.sql. The server is the
 *    authority; the client only refuses early so nobody pays for a grant the
 *    server would reject.
 */
import { clampHQLevel, HQ_MAX_LEVEL } from './empireHQ';

export const FUNDING_PER_COMMAND = { credits: 5_000, supplies: 200 } as const;
export const FUNDING_DAILY = { credits: 10_000, supplies: 400 } as const;
export const WORLD_TREASURY_CAP = 20_000;
export const WORLD_SUPPLY_CAP = 500;

/** Cash per war credit at each HQ level (index 0 = HQ 1). One decade per level from HQ 4. */
export const CREDIT_PRICE_BY_HQ: readonly number[] = [
  2, 5, 25, 250, 2_500, 25_000, 250_000, 2_500_000, 25_000_000, 250_000_000, 2_500_000_000, 25_000_000_000,
];
/** One supply is worth 20 credits — the same ratio field resupply uses (1,000 credits → 50 supplies). */
export const SUPPLY_CREDIT_RATIO = 20;

export function creditPrice(hqLevel: number): number { return CREDIT_PRICE_BY_HQ[clampHQLevel(hqLevel) - 1]; }

export interface FundingQuote { credits: number; supplies: number; cash: number; }

export function fundingQuote(hqLevel: number, credits: number, supplies: number): FundingQuote {
  const c = Math.max(0, Math.floor(Number.isFinite(credits) ? credits : 0));
  const s = Math.max(0, Math.floor(Number.isFinite(supplies) ? supplies : 0));
  const price = creditPrice(hqLevel);
  return { credits: c, supplies: s, cash: price * (c + s * SUPPLY_CREDIT_RATIO) };
}

/** Why this purchase cannot go through, or null. Mirrors the server's checks it can see. */
export function fundingIssue(input: {
  quote: FundingQuote; cash: number; treasury: number; escrow: number; supplies: number;
}): string | null {
  const { quote } = input;
  if (quote.credits + quote.supplies <= 0) return 'Choose an amount';
  if (quote.credits > FUNDING_PER_COMMAND.credits || quote.supplies > FUNDING_PER_COMMAND.supplies) return 'Too much in one order';
  if (input.treasury + input.escrow + quote.credits > WORLD_TREASURY_CAP) return 'The war chest is too full for that much';
  if (input.supplies + quote.supplies > WORLD_SUPPLY_CAP) return 'The supply depot is too full for that much';
  if (input.cash < quote.cash) return 'Not enough business cash';
  return null;
}

export const FUNDING_PRESETS: readonly { credits: number; supplies: number }[] = [
  { credits: 500, supplies: 0 }, { credits: 2_000, supplies: 0 }, { credits: 5_000, supplies: 0 },
  { credits: 0, supplies: 50 }, { credits: 0, supplies: 200 },
];

export { HQ_MAX_LEVEL };
