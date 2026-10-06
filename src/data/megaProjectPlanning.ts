import { MEGA_PROJECTS_CATALOG, PROJECT_OPPOSITION, type MegaProjectBuffsDef, type MegaProjectDef, type MegaProjectState, type ProjectStageDef } from './megaProjects';
import { FINISHED_GOODS, INDUSTRY_FACILITIES, RAW_MATERIALS } from './industry';
import type { IndustryFacility } from './industryPlanning';

export const projectDefinition = (id: string): MegaProjectDef | undefined =>
  Object.prototype.hasOwnProperty.call(MEGA_PROJECTS_CATALOG, id) ? MEGA_PROJECTS_CATALOG[id] : undefined;

export function commissionedPhases(def: MegaProjectDef, project?: MegaProjectState) {
  return Number.isSafeInteger(project?.currentStage) ? Math.max(0, Math.min(def.stages.length, project!.currentStage)) : 0;
}

// Use event timestamps, not the polling timestamp, so online and offline construction agree.
export function settleProjectOpposition(def: MegaProjectDef, project: MegaProjectState, now: number): MegaProjectState {
  const start = project.stageStartedAt, duration = project.stageDurationMs;
  const opposition = PROJECT_OPPOSITION[def.id]?.[project.currentStage + 1];
  if (project.status !== 'constructing' || !opposition || !Number.isSafeInteger(project.currentStage) || project.currentStage < 0
    || !Number.isFinite(start) || !Number.isFinite(duration) || duration! <= 0 || start! > now) return project;
  let settled = project;
  if (project.protestStatus === 'none') {
    const pct = project.protestTriggeredAtPct ?? opposition.triggerPct;
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 1) return project;
    const triggeredAt = start! + duration! * pct;
    if (now >= triggeredAt) settled = { ...project, protestStatus: 'active', protestStartedAt: triggeredAt };
  }
  if (settled.protestStatus === 'active' && Number.isFinite(settled.protestStartedAt) && now >= settled.protestStartedAt! + opposition.delayMs) {
    return { ...settled, protestStatus: 'cleared', protestStartedAt: undefined, stageStartedAt: start! + opposition.delayMs };
  }
  return settled;
}

export function projectConstruction(def: MegaProjectDef, project: MegaProjectState | undefined, now: number) {
  const phases = commissionedPhases(def, project);
  if (!project || project.status !== 'constructing') return { phases, progress: 0, ready: false, paused: false, remainingMs: 0, waitMs: 0, valid: false };
  const settled = settleProjectOpposition(def, project, now);
  const valid = Number.isSafeInteger(settled.currentStage) && settled.currentStage >= 0 && phases < def.stages.length
    && Number.isFinite(settled.stageStartedAt) && Number.isFinite(settled.stageDurationMs) && settled.stageDurationMs! > 0;
  const opposition = PROJECT_OPPOSITION[def.id]?.[phases + 1];
  const paused = settled.protestStatus === 'active';
  const elapsedAt = paused ? settled.protestStartedAt ?? now : now;
  const endsAt = (settled.stageStartedAt ?? now) + (settled.stageDurationMs ?? 0);
  return {
    phases, valid, paused, ready: valid && !paused && now >= endsAt,
    progress: valid ? Math.max(0, Math.min(1, (elapsedAt - settled.stageStartedAt!) / settled.stageDurationMs!)) : 0,
    remainingMs: valid ? Math.max(0, endsAt + (paused ? opposition?.delayMs ?? 0 : 0) - now) : 0,
    waitMs: paused ? Math.max(0, (settled.protestStartedAt ?? now) + (opposition?.delayMs ?? 0) - now) : 0,
  };
}

export function projectMaterialPlan(stage: ProjectStageDef, stock: Record<string, number>, facilities: Record<string, IndustryFacility>) {
  const goods = stage.goods.map(req => {
    const held = Math.max(0, stock[req.goodId] ?? 0), missing = Math.max(0, req.qty - held);
    const factory = INDUSTRY_FACILITIES.find(def => def.outputGood === req.goodId)!;
    const facility = facilities[factory.id], level = Math.max(1, facility?.level ?? 1);
    const batches = Math.ceil(missing / (factory.outputQtyPerTick * level));
    const retains = facility && facility.route !== 'export' && !(facility.route === 'military' && req.goodId === 'munitions');
    const inputUnits = batches * factory.inputQtyPerTick * level;
    return { ...req, name: FINISHED_GOODS[req.goodId].name, held, missing, factory, facility, retains, batches, inputUnits,
      inputCost: inputUnits * RAW_MATERIALS[factory.inputMaterial].costPerUnit, productionMs: batches * factory.tickDurationMs };
  });
  return { goods, ready: goods.every(good => !good.missing), requiredPallets: stage.goods.reduce((sum, req) => sum + req.qty, 0),
    missingUnits: goods.reduce((sum, good) => sum + good.missing, 0) };
}

const perkNames: Record<keyof MegaProjectBuffsDef, string> = {
  fleetTransitDiscountPct: 'Freight transit', exportPriceBonusPct: 'Factory export prices', airFleetIncomeBonusPct: 'Air fleet earnings',
  commercialIncomeBonusPct: 'Commercial property income', groundTransportDiscountPct: 'Ground fleet maintenance', residentialIncomeBonusPct: 'Residential income',
  propertyMaintenanceDiscountPct: 'Property maintenance', factoryDoubleProcChance: 'Double-output chance', takeoverReqDiscountPct: 'Takeover shares',
  defensePayoutMultiplier: 'Local arsenal supplies',
};
const discountPerks = new Set<keyof MegaProjectBuffsDef>(['fleetTransitDiscountPct', 'groundTransportDiscountPct', 'propertyMaintenanceDiscountPct', 'takeoverReqDiscountPct']);
export function projectPerks(def: MegaProjectDef, phases: number) {
  const ratio = Math.max(0, Math.min(1, phases / def.stages.length));
  return (Object.keys(def.buffs) as (keyof MegaProjectBuffsDef)[]).map(key => {
    const target = (key === 'defensePayoutMultiplier' ? def.buffs[key]! - 1 : def.buffs[key]!) * 100;
    return { key, name: perkNames[key], active: target * ratio, next: target * Math.min(1, ratio + 1 / def.stages.length), target,
      sign: discountPerks.has(key) ? '-' : key === 'factoryDoubleProcChance' ? '' : '+' };
  });
}

export function aggregateProjectBuffs(projects: Record<string, MegaProjectState>): MegaProjectBuffsDef {
  const buffs: MegaProjectBuffsDef = { fleetTransitDiscountPct: 0, exportPriceBonusPct: 0, airFleetIncomeBonusPct: 0,
    commercialIncomeBonusPct: 0, groundTransportDiscountPct: 0, residentialIncomeBonusPct: 0, propertyMaintenanceDiscountPct: 0,
    factoryDoubleProcChance: 0, takeoverReqDiscountPct: 0, defensePayoutMultiplier: 1 };
  for (const [id, project] of Object.entries(projects)) {
    const def = projectDefinition(id);
    if (!def) continue;
    const ratio = commissionedPhases(def, project) / def.stages.length;
    for (const key of Object.keys(def.buffs) as (keyof MegaProjectBuffsDef)[]) {
      const multiplier = key === 'defensePayoutMultiplier', base = multiplier ? 1 : 0;
      const scaled = base + (def.buffs[key]! - base) * ratio;
      buffs[key] = Math.max(buffs[key] ?? base, scaled);
    }
  }
  return buffs;
}
