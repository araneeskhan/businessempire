import type { StateCreator } from 'zustand';
import {
  MEGA_PROJECTS_CATALOG,
  type MegaProjectDef,
  type MegaProjectBuffsDef,
  PROJECT_OPPOSITION,
} from '../../data/megaProjects';
import type { GameState } from '../types';

export interface MegaProjectState {
  id: string;
  status: 'unstarted' | 'constructing' | 'completed';
  currentStage: number; // 0 = not started, 1 = stage 1 done, 2 = stage 2 done, 3 = stage 3 done (completed)
  stageStartedAt?: number;
  stageDurationMs?: number;

  protestTriggeredAtPct?: number; // randomly rolled percentage (0.1 - 0.9) when this stage will be hit by its defined Protest, if any
  protestStatus?: 'none' | 'active' | 'cleared';
  protestStartedAt?: number; // timestamp when protestStatus became 'active'
}

export interface MegaProjectsSlice {
  megaProjects: Record<string, MegaProjectState>;

  startProjectStage: (projectId: string) => { success: boolean; reason?: string };
  claimCompletedStage: (projectId: string) => boolean;
  resolveProtest: (projectId: string, method: 'pr' | 'pac' | 'heat' | 'ignore') => boolean;
  tickMegaProjects: () => void;
  getMegaProjectBuffs: () => MegaProjectBuffsDef;
}

