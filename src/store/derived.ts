// ─────────────────────────────────────────────────────────────────────────────
// DERIVED-VALUE CACHE
//
// incomePerSecond() / netWorth() / stockPortfolioValue() / transportIncomePerSec()
// each walk the full catalogs. They were being called 15+ times a second across
// mounted screens — Portfolio alone calls them 6× per render — and every call
// recomputed from scratch.
//
// They depend on the entire state object plus wall-clock (boost, market-event
// and demand-event expiry), so the key is (state identity, short time bucket).
// Zustand allocates a new state object on every set(), so any real mutation
// busts the cache immediately; the TTL only bounds staleness from timers.
//
// Net effect: repeated calls within one render pass collapse to one walk.
// ─────────────────────────────────────────────────────────────────────────────
import { wildBonuses } from '../data/wilderness';
import { resourceRates, type ArmyResource } from '../data/armyResources';
import { leaseIncomeMultiplier } from '../data/empireOperations';
import { controlBenefits, controlIncomeMultiplier, networkTroops } from '../data/controlNetwork';
import type { GameState } from './types';
import { districtForProperty, districtIncomeMultiplier } from '../data/livingDistricts';
import { Decimal, D, toNumberSafe } from '../lib/num';
import {
  PROPERTY_CATALOG, PREMIUM_MEGA_TIERS, PREMIUM_HIGH_TIERS,
  getPropertyMilestoneMultiplier, getMaintenanceRate, getPropertyCare, getPropertyCampaign, propertyConditionMultiplier,
  type OwnedProperty, type PropertyTier,
} from '../data/properties';
import { GLOBAL_UPGRADES } from '../data/globalUpgrades';
import { SUB_BUSINESS_CATALOG, getSubBusinessBaseGrossPerSecond } from '../data/subBusinesses';
import { SYNERGIES } from '../data/synergies';
import { ADVISOR_CATALOG } from '../data/advisors';
import { RESEARCH_CATALOG, ECONOMIC_PHASES, type EconomicPhase } from '../data/research';
import { operatingFleetCount, routeIsOperational } from '../data/transportOperations';
import { researchStrength, researchMultiplier } from '../data/researchProgress';
import { PRESTIGE_UPGRADES } from '../data/prestigeUpgrades';
import { REGION_CATALOG } from '../data/regions';
import type { ActiveContract } from '../data/contracts';
import {
  FLEET_CATALOG, ROUTE_CATALOG, TRANSPORT_DRIVERS, TRANSPORT_UPGRADES, FLEET_SUB_UPGRADES, calcFleetIncome,
} from '../data/transportation';
import { TROOP_CATALOG, TROOP_BY_ID, COMBAT_CLASSES } from '../data/troops';
import { researchTargetTotal } from '../data/militaryResearch';
import { skimMultiplier } from '../data/nemesis';
import { garnishMultiplier } from '../data/tax';
import { outstandingDebt } from '../data/loans';
import { turboMultiplier } from '../data/adBoosts';

const DERIVED_TTL_MS = 200;

/**
 * Combined income multiplier from every running contract.
 *
 * One shared helper on purpose. Property income and fleet income used to
 * compute this separately, and the fleet copy applied a contract's boost to
 * EVERY category regardless of which one it named — so a card reading
 * "+25% sea fleet income" quietly boosted road, rail and air too. There is now
 * exactly one rule ("+X% on all income"), stated in one place, so the card and
 * the maths cannot disagree again.
 */
export function contractIncomeMult(state: GameState): number {
  return (state.activeContracts ?? []).reduce(
    (m: number, ac: ActiveContract) => m * (ac.incomeBoost || 1), 1,
  );
}

function memoDerived<T>(compute: (state: GameState) => T): (state: GameState) => T {
  let keyState: GameState | null = null;
  let keyAt = 0;
  let value: T;
  return (state: GameState): T => {
    const now = Date.now();
    if (state === keyState && now - keyAt < DERIVED_TTL_MS) return value;
    value = compute(state);
    keyState = state;
    keyAt = now;
    return value;
  };
}

