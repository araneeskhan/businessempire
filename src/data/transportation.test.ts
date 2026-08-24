import {
  FLEET_CATALOG, fleetUpgradeCost, calcFleetIncome, calcFleetCost,
  UPGRADE_COUNT_EXPONENT,
} from './transportation';
import { PROPERTY_CATALOG } from './properties';

const payback = (f: { baseCost: number; baseIncome: number }) => f.baseCost / f.baseIncome;

// The taxi is a deliberate, product-directed exception to the payback curve
// below: $2/s income against its unchanged $500 cost gives it a 250s payback,
// slower than rideshare (143s) despite costing 10x less. It's the first
// purchase in the game and is meant to be a soft, low-stakes opener, not the
// best deal in the catalog. See the comment above FLEET_CATALOG.
const CURVE_FLEETS = FLEET_CATALOG.filter(f => f.id !== 'taxi');

describe('fleet income curve', () => {
  // The defect this suite exists for: payback used to be FLAT at 100–300s
  // across a 200,000x cost span, so a top-tier fleet was ~100x more
  // capital-efficient than any property and Loop 4 strictly dominated Loop 1.
  // Checked from rideshare up — the taxi is an intentional exception, see above.
  it('never repays faster as cost rises', () => {
    const byCost = [...CURVE_FLEETS].sort((a, b) => a.baseCost - b.baseCost);
    for (let i = 1; i < byCost.length; i++) {
      expect(payback(byCost[i])).toBeGreaterThanOrEqual(payback(byCost[i - 1]));
    }
  });

  it('keeps the cheapest non-taxi fleet as the payback floor', () => {
    const cheapest = [...CURVE_FLEETS].sort((a, b) => a.baseCost - b.baseCost)[0];
    for (const f of CURVE_FLEETS) {
      expect(payback(f)).toBeGreaterThanOrEqual(payback(cheapest) - 1e-9);
    }
  });

  it('spans a real range rather than sitting flat', () => {
    const p = CURVE_FLEETS.map(payback);
    expect(Math.max(...p) / Math.min(...p)).toBeGreaterThan(5);
  });

  it('payback rises within every category too', () => {
    for (const cat of ['road', 'rail', 'sea', 'air'] as const) {
      const tier = CURVE_FLEETS.filter(f => f.category === cat)
        .sort((a, b) => a.baseCost - b.baseCost);
      for (let i = 1; i < tier.length; i++) {
        expect(payback(tier[i])).toBeGreaterThanOrEqual(payback(tier[i - 1]));
      }
    }
  });

  // Transport should be a better deal than property at equal cost — it costs
  // regions, drivers and route activations to run — but an EDGE, not a
  // different game. The old top tier beat property by ~100x.
  it('does not wildly out-earn property at comparable cost', () => {
    for (const f of FLEET_CATALOG) {
      const peer = [...PROPERTY_CATALOG]
        .sort((a, b) => Math.abs(a.cost - f.baseCost) - Math.abs(b.cost - f.baseCost))[0];
      const ratio = (peer.cost / peer.baseIncome) / payback(f);
      expect(ratio).toBeLessThan(12);
    }
  });
});

describe('fleetUpgradeCost', () => {
  const f = FLEET_CATALOG.find(x => x.id === 'cargo_airline')!;

  it('equals the catalog price for a single-unit fleet', () => {
    expect(fleetUpgradeCost(f, 0, 1)).toBe(f.upgradeCosts[0]);
    expect(fleetUpgradeCost(f, 0, 0)).toBe(f.upgradeCosts[0]);
  });

  it('scales up with fleet size', () => {
    expect(fleetUpgradeCost(f, 0, 100)).toBeGreaterThan(fleetUpgradeCost(f, 0, 10));
  });

  it('is sublinear, so a big fleet keeps a modest economy of scale', () => {
    const one = fleetUpgradeCost(f, 0, 1);
    const hundred = fleetUpgradeCost(f, 0, 100);
    expect(hundred).toBeLessThan(one * 100);
    expect(UPGRADE_COUNT_EXPONENT).toBeLessThan(1);
  });

  it('returns Infinity past the last level rather than NaN', () => {
    expect(fleetUpgradeCost(f, 99, 10)).toBe(Infinity);
  });

  // ── The exploit this replaced ──────────────────────────────────────────────
  // With a FLAT cost, upgrade payback fell toward zero as the fleet grew:
  // 100 cargo_airlines repaid the full $8.5B upgrade ladder in ~35 seconds.
  it('keeps upgrade payback roughly stable as the fleet grows', () => {
    const paybackAt = (count: number) => {
      const before = calcFleetIncome(f, count, 0, false, 1, 1, 1, 1);
      const after = calcFleetIncome(f, count, 1, false, 1, 1, 1, 1);
      return fleetUpgradeCost(f, 0, count) / (after - before);
    };
    const small = paybackAt(1);
    const large = paybackAt(200);
    // Sublinear scaling means large fleets do get a discount, but a bounded
    // one — never the 100x collapse the flat cost produced.
    expect(large).toBeLessThan(small);
    expect(large).toBeGreaterThan(small / 3);
  });

  it('never lets a full upgrade ladder repay faster than buying a unit', () => {
    for (const fleet of FLEET_CATALOG) {
      const count = 100;
      const ladder = fleet.upgradeCosts
        .reduce((t, _, lvl) => t + fleetUpgradeCost(fleet, lvl, count), 0);
      const base = calcFleetIncome(fleet, count, 0, false, 1, 1, 1, 1);
      const maxed = calcFleetIncome(fleet, count, fleet.maxLevel, false, 1, 1, 1, 1);
      const upgradePayback = ladder / (maxed - base);
      expect(upgradePayback).toBeGreaterThan(payback(fleet));
    }
  });
});

describe('calcFleetCost', () => {
  it('escalates with each unit owned', () => {
    const f = FLEET_CATALOG[0];
    expect(calcFleetCost(f, 0)).toBe(f.baseCost);
    expect(calcFleetCost(f, 5)).toBeGreaterThan(calcFleetCost(f, 0));
  });
});
