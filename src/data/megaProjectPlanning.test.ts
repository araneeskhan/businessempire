import { MEGA_PROJECTS_CATALOG, PROJECT_OPPOSITION, type MegaProjectState } from './megaProjects';
import { aggregateProjectBuffs, projectConstruction, projectDefinition, projectMaterialPlan, projectPerks, settleProjectOpposition } from './megaProjectPlanning';
import { boardroomTakeoverShares } from './boardrooms';
import { freightTransitMs } from './empireOperations';

const port = MEGA_PROJECTS_CATALOG.deepwater_cargo_port, start = Date.UTC(2026, 9, 3, 12);
const project = (changes: Partial<MegaProjectState> = {}): MegaProjectState => ({ id: port.id, status: 'constructing', currentStage: 0,
  stageStartedAt: start, stageDurationMs: port.stages[0].durationMs, protestStatus: 'none', protestTriggeredAtPct: 0.3, ...changes });

it('dates a delayed opposition poll at the actual trigger and freezes progress', () => {
  const settled = settleProjectOpposition(port, project(), start + 20 * 60_000);
  expect(settled.protestStartedAt).toBe(start + 13.5 * 60_000);
  const live = projectConstruction(port, settled, start + 20 * 60_000);
  expect(live.paused).toBe(true); expect(live.ready).toBe(false); expect(live.progress).toBeCloseTo(0.3);
  expect(live.waitMs).toBe(8.5 * 60_000);
});
it('settles the same schedule whether polled online or after a long absence', () => {
  const active = settleProjectOpposition(port, project(), start + 20 * 60_000);
  const online = settleProjectOpposition(port, active, start + 45 * 60_000);
  const offline = settleProjectOpposition(port, project(), start + 45 * 60_000);
  expect(offline).toEqual(online); expect(offline.stageStartedAt).toBe(start + 15 * 60_000);
  expect(projectConstruction(port, offline, start + 45 * 60_000).ready).toBe(false);
  expect(projectConstruction(port, offline, start + 60 * 60_000).ready).toBe(true);
  expect(settleProjectOpposition(port, offline, start + 70 * 60_000)).toBe(offline);
});
it('keeps invalid or incomplete schedules unclaimable', () => {
  for (const record of [project({ stageDurationMs: undefined }), project({ stageStartedAt: undefined }), project({ currentStage: 0.5 }), project({ stageDurationMs: 0 })]) {
    expect(projectConstruction(port, record, start + 10 * 3_600_000).ready).toBe(false);
  }
  expect(projectDefinition('__proto__')).toBeUndefined(); expect(projectDefinition('unknown')).toBeUndefined();
});
it('scales real perks only with commissioned phases, not elapsed construction', () => {
  const buffs = aggregateProjectBuffs({ [port.id]: project({ currentStage: 1 }) });
  expect(buffs.fleetTransitDiscountPct).toBeCloseTo(0.25 / 3); expect(buffs.exportPriceBonusPct).toBeCloseTo(0.05);
  expect(projectPerks(port, 1)[0].active).toBeCloseTo(25 / 3);
  const orbital = MEGA_PROJECTS_CATALOG.orbital_launch_complex;
  expect(aggregateProjectBuffs({ [orbital.id]: { id: orbital.id, currentStage: 1, status: 'unstarted' } }).defensePayoutMultiplier).toBeCloseTo(1.1);
  expect(aggregateProjectBuffs({ [port.id]: project({ currentStage: NaN }) }).exportPriceBonusPct).toBe(0);
});
it('plans only missing goods and distinguishes retained output from automatic export', () => {
  const plan = projectMaterialPlan(port.stages[0], { steel: 125, refined_fuel: 120 }, { foundry: { level: 5, active: true, route: 'export' } });
  expect(plan.requiredPallets).toBe(370); expect(plan.missingUnits).toBe(125); expect(plan.ready).toBe(false);
  expect(plan.goods[0]).toMatchObject({ missing: 125, batches: 13, inputUnits: 130, inputCost: 13_000, retains: false, productionMs: 130_000 });
  expect(plan.goods[1].missing).toBe(0);
});
it('combines takeover discounts consistently and bounds freight transit discounts', () => {
  expect(boardroomTakeoverShares(51_000, 0.1, 0.15)).toBe(39_015);
  expect(freightTransitMs('air', 0.25)).toBe(67_500); expect(freightTransitMs('sea', 0.25)).toBe(135_000);
  expect(freightTransitMs('ground', NaN)).toBe(120_000); expect(freightTransitMs('air', 2)).toBe(22_500);
});
it('retains catalogued opposition delays for every construction phase', () => {
  for (const [id, phases] of Object.entries(PROJECT_OPPOSITION)) {
    const def = MEGA_PROJECTS_CATALOG[id];
    for (const [phase, risk] of Object.entries(phases)) {
      const duration = def.stages[Number(phase) - 1].durationMs;
      const record: MegaProjectState = { id, currentStage: Number(phase) - 1, status: 'constructing', stageStartedAt: start, stageDurationMs: duration, protestStatus: 'none' };
      expect(projectConstruction(def, record, start + duration + risk.delayMs - 1).ready).toBe(false);
      expect(projectConstruction(def, record, start + duration + risk.delayMs).ready).toBe(true);
    }
  }
});