function _computeIncomePerSecond(state: GameState): Decimal {
    const {
      ownedProperties, ownedSubBusinesses, marketEvent, purchasedUpgrades,
      prestigeMultiplier, enterprises, hiredAdvisors, completedResearch, activeBoosts,
      economicPhase, reputation, unlockedRegions, purchasedPrestigeUpgrades, heat,
    } = state;
    const _boostNow = Date.now();

    // ── Advisor bonuses ────────────────────────────────────────────────────
    const advisorIncomeMult = hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc * (a?.incomeMult ?? 1);
    }, 1);
    const advisorSubMult = hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc * (a?.subIncomeMult ?? 1);
    }, 1);
    const advisorEventShield = hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc + (a?.eventShield ?? 0);
    }, 0);

    // ── Research bonuses (only while boost is active) ─────────────────────
    const researchIncomeMult = completedResearch.reduce((acc, id) => {
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc * researchMultiplier(r?.incomeMult, activeBoosts[id], _boostNow);
    }, 1);
    const researchSubMult = completedResearch.reduce((acc, id) => {
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc * researchMultiplier(r?.subIncomeMult, activeBoosts[id], _boostNow);
    }, 1);

    // ── Economic cycle multiplier ──────────────────────────────────────────
    const economicMult = ECONOMIC_PHASES[economicPhase].incomeMult;

    // ── Prestige upgrade bonuses ───────────────────────────────────────────
    const prestigeIncomeMult = purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc * (u?.incomeMult ?? 1);
    }, 1);
    const prestigeMilestoneMult = purchasedPrestigeUpgrades.reduce((acc, id) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return acc * (u?.milestoneMult ?? 1);
    }, 1);

    // supply_chain research's milestoneBoost: a flat additive bonus on top of
    // the milestone multiplier (was declared on RESEARCH_CATALOG, described in
    // the UI, and never read anywhere).
    const researchMilestoneBoost = completedResearch.reduce((acc, id) => {
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc + (r?.milestoneBoost ?? 0) * researchStrength(activeBoosts[id], _boostNow);
    }, 0);

    // ── Reputation multiplier (0→0.5x, 50→1.0x, 100→1.5x) ────────────────
    const reputationMult = 0.5 + (reputation / 100);

    // ── Global region bonus (additive sum of unlocked region multipliers) ──
    const regionBonus = 1 + unlockedRegions.reduce((sum, id) => {
      const r = REGION_CATALOG.find(x => x.id === id);
      return sum + (r?.incomeMult ?? 0);
    }, 0);

    let propertyTotal = 0;

    const { DISTRICTS, RENOVATIONS } = require('../data/properties');
    const districtSynergies = new Map<string, number>();
    if (DISTRICTS) {
      for (const d of DISTRICTS) {
        let meetsReqs = true;
        for (const [tier, req] of Object.entries(d.requiredProperties)) {
          if (!ownedProperties[tier] || ownedProperties[tier].count < (req as number)) {
            meetsReqs = false;
            break;
          }
        }
        if (meetsReqs) {
          for (const tier of Object.keys(d.requiredProperties)) {
            districtSynergies.set(tier, Math.max(districtSynergies.get(tier) || 0, d.synergyBonusPct));
          }
        }
      }
    }

    const megaBuffs = (state as any).getMegaProjectBuffs ? (state as any).getMegaProjectBuffs() : null;
    const industryBuffs = (state as any).getDomesticIndustryBuffs ? (state as any).getDomesticIndustryBuffs() : null;
    const activeWaivers = (state as any).activeWaivers || [];
    const activeAdCampaigns = (state as any).activeAdCampaigns || {};
    const propertyNow = Date.now();
    let baseMaintDiscount = megaBuffs?.propertyMaintenanceDiscountPct || 0;
    if (activeWaivers.includes('green_subsidy')) baseMaintDiscount += 0.15;

    for (const [id, owned] of Object.entries(ownedProperties) as [string, OwnedProperty][]) {
      const def = PROPERTY_CATALOG.find(p => p.id === id);
      if (!def) continue;
      // Premium tiers scale far more slowly per upgrade to prevent runaway income
      const upgBase = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.01 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.02 : 1.04;
      const upgradeMultiplier = Math.pow(upgBase, owned.upgradeLevel);
      const managerBonus = owned.hasManager ? 1.25 : 1;
      // Cap milestone bonus for premium tiers so buying 100+ doesn't explode income
      const milestoneBonus = getPropertyMilestoneMultiplier(def, owned.count) * prestigeMilestoneMult + researchMilestoneBoost;
      let grossIncome = def.baseIncome * owned.count * upgradeMultiplier * managerBonus * milestoneBonus;
      // Deduct maintenance from gross property income
      const rawMaintenanceRate = getMaintenanceRate(def.tier as PropertyTier, owned.count);
      const maintenanceRate = rawMaintenanceRate * (1 - baseMaintDiscount);

      // The campaign's declared goal determines its timed return.
      if (activeAdCampaigns[id] && activeAdCampaigns[id] > propertyNow) {
        grossIncome *= getPropertyCampaign(owned.campaignGoal).incomeMultiplier;
      }

      if (megaBuffs?.commercialIncomeBonusPct && (def.tier === 'office' || def.tier === 'mall' || def.tier === 'skyscraper' || def.tier === 'hotel')) {
        grossIncome *= (1 + megaBuffs.commercialIncomeBonusPct);
      }
      if (megaBuffs?.residentialIncomeBonusPct && def.tier === 'apartment') {
        grossIncome *= (1 + megaBuffs.residentialIncomeBonusPct);
      }
      if (industryBuffs?.officeBonus && (def.tier === 'office' || def.tier === 'skyscraper')) {
        grossIncome *= (1 + industryBuffs.officeBonus);
      }
      if (industryBuffs?.retailBonus && def.tier === 'mall') {
        grossIncome *= (1 + industryBuffs.retailBonus);
      }
      
      // 1. Condition penalty (up to -30% income when condition is 0)
      const conditionMult = propertyConditionMultiplier(owned.condition);
      const careCostMult = 1 - getPropertyCare(owned.carePolicy).incomeCostRate;
      
      // 2. Renovation bonuses
      let renBonus = 0;
      if (owned.renovationIds && RENOVATIONS) {
        for (const rid of owned.renovationIds) {
          const renDef = RENOVATIONS.find((r: any) => r.id === rid);
          if (renDef) renBonus += renDef.incomeBonusPct;
        }
      }
      
      // 3. District Synergies
      const synergy = districtSynergies.get(def.tier) || 0;
      
      const districtId = districtForProperty(id);
      const districtMult = (districtId ? districtIncomeMultiplier(state.livingDistricts?.[districtId]) : 1)
        * controlIncomeMultiplier(state.controlSites ?? {}, districtId, propertyNow);
      let income = grossIncome * (1 - maintenanceRate) * conditionMult * careCostMult * (1 + renBonus + synergy) * districtMult
        * leaseIncomeMultiplier(state.tenantLeases?.[id], owned, propertyNow);

      if (enterprises.includes(id)) income *= 2;

      if (marketEvent && Date.now() < marketEvent.expiresAt) {
        const ev = marketEvent.def;
        const isNegative = !ev.isPositive;
        if (ev.targetTier === 'all' || ev.targetTier === def.tier) {
          // Shield reduces severity of negative events
          const effectiveMult = isNegative
            ? 1 - (1 - ev.multiplier) * (1 - Math.min(advisorEventShield, 0.90))
            : ev.multiplier;
          income *= effectiveMult;
        }
      }
      propertyTotal += income;
    }

    let subTotal = 0;
    for (const [id, owned] of Object.entries(ownedSubBusinesses)) {
      const def = SUB_BUSINESS_CATALOG.find(s => s.id === id);
      if (!def) continue;
      // Scale with the parent property the same way its own income does
      // (owned count + milestone bonus) so a sub-business stays relevant as
      // you grow that property line, instead of flatlining at max level.
      const parentOwned = ownedProperties[def.propertyId];
      const parentCount = parentOwned?.count ?? 1;
      const parentTier  = PROPERTY_CATALOG.find(p => p.id === def.propertyId)?.tier;
      subTotal += getSubBusinessBaseGrossPerSecond(def, owned.level, parentCount, parentTier);
    }

    const globalMult = GLOBAL_UPGRADES
      .filter(u => purchasedUpgrades.includes(u.id))
      .reduce((acc, u) => acc * u.multiplier, 1) + (industryBuffs?.allRevenueBonus || 0);

    const now = Date.now();
    const { activeSynergies: activeSynMap } = state;
    const rawSynergyMult = SYNERGIES.reduce((acc, syn) => {
      const boosted = (activeSynMap[syn.id] ?? 0) > now;
      return boosted ? acc * syn.incomeMultiplier : acc;
    }, 1);
    const synergyMult = Math.min(rawSynergyMult, 2.5);
    const { activeSurges, incomeSurgeMult, incomeSurgeExpiry } = state;
    // Take the highest active surge multiplier (multiple surges don't stack additively)
    let surgeMult = activeSurges.reduce((best, s) => s.expiresAt > now ? Math.max(best, s.mult) : best, 1);
    // Backwards-compat: also check the legacy single-surge field from old saves
    if (incomeSurgeExpiry > now && incomeSurgeMult > surgeMult) surgeMult = incomeSurgeMult;

    // Heat penalty: police scrutiny above 20 heat erodes legitimate income.
    // At heat 20 = 0% penalty, heat 100 = -25% penalty (linear).
    const heatPenalty = 1 - Math.max(0, (heat - 20) / 80) * 0.25;

    // Authority investigation freezes all property income
    const { authorityInvestigationEndsAt } = state;
    const investigationActive = authorityInvestigationEndsAt > now;
    const effectivePropertyTotal = investigationActive ? 0 : propertyTotal;

    const propertyAndSubTotal = (
      effectivePropertyTotal * advisorIncomeMult * researchIncomeMult * globalMult * prestigeMultiplier * prestigeIncomeMult * synergyMult * economicMult
      + subTotal * advisorSubMult * researchSubMult * globalMult * prestigeMultiplier * prestigeIncomeMult * economicMult
    ) * regionBonus * reputationMult * surgeMult * heatPenalty;

    // Include transport income in the total IPS display. `transportIncomePerSec`
    // applies the SAME contract multiplier internally, so the total factors
    // cleanly as (property + transport) × contractIncomeMult — which is what
    // lets `contractMetrics` divide the boost back out exactly.
    const transportIPS = (state as any).transportIncomePerSec() as number;

    // ── Vale's skim ────────────────────────────────────────────────────────
    // Applied LAST, to the whole figure, so it reads on screen exactly as the
    // fiction describes it: a cut off the top of everything you earn. It is a
    // multiplier in (0, 1] and it is capped at MAX_SKIM — an uncapped or
    // additive drain could take income to zero and soft-lock a run, at which
    // point the only exit is an arc the player can no longer afford to
    // progress. See the two rules in data/nemesis.ts.
    // ── The tax garnishment ────────────────────────────────────────────────
    // Applied alongside the skim, for the same reason and with the same shape:
    // a capped multiplier on the whole figure, so what the Dashboard prints is
    // what actually lands in the balance. A garnish applied only where income
    // is credited would be a downside the game never shows — precisely the
    // defect `data/ledger.ts` was built to fix. See `data/tax.ts`.
    // ── The 2× turbo boost ─────────────────────────────────────────────────
    // ⚠️ Its own field, NOT an `addSurge` call. Surges stack by MAX, so routing
    // turbo through them would let a live CEO surge silently swallow the thing
    // the player just watched a video for — and vice versa, which is worse,
    // because they would have spent a video on nothing. These multiply
    // independently, and turbo is bounded by a hard 30-minute stack ceiling in
    // `data/adBoosts.ts` rather than by how often it can be topped up.
    //
    // Applied INSIDE gross, so Vale's skim and the tax garnish still take their
    // cut of the boosted figure. A boost that also dodged the downsides would
    // be two rewards wearing one label.
    const turbo = turboMultiplier(state.turboBoostUntil ?? 0, now);

    const gross = (propertyAndSubTotal * contractIncomeMult(state) + transportIPS) * turbo;
    return D(gross * nemesisSkim(state) * garnishMultiplier(state.taxArrears ?? 0));
}