export const createMegaProjectsSlice: StateCreator<GameState, [], [], MegaProjectsSlice> = (set, get) => ({
  megaProjects: {},

  startProjectStage: (projectId: string) => {
    const s = get();
    const def = MEGA_PROJECTS_CATALOG[projectId];
    if (!def) return { success: false, reason: 'Invalid project' };

    const currentProject = s.megaProjects[projectId] || {
      id: projectId,
      status: 'unstarted',
      currentStage: 0,
    };

    if (currentProject.status === 'constructing') {
      return { success: false, reason: 'Phase already under construction' };
    }

    if (currentProject.currentStage >= def.stages.length) {
      return { success: false, reason: 'Project already fully completed' };
    }

    const nextStageIndex = currentProject.currentStage;
    const stageDef = def.stages[nextStageIndex];
    if (!stageDef) return { success: false, reason: 'Next phase not found' };

    // Validate capital
    if (s.money.lt(stageDef.cashCost)) {
      return { success: false, reason: 'Insufficient funds for municipal contract' };
    }

    // Validate warehouse goods
    const stock = s.warehouseStock || {};
    for (const req of stageDef.goods) {
      const held = stock[req.goodId] || 0;
      if (held < req.qty) {
        return { success: false, reason: `Need ${req.qty}x ${req.goodId} (held: ${held})` };
      }
    }

    // Atomic deduction
    const updatedStock = { ...stock };
    for (const req of stageDef.goods) {
      updatedStock[req.goodId] = Math.max(0, (updatedStock[req.goodId] || 0) - req.qty);
    }

    const now = Date.now();
    const protestDef = PROJECT_OPPOSITION[projectId]?.[nextStageIndex + 1];

    set(state => ({
      money: state.money.subtract(stageDef.cashCost),
      warehouseStock: updatedStock,
      megaProjects: {
        ...state.megaProjects,
        [projectId]: {
          id: projectId,
          status: 'constructing',
          currentStage: currentProject.currentStage,
          stageStartedAt: now,
          stageDurationMs: stageDef.durationMs,
          protestStatus: protestDef ? 'none' : undefined,
          protestTriggeredAtPct: protestDef ? protestDef.triggerPct : undefined,
        },
      },
    }));

    s._logTx?.('megaproject_stage', `Concession capital deployed: ${def.name} (Stage ${nextStageIndex + 1})`, -stageDef.cashCost);
    return { success: true };
  },

  claimCompletedStage: (projectId: string) => {
    const s = get();
    const def = MEGA_PROJECTS_CATALOG[projectId];
    const proj = s.megaProjects[projectId];
    if (!def || !proj) return false;
    if (proj.status !== 'constructing') return false;

    // Check if it's done
    const endsAt = (proj.stageStartedAt || 0) + (proj.stageDurationMs || 0);
    if (Date.now() < endsAt) return false;

    // Claim!
    const nextStage = proj.currentStage + 1;
    const isFullyCompleted = nextStage >= def.stages.length;

    set(state => {
      if (isFullyCompleted) {
        state.logChronicleEvent({
          message: `Inaugurated the ${def.name}.`,
          glyph: 'crown', // or another appropriate icon
          material: 'teal',
          tab: 'Empire',
          focus: 'properties',
        });
      }

      return {
        megaProjects: {
          ...state.megaProjects,
          [projectId]: {
            ...proj,
            status: isFullyCompleted ? 'completed' : 'unstarted',
            currentStage: nextStage,
            stageStartedAt: undefined,
            stageDurationMs: undefined,
            protestStatus: undefined,
            protestTriggeredAtPct: undefined,
            protestStartedAt: undefined,
          },
        },
      };
    });

    s._logTx?.('megaproject_claimed', `Completed ${def.name} Stage ${nextStage}!`, 0);
    return true;
  },

  resolveProtest: (projectId: string, method: 'pr' | 'pac' | 'heat' | 'ignore') => {
    const s = get();
    const proj = s.megaProjects[projectId];
    if (!proj || proj.protestStatus !== 'active' || !proj.protestStartedAt) return false;

    const protestDef = PROJECT_OPPOSITION[projectId]?.[proj.currentStage + 1];
    if (!protestDef) return false;

    if (method === 'pr') {
      if (s.money.lt(protestDef.prCost)) return false;
      set(state => ({ money: state.money.subtract(protestDef.prCost) }));
      s._logTx?.('megaproject_protest', `PR Campaign`, -protestDef.prCost);
    } else if (method === 'pac') {
      if ((s.politicalCapital || 0) < protestDef.pacCost) return false;
      set(state => ({ politicalCapital: (state.politicalCapital || 0) - protestDef.pacCost }));
    } else if (method === 'heat') {
      set(state => ({ heat: Math.min(100, (state.heat || 0) + protestDef.heatCost) }));
    }

    const timePaused = Date.now() - proj.protestStartedAt;
    set(state => ({
      megaProjects: {
        ...state.megaProjects,
        [projectId]: {
          ...proj,
          protestStatus: 'cleared',
          stageStartedAt: (proj.stageStartedAt || 0) + timePaused,
        }
      }
    }));
    return true;
  },

  tickMegaProjects: () => {
    const s = get();
    const now = Date.now();
    let hasChanges = false;
    const newProjects = { ...s.megaProjects };

    for (const [id, proj] of Object.entries(newProjects)) {
      if (proj.status !== 'constructing' || !proj.stageStartedAt || !proj.stageDurationMs) continue;
      
      const protestDef = PROJECT_OPPOSITION[id]?.[proj.currentStage + 1];
      if (!protestDef) continue;

      if (proj.protestStatus === 'none' && proj.protestTriggeredAtPct) {
        const elapsed = now - proj.stageStartedAt;
        const triggerMs = proj.stageDurationMs * proj.protestTriggeredAtPct;
        if (elapsed >= triggerMs) {
          // Trigger protest!
          newProjects[id] = { ...proj, protestStatus: 'active', protestStartedAt: now };
          hasChanges = true;
        }
      } else if (proj.protestStatus === 'active' && proj.protestStartedAt) {
        // Check if protest auto-cleared (delayMs elapsed)
        const timePaused = now - proj.protestStartedAt;
        if (timePaused >= protestDef.delayMs) {
          // Auto-clear! Shift stageStartedAt forward by timePaused so progress isn't lost
          newProjects[id] = { 
            ...proj, 
            protestStatus: 'cleared',
            stageStartedAt: proj.stageStartedAt + protestDef.delayMs
          };
          hasChanges = true;
        }
      }
    }

    if (hasChanges) {
      set({ megaProjects: newProjects });
    }
  },

  getMegaProjectBuffs: () => {
    const s = get();
    const projects = s.megaProjects || {};
    const buffs: MegaProjectBuffsDef = {
      fleetTransitDiscountPct: 0,
      exportPriceBonusPct: 0,
      airFleetIncomeBonusPct: 0,
      commercialIncomeBonusPct: 0,
      groundTransportDiscountPct: 0,
      residentialIncomeBonusPct: 0,
      propertyMaintenanceDiscountPct: 0,
      factoryDoubleProcChance: 0,
      takeoverReqDiscountPct: 0,
      defensePayoutMultiplier: 1,
    };

    for (const [id, state] of Object.entries(projects)) {
      const def = MEGA_PROJECTS_CATALOG[id];
      if (!def) continue;

      // Project delivers full buffs upon 100% completion, or partial per stage
      const completionRatio = Math.min(1, (state.currentStage || 0) / def.stages.length);
      if (completionRatio <= 0) continue;

      // Scale buffs with completion (stage 3 = 100% buff)
      const b = def.buffs;
      if (b.fleetTransitDiscountPct) {
        buffs.fleetTransitDiscountPct = Math.max(buffs.fleetTransitDiscountPct || 0, b.fleetTransitDiscountPct * completionRatio);
      }
      if (b.exportPriceBonusPct) {
        buffs.exportPriceBonusPct = Math.max(buffs.exportPriceBonusPct || 0, b.exportPriceBonusPct * completionRatio);
      }
      if (b.airFleetIncomeBonusPct) {
        buffs.airFleetIncomeBonusPct = Math.max(buffs.airFleetIncomeBonusPct || 0, b.airFleetIncomeBonusPct * completionRatio);
      }
      if (b.commercialIncomeBonusPct) {
        buffs.commercialIncomeBonusPct = Math.max(buffs.commercialIncomeBonusPct || 0, b.commercialIncomeBonusPct * completionRatio);
      }
      if (b.groundTransportDiscountPct) {
        buffs.groundTransportDiscountPct = Math.max(buffs.groundTransportDiscountPct || 0, b.groundTransportDiscountPct * completionRatio);
      }
      if (b.residentialIncomeBonusPct) {
        buffs.residentialIncomeBonusPct = Math.max(buffs.residentialIncomeBonusPct || 0, b.residentialIncomeBonusPct * completionRatio);
      }
      if (b.propertyMaintenanceDiscountPct) {
        buffs.propertyMaintenanceDiscountPct = Math.max(buffs.propertyMaintenanceDiscountPct || 0, b.propertyMaintenanceDiscountPct * completionRatio);
      }
      if (b.factoryDoubleProcChance) {
        buffs.factoryDoubleProcChance = Math.max(buffs.factoryDoubleProcChance || 0, b.factoryDoubleProcChance * completionRatio);
      }
      if (b.takeoverReqDiscountPct) {
        buffs.takeoverReqDiscountPct = Math.max(buffs.takeoverReqDiscountPct || 0, b.takeoverReqDiscountPct * completionRatio);
      }
      if (b.defensePayoutMultiplier) {
        buffs.defensePayoutMultiplier = Math.max(buffs.defensePayoutMultiplier || 1, 1 + (b.defensePayoutMultiplier - 1) * completionRatio);
      }
    }

    return buffs;
  },
});
