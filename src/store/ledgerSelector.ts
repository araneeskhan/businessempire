/**
 * ledgerSelector — flattens the store into the plain snapshot `data/ledger.ts`
 * consumes, so the screen stays a renderer and the ledger stays pure.
 *
 * This is the only place that knows WHERE each number lives. `ledger.ts` knows
 * what the numbers MEAN, and PortfolioScreen knows how to draw them. Keeping
 * those three jobs apart is what stops the balance sheet from drifting out of
 * sync with the systems it reports on.
 */
import { PROPERTY_CATALOG } from '../data/properties';
import { FLEET_CATALOG } from '../data/transportation';
import { TERRITORY_CATALOG } from '../data/territories';
import { TROOP_CATALOG, TROOP_BY_ID, COMBAT_CLASSES } from '../data/troops';
import { ADVISOR_CATALOG } from '../data/advisors';
import { CREW_CATALOG } from '../data/crewMembers';
import { skimFraction } from '../data/nemesis';
import { garnishFromNet } from '../data/tax';
import { buildLedger, type Ledger, type LedgerSnapshot } from '../data/ledger';
import { toNumberSafe } from '../lib/num';
import type { GameState } from './types';

const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);

export function ledgerSnapshot(s: GameState): LedgerSnapshot {
  // ── Asset valuations ──────────────────────────────────────────────────────
  // Each class is valued at PURCHASE cost, matching how `netWorthParts` already
  // values properties and fleet. Using a different basis here would make the
  // balance sheet disagree with the net-worth figure on the Dashboard.
  const propertyValue = Object.entries(s.ownedProperties ?? {}).reduce((t, [id, o]) => {
    const def = PROPERTY_CATALOG.find(p => p.id === id);
    return t + (def ? def.cost * num(o?.count) : 0);
  }, 0);
  const propertyCount = Object.values(s.ownedProperties ?? {})
    .reduce((t, o) => t + num(o?.count), 0);

  const fleetValue = Object.entries(s.ownedFleets ?? {}).reduce((t, [id, f]) => {
    const def = FLEET_CATALOG.find(x => x.id === id);
    return t + (def ? def.baseCost * num((f as { count?: number })?.count) : 0);
  }, 0);
  const fleetCount = Object.values(s.ownedFleets ?? {})
    .reduce((t, f) => t + num((f as { count?: number })?.count), 0);

  const territories = s.ownedTerritories ?? [];
  const territoryValue = territories.reduce((t, id) => {
    const def = TERRITORY_CATALOG.find(x => x.id === id);
    return t + num(def?.cost);
  }, 0);

  // Troops are valued at what it cost to train them — the only basis the game
  // actually has for them.
  const troopCount = TROOP_CATALOG.reduce((t, d) => t + num(s.troops?.[d.id]), 0);
  const troopValue = TROOP_CATALOG.reduce(
    (t, d) => t + num(s.troops?.[d.id]) * num(d.trainCostMoney), 0);

  const shareCount = Object.values(s.stockHoldings ?? {})
    .reduce((t: number, n) => t + num(n), 0);

  // ── Flows ─────────────────────────────────────────────────────────────────
  // Salaries tick every 60s, so the per-second rate is the sixtieth. Showing
  // them per-second is what makes them comparable to income at a glance —
  // "$10k/month" next to "$4.2M/s" tells the player nothing.
  const advisorSalaryPerSec = (s.hiredAdvisors ?? []).reduce((t, id) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return t + num(a?.monthlySalary) / 60;
  }, 0);
  const crewSalaryPerSec = (s.hiredCrew ?? []).reduce((t, id) => {
    const c = CREW_CATALOG.find(x => x.id === id);
    return t + num(c?.weeklySalary) / 60;
  }, 0);

  const operatingIncomePerSec = toNumberSafe(s.incomePerSecond());

  // Vale's skim as an absolute rate. `operatingIncomePerSec` is already NET of
  // it, so this is a reconstruction for display: net = gross × (1 − f), hence
  // the amount taken is net × f / (1 − f).
  const f = s.nemesisIntroduced
    ? skimFraction(num(s.nemesisChapter) || 1, num(s.nemesisGrudge), !!s.nemesisDefeated)
    : 0;
  const skimPerSec = f > 0 && f < 1 ? (operatingIncomePerSec * f) / (1 - f) : 0;

  // Same reconstruction for the tax garnishment — income is already net of it.
  const taxArrears = num(s.taxArrears);
  const taxGarnishPerSec = taxArrears > 0 ? garnishFromNet(operatingIncomePerSec) : 0;

  const loans = s.loans ?? [];

  return {
    cash: toNumberSafe(s.money),
    vault: num(s.legalVaultBalance),
    propertyValue, propertyCount,
    stockValue: num(s.stockPortfolioValue?.()),
    shareCount,
    fleetValue, fleetCount,
    territoryCount: territories.length,
    territoryValue,
    troopCount, troopValue,
    dirtyMoney: num(s.dirtyMoney),

    operatingIncomePerSec,
    maintenancePerSec: num(s.maintenanceCostPerSecond?.()),
    skimPerSec,
    taxGarnishPerSec,
    advisorSalaryPerSec,
    crewSalaryPerSec,
    armyUpkeepPerSec: num(s.armyUpkeepPerSec?.()),

    loanOutstanding: loans.reduce((t, l) => t + num(l?.totalDue), 0),
    loanCount: loans.length,
    loanOverdueCount: loans.filter(l => l?.overdue).length,
    taxBill: num(s.taxBillAmount),
    taxDueInMs: num(s.taxDueAt) - Date.now(),
    taxAutoPay: s.taxAutoPay,
    taxArrears,
    legalDebt: num(s.legalDebt),
    caseLiability: num(s.activeLegalCase?.liability),
    caseExposure: num(s.caseExposure),

    heat: num(s.heat),
    wantedLevel: num(s.wantedLevel),
    auditActive: !!s.auditActive,
    nemesisGrudge: num(s.nemesisGrudge),
    nemesisActive: !!s.nemesisIntroduced && !s.nemesisDefeated,
    suppliesPerSec: num(s.suppliesPerSec?.()),
  };
}

export function selectLedger(s: GameState): Ledger {
  return buildLedger(ledgerSnapshot(s));
}