/**
 * Tolerant of saves written before the nemesis existed — a pre-v9 save has no
 * nemesis fields at all, and income must not become NaN while the migration
 * is still in flight.
 */
function nemesisSkim(state: GameState): number {
  if (!state.nemesisIntroduced) return 1;
  return skimMultiplier(state.nemesisChapter ?? 1, state.nemesisGrudge ?? 0, !!state.nemesisDefeated);
}

function _computeStockPortfolioValue(state: GameState): number {
    const { stockPrices, stockHoldings } = state;
    return Object.entries(stockHoldings).reduce((sum, [id, shares]) => {
      const p = stockPrices[id];
      return sum + (p ? p.price * shares : 0);
    }, 0);
}

/**
 * Everything the player owns, valued in cash.
 *
 * ⚠️ `legalVaultBalance` is load-bearing here, not an optional extra. The
 * vault holds the player's OWN money 1:1 — depositing moves it out of
 * `money`, nothing else changes. Omitting it meant banking $50M destroyed
 * $50M of net worth on the spot, and since the leaderboard ranks on exactly
 * this number, using the vault tanked your rank. The vault's whole purpose is
 * to shelter cash from army raids (armySlice never loots it, by design), so
 * the game was punishing players for using a mechanic it explicitly tells
 * them to use.
 *
 * Fleet counts at purchase cost for the same reason properties do — both are
 * bought assets, and treating one as wealth and the other as nothing made a
 * logistics-heavy empire read as poorer than an identical property-heavy one.
 * Fleet uses `baseCost` (the unit price) rather than the escalating
 * `costMult` ladder, matching how properties use their flat `cost`.
 *
 * `dirtyMoney` is deliberately EXCLUDED: it isn't spendable until laundered,
 * so counting it at face value would let the crime loop inflate net worth
 * with money the player cannot actually use.
 */
