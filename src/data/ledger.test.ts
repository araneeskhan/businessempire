import { buildLedger, type LedgerSnapshot } from './ledger';

const base: LedgerSnapshot = {
  cash: 0, vault: 0, propertyValue: 0, propertyCount: 0,
  stockValue: 0, shareCount: 0, fleetValue: 0, fleetCount: 0,
  territoryCount: 0, territoryValue: 0, troopCount: 0, troopValue: 0,
  dirtyMoney: 0,
  operatingIncomePerSec: 0, maintenancePerSec: 0, skimPerSec: 0, taxGarnishPerSec: 0,
  advisorSalaryPerSec: 0, crewSalaryPerSec: 0, armyUpkeepPerSec: 0,
  loanOutstanding: 0, loanCount: 0, taxBill: 0, taxDueInMs: 0, taxArrears: 0,
  heat: 0, wantedLevel: 0, auditActive: false,
  nemesisGrudge: 0, nemesisActive: false, suppliesPerSec: 0,
};
const snap = (o: Partial<LedgerSnapshot> = {}): LedgerSnapshot => ({ ...base, ...o });

describe('assets', () => {
  it('always shows cash, even at zero, so the row never vanishes', () => {
    const l = buildLedger(snap());
    expect(l.assets.map(a => a.id)).toEqual(['cash']);
  });

  it('lists every asset class that is actually held', () => {
    const l = buildLedger(snap({
      cash: 100, vault: 200, propertyValue: 300, propertyCount: 3,
      stockValue: 400, fleetValue: 500, territoryValue: 600, troopValue: 700,
    }));
    expect(l.assets.map(a => a.id))
      .toEqual(['cash', 'vault', 'property', 'stocks', 'fleet', 'territory', 'army']);
    expect(l.totalAssets).toBe(2800);
  });

  it('hides empty classes so a new player is not shown seven zeroes', () => {
    const l = buildLedger(snap({ cash: 50, propertyValue: 10, propertyCount: 1 }));
    expect(l.assets.map(a => a.id)).toEqual(['cash', 'property']);
  });

  // Matches how netWorth already treats it: not spendable until laundered.
  it('keeps dirty money out of the asset total', () => {
    const l = buildLedger(snap({ cash: 100, dirtyMoney: 9_999 }));
    expect(l.totalAssets).toBe(100);
    expect(l.assets.some(a => a.id === 'dirty')).toBe(false);
    // ...but it is still surfaced, as a liability.
    expect(l.liabilities.some(x => x.id === 'dirty')).toBe(true);
  });

  it('every asset row names where to act on it', () => {
    const l = buildLedger(snap({ cash: 1, propertyValue: 1, stockValue: 1, fleetValue: 1 }));
    for (const a of l.assets) expect(a.hint.length).toBeGreaterThan(0);
  });
});

// ── The rule this file exists to protect ─────────────────────────────────────
// incomePerSecond() is ALREADY net of maintenance and Vale's skim. Subtracting
// them again shows a net figure that disagrees with the money actually landing
// in the player's balance.
describe('double-counting rule', () => {
  it('shows maintenance and skim but does NOT subtract them again', () => {
    const l = buildLedger(snap({
      operatingIncomePerSec: 100,
      maintenancePerSec: 30,
      skimPerSec: 20,
      nemesisActive: true,
    }));
    expect(l.burn.find(b => b.id === 'maintenance')!.alreadyDeducted).toBe(true);
    expect(l.burn.find(b => b.id === 'skim')!.alreadyDeducted).toBe(true);
    expect(l.liveBurnPerSec).toBe(0);
    expect(l.netPerSec).toBe(100);
  });

  // The garnishment goes into _computeIncomePerSecond exactly like the skim,
  // so it belongs in the same bucket — shown, never re-subtracted.
  it('shows the tax garnishment but does NOT subtract it again', () => {
    const l = buildLedger(snap({ operatingIncomePerSec: 70, taxGarnishPerSec: 30, taxArrears: 5_000 }));
    const g = l.burn.find(b => b.id === 'garnish')!;
    expect(g.alreadyDeducted).toBe(true);
    expect(g.severity).toBe('bad');
    expect(l.liveBurnPerSec).toBe(0);
    expect(l.netPerSec).toBe(70);
  });

  it('reports tax arrears as a liability, above the current bill', () => {
    const l = buildLedger(snap({ taxArrears: 5_000, taxBill: 1_000, taxDueInMs: 60_000 }));
    expect(l.liabilities.map(x => x.id)).toEqual(['arrears', 'tax']);
    expect(l.totalLiabilities).toBe(6_000);
    expect(l.liabilities[0].severity).toBe('bad');
  });

  it('has no garnish row when nothing is owed', () => {
    expect(buildLedger(snap({ operatingIncomePerSec: 100 })).burn.some(b => b.id === 'garnish')).toBe(false);
    expect(buildLedger(snap({ operatingIncomePerSec: 100 })).liabilities.some(l => l.id === 'arrears')).toBe(false);
  });

  it('subtracts only the live drains income has not seen', () => {
    const l = buildLedger(snap({
      operatingIncomePerSec: 100,
      maintenancePerSec: 500,   // already deducted — must not bite
      advisorSalaryPerSec: 10,
      crewSalaryPerSec: 5,
      armyUpkeepPerSec: 25,
    }));
    expect(l.liveBurnPerSec).toBe(40);
    expect(l.netPerSec).toBe(60);
  });

  it('lets net cash flow go negative — that is the warning, not a bug', () => {
    const l = buildLedger(snap({ operatingIncomePerSec: 10, armyUpkeepPerSec: 50 }));
    expect(l.netPerSec).toBe(-40);
    expect(l.risks.some(r => r.id === 'cashflow')).toBe(true);
  });

  it('omits burn rows that are zero', () => {
    expect(buildLedger(snap({ operatingIncomePerSec: 10 })).burn).toEqual([]);
  });

  it('every burn row tells the player what to do about it', () => {
    const l = buildLedger(snap({
      maintenancePerSec: 1, skimPerSec: 1, advisorSalaryPerSec: 1,
      crewSalaryPerSec: 1, armyUpkeepPerSec: 1, nemesisActive: true,
    }));
    expect(l.burn).toHaveLength(5);
    for (const b of l.burn) expect(b.hint.length).toBeGreaterThan(0);
  });
});

