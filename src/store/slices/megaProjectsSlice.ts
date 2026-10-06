import type { StateCreator } from 'zustand';
import { PROJECT_OPPOSITION, type MegaProjectBuffsDef, type MegaProjectState } from '../../data/megaProjects';
import { aggregateProjectBuffs, projectConstruction, projectDefinition, settleProjectOpposition } from '../../data/megaProjectPlanning';
import type { GameState } from '../types';
export type { MegaProjectState } from '../../data/megaProjects';

export type ProtestResponse = 'pr' | 'pac' | 'heat' | 'ignore';
export interface MegaProjectsSlice {
  megaProjects: Record<string, MegaProjectState>;
  startProjectStage: (projectId: string) => { success: boolean; reason?: string };
  claimCompletedStage: (projectId: string) => boolean;
  resolveProtest: (projectId: string, method: ProtestResponse) => boolean;
  tickMegaProjects: () => void;
  getMegaProjectBuffs: () => MegaProjectBuffsDef;
}

export const createMegaProjectsSlice: StateCreator<GameState, [], [], MegaProjectsSlice> = (set, get) => {
  let cachedProjects: Record<string, MegaProjectState> | undefined;
  let cachedBuffs: MegaProjectBuffsDef = Object.freeze(aggregateProjectBuffs({}));
  return {
  megaProjects: {},
  startProjectStage: projectId => {
    const def = projectDefinition(projectId);
    if (!def) return { success: false, reason: 'Invalid project' };
    get().tickIndustry();
    const s = get(), project = s.megaProjects[projectId];
    if (project?.status === 'constructing') return { success: false, reason: 'A phase is already under construction' };
    if (project?.status === 'completed') return { success: false, reason: 'Concession already completed' };
    const stageIndex = project?.currentStage ?? 0;
    if (!Number.isSafeInteger(stageIndex) || stageIndex < 0) return { success: false, reason: 'Invalid phase record' };
    const stage = def.stages[stageIndex];
    if (!stage) return { success: false, reason: 'All phases are commissioned' };
    if (s.money.lt(stage.cashCost)) return { success: false, reason: 'Insufficient construction capital' };
    const stock = { ...s.warehouseStock };
    for (const req of stage.goods) {
      if (!Number.isSafeInteger(stock[req.goodId] ?? 0) || (stock[req.goodId] ?? 0) < req.qty) {
        return { success: false, reason: `Need ${req.qty} ${req.goodId.replace(/_/g, ' ')} in the warehouse` };
      }
      stock[req.goodId] -= req.qty;
    }
    const opposition = PROJECT_OPPOSITION[projectId]?.[stageIndex + 1];
    set({ money: s.money.subtract(stage.cashCost), warehouseStock: stock,
      megaProjects: { ...s.megaProjects, [projectId]: {
        id: projectId, status: 'constructing', currentStage: stageIndex, stageStartedAt: Date.now(), stageDurationMs: stage.durationMs,
        protestStatus: opposition ? 'none' : undefined, protestTriggeredAtPct: opposition?.triggerPct,
      } } });
    get()._logTx('megaproject_stage', `${def.name} / Phase ${stageIndex + 1} awarded`, -stage.cashCost);
    return { success: true };
  },

  claimCompletedStage: projectId => {
    get().tickMegaProjects();
    const def = projectDefinition(projectId), project = get().megaProjects[projectId];
    if (!def || !project || !projectConstruction(def, project, Date.now()).ready) return false;
    // Settle work under the old perks before the commissioned phase changes them.
    get().tick();
    get().tickIndustry();
    const s = get();
    const nextStage = project.currentStage + 1, completed = nextStage === def.stages.length;
    set({ megaProjects: { ...s.megaProjects, [projectId]: { ...project,
      status: completed ? 'completed' : 'unstarted', currentStage: nextStage,
      stageStartedAt: undefined, stageDurationMs: undefined, protestStatus: undefined,
      protestTriggeredAtPct: undefined, protestStartedAt: undefined,
    } } });
    get().logChronicleEvent({ message: completed ? `Inaugurated ${def.name}.` : `Commissioned phase ${nextStage} of ${def.name}.`,
      glyph: 'crown', material: completed ? 'gold' : 'teal', tab: 'Empire', focus: 'megaprojects' });
    get()._logTx('megaproject_claimed', `${def.name} / Phase ${nextStage} commissioned`, 0);
    return true;
  },

  resolveProtest: (projectId, method) => {
    if (!['pr', 'pac', 'heat', 'ignore'].includes(method)) return false;
    get().tickMegaProjects();
    const s = get(), project = s.megaProjects[projectId];
    const opposition = PROJECT_OPPOSITION[projectId]?.[(project?.currentStage ?? -1) + 1];
    if (!project || project.status !== 'constructing' || project.protestStatus !== 'active'
      || !Number.isFinite(project.protestStartedAt) || !Number.isFinite(project.stageStartedAt) || !opposition) return false;
    // Waiting never clears a blockade or forgives its delay.
    if (method === 'ignore') return true;
    if (method === 'pr' && s.money.lt(opposition.prCost)) return false;
    if (method === 'pac' && (!Number.isFinite(s.politicalCapital) || s.politicalCapital < opposition.pacCost)) return false;
    if (method === 'heat' && (!Number.isFinite(s.heat) || s.heat < 0 || s.heat + opposition.heatCost > 100)) return false;
    const pause = Math.max(0, Date.now() - project.protestStartedAt!);
    set({ money: method === 'pr' ? s.money.subtract(opposition.prCost) : s.money,
      politicalCapital: method === 'pac' ? s.politicalCapital - opposition.pacCost : s.politicalCapital,
      heat: method === 'heat' ? s.heat + opposition.heatCost : s.heat,
      megaProjects: { ...s.megaProjects, [projectId]: { ...project, protestStatus: 'cleared',
        stageStartedAt: project.stageStartedAt! + pause, protestStartedAt: undefined } } });
    const response = method === 'pr' ? 'Community settlement' : method === 'pac' ? 'Political mediation' : 'Forced construction access';
    get()._logTx('megaproject_protest', `${response} / ${projectDefinition(projectId)!.name}`, method === 'pr' ? -opposition.prCost : 0);
    if (method === 'heat') get().recordCaseExposure(opposition.heatCost);
    return true;
  },

  tickMegaProjects: () => {
    const s = get(), now = Date.now();
    let projects = s.megaProjects;
    for (const [id, project] of Object.entries(s.megaProjects)) {
      const def = projectDefinition(id);
      if (!def) continue;
      const settled = settleProjectOpposition(def, project, now);
      if (settled === project) continue;
      if (projects === s.megaProjects) projects = { ...projects };
      projects[id] = settled;
    }
    if (projects !== s.megaProjects) set({ megaProjects: projects });
  },
  getMegaProjectBuffs: () => {
    const projects = get().megaProjects;
    if (projects !== cachedProjects) {
      cachedProjects = projects;
      cachedBuffs = Object.freeze(aggregateProjectBuffs(projects));
    }
    return cachedBuffs;
  },
  };
};