/**
 * Every asset class that counts toward net worth, kept as NAMED buckets.
 *
 * The Dashboard's allocation pills used to derive "Props" as the REMAINDER
 * (`netWorth − cash − stocks`), so the moment netWorth learned about the legal
 * vault and the fleet, both silently rendered as property value: a player with
 * zero properties and $12M banked saw "Props 100%" directly above a
 * "Properties: 0" tile. Naming the buckets here — and defining `netWorth` as
 * exactly their sum — means a display can never again disagree with the total,
 * and a future asset class has one obvious place to be added.
 */
export interface NetWorthParts {
  cash: number;
  vault: number;
  properties: number;
  fleet: number;
  stocks: number;
  collectibles: number;
  /** Sum of the asset buckets above. */
  assets: number;
  /** Outstanding loans. Net worth is assets MINUS debt, or borrowing inflates it. */
  debt: number;
  total: number;
}

interface CachedNonCashAssets {
  ownedPropertiesRef: any;
  ownedFleetsRef: any;
  stockHoldingsRef: any;
  stockPricesRef: any;
  incorporatedHavensRef: any;
  ownedCollectiblesRef: any;
  vaultBalance: number;
  properties: number;
  fleet: number;
  stocks: number;
  vault: number;
  collectibles: number;
  nonCashTotal: number;
}

let _assetCache: CachedNonCashAssets | null = null;