describe('liabilities', () => {
  it('flags an overdue tax bill harder than a pending one', () => {
    const pending = buildLedger(snap({ taxBill: 100, taxDueInMs: 60_000 }));
    const overdue = buildLedger(snap({ taxBill: 100, taxDueInMs: 0 }));
    expect(pending.liabilities.find(l => l.id === 'tax')!.severity).toBe('warn');
    expect(overdue.liabilities.find(l => l.id === 'tax')!.severity).toBe('bad');
    expect(overdue.liabilities.find(l => l.id === 'tax')!.label).toMatch(/OVERDUE/);
  });

  it('warns when loans exceed cash on hand', () => {
    expect(buildLedger(snap({ cash: 10, loanOutstanding: 500, loanCount: 1 }))
      .liabilities.find(l => l.id === 'loans')!.severity).toBe('warn');
    expect(buildLedger(snap({ cash: 5_000, loanOutstanding: 500, loanCount: 1 }))
      .liabilities.find(l => l.id === 'loans')!.severity).toBe('ok');
  });

  it('totals every liability', () => {
    const l = buildLedger(snap({
      loanOutstanding: 100, loanCount: 1, taxBill: 50, dirtyMoney: 25,
    }));
    expect(l.totalLiabilities).toBe(175);
  });

  it('is empty for a clean player', () => {
    expect(buildLedger(snap({ cash: 1e6 })).liabilities).toEqual([]);
  });
});

describe('risk', () => {
  it('always reports heat, and escalates its severity', () => {
    expect(buildLedger(snap({ heat: 0 })).risks.find(r => r.id === 'heat')!.severity).toBe('ok');
    expect(buildLedger(snap({ heat: 45 })).risks.find(r => r.id === 'heat')!.severity).toBe('warn');
    expect(buildLedger(snap({ heat: 90 })).risks.find(r => r.id === 'heat')!.severity).toBe('bad');
  });

  it('hides the wanted row entirely when clean', () => {
    expect(buildLedger(snap()).risks.some(r => r.id === 'wanted')).toBe(false);
    expect(buildLedger(snap({ wantedLevel: 3 })).risks.some(r => r.id === 'wanted')).toBe(true);
  });

  it('surfaces Vale only once he is actually in play', () => {
    expect(buildLedger(snap({ nemesisGrudge: 80 })).risks.some(r => r.id === 'vale')).toBe(false);
    expect(buildLedger(snap({ nemesisGrudge: 80, nemesisActive: true }))
      .risks.find(r => r.id === 'vale')!.severity).toBe('bad');
  });

  it('calls out a supply deficit, which silently deletes troops', () => {
    const l = buildLedger(snap({ suppliesPerSec: -5, armyUpkeepPerSec: 10 }));
    expect(l.risks.find(r => r.id === 'supplies')!.severity).toBe('bad');
    expect(l.burn.find(b => b.id === 'upkeep')!.severity).toBe('bad');
  });

  it('clamps risk levels to 0..1 regardless of input', () => {
    const l = buildLedger(snap({ heat: 9_999, wantedLevel: 99 }));
    for (const r of l.risks) {
      expect(r.level).toBeGreaterThanOrEqual(0);
      expect(r.level).toBeLessThanOrEqual(1);
    }
  });

  it('rolls up the worst severity for the tab badge', () => {
    expect(buildLedger(snap()).worstRisk).toBe('ok');
    expect(buildLedger(snap({ heat: 45 })).worstRisk).toBe('warn');
    expect(buildLedger(snap({ auditActive: true })).worstRisk).toBe('bad');
  });

  it('every risk row names the action that defuses it', () => {
    // Every risk type at once: heat, wanted, audit, vale, supplies, and
    // cashflow (upkeep with no income is what drives net negative).
    const l = buildLedger(snap({
      heat: 80, wantedLevel: 4, auditActive: true,
      nemesisActive: true, nemesisGrudge: 90, suppliesPerSec: -1,
      armyUpkeepPerSec: 10,
    }));
    expect(l.risks).toHaveLength(6);
    for (const r of l.risks) expect(r.detail.length).toBeGreaterThan(0);
  });
});

describe('robustness', () => {
  it('survives NaN and undefined without producing NaN totals', () => {
    const l = buildLedger(snap({
      cash: NaN, propertyValue: NaN, operatingIncomePerSec: NaN,
      armyUpkeepPerSec: NaN, heat: NaN,
    }));
    expect(Number.isFinite(l.totalAssets)).toBe(true);
    expect(Number.isFinite(l.netPerSec)).toBe(true);
    expect(Number.isFinite(l.liveBurnPerSec)).toBe(true);
    for (const r of l.risks) expect(Number.isFinite(r.level)).toBe(true);
  });

  it('handles a completely empty save', () => {
    const l = buildLedger({} as LedgerSnapshot);
    expect(l.totalAssets).toBe(0);
    expect(l.netPerSec).toBe(0);
    expect(l.worstRisk).toBe('ok');
  });
});
