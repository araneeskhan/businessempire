import type { ResearchDef } from './research';
import { ADVISOR_CATALOG } from './advisors';
import { PRESTIGE_UPGRADES } from './prestigeUpgrades';

// Completed research retains half its bonus; a refresh temporarily restores the full effect.
export function researchStrength(expiry: number | undefined, now = Date.now()): number {
  return Number.isFinite(expiry) && expiry! > now ? 1 : 0.5;
}
export function researchMultiplier(multiplier: number | undefined, expiry: number | undefined, now = Date.now()): number {
  return 1 + ((multiplier ?? 1) - 1) * researchStrength(expiry, now);
}
export function researchBenefits(def: ResearchDef, strength = 0.5): string {
  const parts: string[] = [];
  for (const [key, name] of [['incomeMult', 'income'], ['subIncomeMult', 'sub-business income'], ['stockMult', 'stock gains'], ['fleetIncomeMult', 'fleet income']] as const) {
    if (def[key]) parts.push(`+${Number(((def[key]! - 1) * strength * 100).toFixed(1))}% ${name}`);
  }
  for (const [key, name] of [['costDiscount', 'property costs'], ['upgradeDiscount', 'upgrade costs'], ['fleetCostDiscount', 'fleet costs']] as const) {
    if (def[key]) parts.push(`-${Number((def[key]! * strength * 100).toFixed(1))}% ${name}`);
  }
  if (def.milestoneBoost) parts.push(`+${Number((def.milestoneBoost * strength * 100).toFixed(1))}% milestone bonus`);
  return parts.join(' / ');
}
export function researchProjectQuote(def: ResearchDef, context: {
  completedResearch: readonly string[]; hiredAdvisors: readonly string[]; purchasedPrestigeUpgrades: readonly string[];
  industryDiscount?: number; megatechReputation?: number;
}) {
  const refresh = context.completedResearch.includes(def.id);
  const discount = Math.max(0, Math.min(0.8, context.hiredAdvisors.reduce((sum, id) => sum + (ADVISOR_CATALOG.find(a => a.id === id)?.researchDiscount ?? 0), 0)
    + (Number.isFinite(context.industryDiscount) ? Math.max(0, context.industryDiscount!) : 0)));
  const prestigeSpeed = context.purchasedPrestigeUpgrades.reduce((mult, id) => mult * (PRESTIGE_UPGRADES.find(u => u.id === id)?.researchSpeedMult ?? 1), 1);
  const factionSpeed = Math.max(0.1, 1 - (Number.isFinite(context.megatechReputation) ? Math.max(0, context.megatechReputation!) : 0) * 0.003);
  return { refresh, discount, cost: Math.floor(def.cost * (refresh ? 0.2 : 1) * (1 - discount)),
    durationMs: Math.max(1000, Math.floor(def.durationSec * 1000 * prestigeSpeed * factionSpeed * (refresh ? 0.25 : 1))) };
}