function _computeNetWorthParts(state: GameState): NetWorthParts {
  const { money, ownedProperties, ownedFleets, stockHoldings, stockPrices, legalVaultBalance, incorporatedHavens, ownedCollectibles } = state;
  const offshoreVaultTotal = Object.values(incorporatedHavens ?? {}).reduce((sum, h) => sum + (h?.vaultBalance || 0), 0);
  const vaultVal = Math.max(0, legalVaultBalance ?? 0) + offshoreVaultTotal;

  if (
    !_assetCache ||
    _assetCache.ownedPropertiesRef !== ownedProperties ||
    _assetCache.ownedFleetsRef !== ownedFleets ||
    _assetCache.stockHoldingsRef !== stockHoldings ||
    _assetCache.stockPricesRef !== stockPrices ||
    _assetCache.incorporatedHavensRef !== incorporatedHavens ||
    _assetCache.ownedCollectiblesRef !== ownedCollectibles ||
    _assetCache.vaultBalance !== vaultVal
  ) {
    const properties = Object.entries(ownedProperties ?? {}).reduce((sum, [id, owned]) => {
      const def = PROPERTY_CATALOG.find(p => p.id === id);
      return sum + (def ? def.cost * owned.count : 0);
    }, 0);

    let fleet = 0;
    for (const [fleetId, rawEntry] of Object.entries(ownedFleets ?? {})) {
      const entry = rawEntry as { count: number };
      if (!entry || entry.count < 1) continue;
      const def = FLEET_CATALOG.find(f => f.id === fleetId);
      if (def) fleet += def.baseCost * entry.count;
    }

    const stocks = state.stockPortfolioValue();
    const vault  = vaultVal;
    const collectibles = Object.values(ownedCollectibles ?? {}).reduce((sum, item) => sum + (item?.currentAppraisal || 0), 0);
    const nonCashTotal = vault + properties + fleet + stocks + collectibles;

    _assetCache = {
      ownedPropertiesRef: ownedProperties,
      ownedFleetsRef: ownedFleets,
      stockHoldingsRef: stockHoldings,
      stockPricesRef: stockPrices,
      incorporatedHavensRef: incorporatedHavens,
      ownedCollectiblesRef: ownedCollectibles,
      vaultBalance: vaultVal,
      properties,
      fleet,
      stocks,
      vault,
      collectibles,
      nonCashTotal,
    };
  }

  const cash = toNumberSafe(money);
  const assets = cash + _assetCache.nonCashTotal;
  const debt = outstandingDebt(state.loans);
  return {
    cash,
    vault: _assetCache.vault,
    properties: _assetCache.properties,
    fleet: _assetCache.fleet,
    stocks: _assetCache.stocks,
    collectibles: _assetCache.collectibles,
    assets,
    debt,
    total: assets - debt,
  };
}

function _computeTransportIncomePerSec(state: GameState): number {
    if ((state as any).fuelReserve <= 0) return 0;

    const activeRoutes    = (state.activeRoutes ?? []).filter(id => { const route = ROUTE_CATALOG.find(r => r.id === id); return route && routeIsOperational(route, state); });
    const hiredDrivers    = state.hiredTransportDrivers ?? [];
    const upgrades        = state.transportUpgrades ?? [];
    const demandEvent     = state.activeDemandEvent;
    const now             = Date.now();
    const demandActive    = demandEvent && demandEvent.expiresAt > now;

    // ── Transport-specific upgrade multipliers ─────────────────────────────
    const globalIncomeMult = upgrades.reduce((m: number, id: string) => {
      const u = TRANSPORT_UPGRADES.find(x => x.id === id);
      return u?.effect === 'global_income' && u.id !== 'gps_fleet' ? m * u.value : m;
    }, 1);
    const roadOnlyMult    = upgrades.includes('gps_fleet') ? 1.20 : 1;
    const routeBonusMult  = upgrades.includes('route_ai') ? 1.25 : 1;
    const driverBonusMult = upgrades.includes('driver_academy') ? 1.20 : 1;
    const networkMult     = 1 + activeRoutes.length * 0.10;

    // ── Advisor & Industry fleet bonuses ──────────────────────────────────────
    const advisorFleetMult = state.hiredAdvisors.reduce((m: number, id: string) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return a?.fleetIncomeMult ? m * a.fleetIncomeMult : m;
    }, 1);

    const industryBuffs = (state as any).getDomesticIndustryBuffs ? (state as any).getDomesticIndustryBuffs() : null;
    const industryFleetMult = 1 + (industryBuffs?.fleetRevenueBonus || 0);

    // ── Research fleet bonuses (only while boost active) ──────────────────────
    const _boostNow = Date.now();
    const researchFleetMult = state.completedResearch.reduce((m: number, id: string) => {
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return m * researchMultiplier(r?.fleetIncomeMult, state.activeBoosts[id], _boostNow);
    }, 1);

    // ── Synergy fleet multiplier ───────────────────────────────────────────
    const rawSynergyFleetMult = SYNERGIES.reduce((m: number, syn) => {
      if ((state.activeSynergies[syn.id] ?? 0) <= now) return m;
      return syn.fleetMultiplier ? m * syn.fleetMultiplier : m;
    }, 1);
    const synergyFleetMult = Math.min(rawSynergyFleetMult, 2.5);

    // ── Global economy multipliers (same as incomePerSecond) ───────────────
    const economicMult      = ECONOMIC_PHASES[state.economicPhase as EconomicPhase].incomeMult;
    const reputationMult    = 0.5 + (state.reputation / 100);
    const regionBonus       = 1 + state.unlockedRegions.reduce((sum: number, id: string) => {
      const r = REGION_CATALOG.find(x => x.id === id);
      return sum + (r?.incomeMult ?? 0);
    }, 0);
    const prestigeMultiplier    = state.prestigeMultiplier ?? 1;
    const prestigeIncomeMult    = state.purchasedPrestigeUpgrades.reduce((m: number, id: string) => {
      const u = PRESTIGE_UPGRADES.find(x => x.id === id);
      return m * (u?.incomeMult ?? 1);
    }, 1);
    let surgeMult = (state.activeSurges ?? []).reduce((best: number, s: any) =>
      s.expiresAt > now ? Math.max(best, s.mult) : best, 1);
    if ((state.incomeSurgeExpiry ?? 0) > now && (state.incomeSurgeMult ?? 1) > surgeMult)
      surgeMult = state.incomeSurgeMult;
    const heatPenalty = 1 - Math.max(0, ((state.heat ?? 0) - 20) / 80) * 0.25;

    // ── Per-fleet base income ──────────────────────────────────────────────
    type FleetEntry = { count: number; level: number };
    let total = 0;
    for (const [fleetId, rawEntry] of Object.entries(state.ownedFleets)) {
      const entry = rawEntry as FleetEntry;
      if (!entry || entry.count < 1) continue;
      const def = FLEET_CATALOG.find(f => f.id === fleetId);
      if (!def) continue;

      const availableCount = operatingFleetCount(state, fleetId);
      if (!availableCount) continue;

      let bestDriver: (typeof TRANSPORT_DRIVERS)[number] | null = null;
      for (const did of hiredDrivers as string[]) {
        const d = TRANSPORT_DRIVERS.find(x => x.id === did);
        if (!d || d.specialty !== def.category) continue;
        if (!bestDriver || d.incomeMult > bestDriver.incomeMult) bestDriver = d;
      }
      const driverMult = bestDriver
        ? (bestDriver.incomeMult - 1) * driverBonusMult + 1
        : 1;

      const routeMult = activeRoutes.reduce((m: number, rid: string) => {
        const r = ROUTE_CATALOG.find(x => x.id === rid);
        if (!r) return m;
        const marketShare = (state.routeMarketShare && state.routeMarketShare[rid]) ? state.routeMarketShare[rid] / 100 : 1;
        if (r.fleetCategory === def.category || r.fleetCategory === 'all')
          return m * (1 + (r.fleetMult - 1) * routeBonusMult) * marketShare;
        return m;
      }, 1);

      const demandMult = demandActive && (demandEvent!.category === def.category || demandEvent!.category === 'all')
        ? demandEvent!.mult : 1;

      const categoryMult = def.category === 'road' ? roadOnlyMult : 1;
      const subUpgradeMult = (state.fleetSubUpgrades?.[fleetId] ?? []).reduce((m: number, uid: string) => {
        const su = FLEET_SUB_UPGRADES.find(x => x.id === uid);
        return su ? m * su.incomeMult : m;
      }, 1);

      total += calcFleetIncome(
        def, availableCount, entry.level, !!bestDriver,
        driverMult, routeMult,
        globalIncomeMult * categoryMult * networkMult * subUpgradeMult,
        demandMult,
      );
    }

    // Flat route income bonuses
    const flatTotal = activeRoutes.reduce((s: number, rid: string) => {
      const r = ROUTE_CATALOG.find(x => x.id === rid);
      const marketShare = (state.routeMarketShare && state.routeMarketShare[rid]) ? state.routeMarketShare[rid] / 100 : 1;
      return s + ((r?.flatIncomeBonus ?? 0) * marketShare);
    }, 0);

    // Apply hubs
    const builtHubs = state.builtHubs || [];
    let hubsMult = 1;
    if (builtHubs.length > 0) {
      const { TRANSPORT_HUBS } = require('../data/transportation');
      for (const hid of builtHubs) {
        const hubDef = TRANSPORT_HUBS?.find((h: any) => h.id === hid);
        if (hubDef) hubsMult += hubDef.globalIncomeMult;
      }
    }

    // Apply all global multipliers to fleet income (flat bonuses excluded from
    // the per-fleet multiplier stack, but NOT from the contract boost — a
    // contract that promises "+16% all income" has to mean all of it, and
    // exempting flat route bonuses would also break the exact factoring that
    // `contractMetrics` relies on to recover base income).
    const gluRep = (state as any).factionReputation?.['glu'] || 0;
    const gluRepMult = 1 + (gluRep * 0.005); // Up to +50% transport rev

    return ((total * advisorFleetMult * researchFleetMult * synergyFleetMult * industryFleetMult
      * economicMult * reputationMult * regionBonus
      * prestigeMultiplier * prestigeIncomeMult
      * surgeMult * heatPenalty * gluRepMult * hubsMult)
      + flatTotal) * contractIncomeMult(state);
}

// ─────────────────────────────────────────────────────────────────────────────
// ARMY DERIVED VALUES
//
// suppliesPerSec walks the whole property + fleet catalog, and armyPower walks
// the troop roster — both are read every render by the Army screen and the
// Dashboard stat, so they get the same memoisation treatment as income.
//
// Design note: supplies come from PROPERTIES and FLEET, not from a standalone
// building. That's deliberate — it makes the army depend on the economic loops
// rather than sitting beside them, so expanding the empire is what lets the
// army grow.
// ─────────────────────────────────────────────────────────────────────────────

/** Supplies per second, per owned property, by tier. */
const TIER_SUPPLY_RATE: Record<PropertyTier, number> = {
  apartment: 0.02, office: 0.05, mall: 0.12, skyscraper: 0.30,
  hotel: 0.55, casino: 0.90, airport: 1.60, space_station: 3.00,
  megayacht: 1.10, private_island: 2.20, oil_empire: 4.00, tech_megacorp: 6.00,
};

/** Supplies per second, per owned fleet unit, by category. */
const FLEET_SUPPLY_RATE = 0.08;

function _computeSuppliesPerSec(state: GameState, now = Date.now()): number {
  let total = 0;

  // Keyed like income (the map key IS the property id), so an entry saved
  // without its own `id` field still feeds the army instead of silently 0.
  for (const [key, owned] of Object.entries(state.ownedProperties ?? {})) {
    const o = owned as OwnedProperty;
    if (!o || o.count < 1) continue;
    const def = PROPERTY_CATALOG.find(p => p.id === (o.id ?? key));
    if (!def) continue;
    total += (TIER_SUPPLY_RATE[def.tier] ?? 0.02) * o.count;
  }

  for (const rawEntry of Object.values(state.ownedFleets ?? {})) {
    const entry = rawEntry as { count: number };
    if (!entry || entry.count < 1) continue;
    total += FLEET_SUPPLY_RATE * entry.count;
  }

  const logistics = researchTargetTotal(state.militaryResearchLevels ?? {}, 'supplies');
  return total * (1 + logistics + wildBonuses(state.wildTiles).food) * controlBenefits(state.controlSites ?? {}, now).supply;
}

/**
 * Materials and fuel per second (data/armyResources.ts). Same owned-assets basis
 * and the same Logistics research / control-site multiplier as food, so a boost
 * to the army's supply line boosts all three.
 */
export function armyResourceRatesAt(state: GameState, now = Date.now()): Record<ArmyResource, number> {
  const tierCounts: Partial<Record<PropertyTier, number>> = {};
  for (const [key, owned] of Object.entries(state.ownedProperties ?? {})) {
    const o = owned as OwnedProperty;
    if (!o || o.count < 1) continue;
    const def = PROPERTY_CATALOG.find(p => p.id === (o.id ?? key));
    if (def) tierCounts[def.tier] = (tierCounts[def.tier] ?? 0) + o.count;
  }
  let fleetUnits = 0;
  for (const rawEntry of Object.values(state.ownedFleets ?? {})) fleetUnits += Math.max(0, (rawEntry as { count: number })?.count ?? 0);
  const base = resourceRates({ tierCounts, fleetUnits });
  const research = researchTargetTotal(state.militaryResearchLevels ?? {}, 'supplies');
  const control = controlBenefits(state.controlSites ?? {}, now).supply;
  const wild = wildBonuses(state.wildTiles);
  return { materials: base.materials * (1 + research + wild.materials) * control, fuel: base.fuel * (1 + research + wild.fuel) * control };
}

/** Simulation boundaries must use their event time, not the foreground cache clock. */
export const suppliesPerSecAt = (state: GameState, now: number): number => _computeSuppliesPerSec(state, now);

function _computeArmyUpkeepPerSec(state: GameState): number {
  let total = 0;
  for (const def of TROOP_CATALOG) {
    total += (state.troops?.[def.id] ?? 0) * def.upkeepSuppliesPerSec;
  }
  return total;
}

function _computeArmyPower(state: GameState): number {
  const lv = state.militaryResearchLevels ?? {};
  const industryBuffs = state.getDomesticIndustryBuffs();
  // Same additive hero bonuses ownSideMods() applies in actual combat, so the
  // power score shown to the player matches what a real battle would use.
  const atk = 1 + researchTargetTotal(lv, 'attack')  + state.heroAttackBonus() + (industryBuffs?.armyAttackBonus || 0);
  const hp  = 1 + researchTargetTotal(lv, 'health')  + state.heroHealthBonus();
  const def = 1 + researchTargetTotal(lv, 'defense') + state.heroDefenseBonus();
  // SPD is a pure class stat — no research targets it. Forced March reduces
  // MARCH time (the map layer), not combat initiative, so it must not leak in here.
  const spd = 1;
  const rng = 1 + researchTargetTotal(lv, 'range');

  let total = 0;
  for (const d of TROOP_CATALOG) {
    const count = state.troops?.[d.id] ?? 0;
    if (count <= 0) continue;
    total += count * (
      d.attack * 2 * atk
      + d.health * 0.5 * hp
      + d.defense * 1.5 * def
      + d.speed * 0.4 * spd
      + d.range * 0.3 * rng
    );
  }
  // Troops still in the field still count toward your power.
  const marches = [state.activeMarch, ...(state.additionalMarches ?? []),
    ...(state.controlConvoys ?? []).map(c => ({ army: c.escort, attackMods: c.mods }))];
  for (const march of marches) {
    if (!march) continue;
    const locked = march.attackMods ?? { attackMult: atk, healthMult: hp, defenseMult: def, speedMult: spd, rangeMult: rng };
    for (const id of COMBAT_CLASSES) {
      const count = march.army[id] ?? 0;
      if (count <= 0) continue;
      const d = TROOP_BY_ID[id];
      total += count * (
        d.attack * 2 * locked.attackMult
        + d.health * 0.5 * locked.healthMult
        + d.defense * 1.5 * locked.defenseMult
        + d.speed * 0.4 * locked.speedMult
        + d.range * 0.3 * locked.rangeMult
      );
    }
  }
  const reserved = networkTroops(state.controlSites ?? {}, []);
  for (const id of COMBAT_CLASSES) {
    const d = TROOP_BY_ID[id];
    total += reserved[id] * (d.attack * 2 * atk + d.health * 0.5 * hp + d.defense * 1.5 * def + d.speed * 0.4 * spd + d.range * 0.3 * rng);
  }
  return Math.floor(total);
}

let _ipsCache = memoDerived(_computeIncomePerSecond);
let _spvCache = memoDerived(_computeStockPortfolioValue);
let _nwPartsCache = memoDerived(_computeNetWorthParts);
let _transportCache = memoDerived(_computeTransportIncomePerSec);
let _suppliesCache = memoDerived(_computeSuppliesPerSec);
let _upkeepCache   = memoDerived(_computeArmyUpkeepPerSec);
let _powerCache    = memoDerived(_computeArmyPower);

/** Clears every derived cache. Call after bulk state replacement (prestige, reset, cloud pull). */
export function invalidateDerivedCaches() {
  _assetCache = null;
  _ipsCache = memoDerived(_computeIncomePerSecond);
  _nwPartsCache = memoDerived(_computeNetWorthParts);
  _spvCache = memoDerived(_computeStockPortfolioValue);
  _transportCache = memoDerived(_computeTransportIncomePerSec);
  _suppliesCache = memoDerived(_computeSuppliesPerSec);
  _upkeepCache = memoDerived(_computeArmyUpkeepPerSec);
  _powerCache = memoDerived(_computeArmyPower);
}

export function incomePerSecond(state: GameState): Decimal { return _ipsCache(state); }
export function stockPortfolioValue(state: GameState): number { return _spvCache(state); }
export function netWorth(state: GameState): number { return _nwPartsCache(state).total; }
/** The same number as netWorth(), broken into the buckets that produced it. */
export function netWorthParts(state: GameState): NetWorthParts { return _nwPartsCache(state); }
export function transportIncomePerSec(state: GameState): number { return _transportCache(state); }
export function suppliesPerSec(state: GameState): number { return _suppliesCache(state); }
export function armyUpkeepPerSec(state: GameState): number { return _upkeepCache(state); }
export function armyPower(state: GameState): number { return _powerCache(state); }

/**
 * ⚠️ UNCACHED income, for HYPOTHETICAL states.
 *
 * `incomePerSecond()` memoises on `(state identity, 200ms)`, which is exactly
 * wrong for the analyst: it evaluates dozens of cloned states inside a single
 * tick, each differing from the live one by a single purchase, and it needs the
 * real answer for every one of them.
 *
 * This exists so `store/analystSelector.ts` can measure what a purchase is
 * WORTH by applying it to a clone and re-running the real formula, instead of
 * keeping a second copy of an income calculation that folds in upgrade curves,
 * manager doubling, milestone caps, maintenance, market events, advisors,
 * research, regions, reputation, the economic phase, prestige, synergies,
 * surges, heat, Vale's skim and the tax garnish. A second copy of that would be
 * wrong within a week — and wrong advice is worse than no advice.
 *
 * ⚠️ Pass a clone whose `transportIncomePerSec` is overridden. The property
 * path reads it as a METHOD, which is bound to the live store's `get()` and
 * would otherwise ignore the clone entirely.
 */
export function incomePerSecondOf(state: GameState): Decimal {
  return _computeIncomePerSecond(state);
}

/** Uncached transport income, for the same reason. Pure over `state`. */
export function transportIncomePerSecOf(state: GameState): number {
  return _computeTransportIncomePerSec(state);
}
