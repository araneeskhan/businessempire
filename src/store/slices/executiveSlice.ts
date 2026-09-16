import { StateCreator } from 'zustand';
import { D } from '../../lib/num';
import type { GameState } from '../types';
import { C_SUITE_ROSTER } from '../../data/executives';

export interface ExecState {
  id: string;
  loyalty: number;
}

export interface DisagreementState {
  id: string;
  execA: string;
  execB: string;
  desc: string;
  optionA: string;
  optionB: string;
}

export interface ExecutiveSlice {
  hiredExecs: Record<string, ExecState>;
  activeDisagreement: DisagreementState | null;

  hireExec: (id: string) => boolean;
  fireExec: (id: string) => void;
  resolveDisagreement: (winnerId: string) => void;
  tickExecutives: () => void;
}

export const createExecutiveSlice: StateCreator<GameState, [], [], ExecutiveSlice> = (set, get) => ({
  hiredExecs: {},
  activeDisagreement: null,

  hireExec: (id: string) => {
    const def = C_SUITE_ROSTER[id];
    if (!def) return false;
    const s = get();
    if (s.hiredExecs[id]) return false;
    
    const money = D(s.money as any);
    if (money.lt(def.baseSalary)) return false;

    set(state => ({
      money: D(state.money as any).subtract(def.baseSalary),
      hiredExecs: { ...state.hiredExecs, [id]: { id, loyalty: 70 } },
    }));
    return true;
  },

  fireExec: (id: string) => {
    set(state => {
      const next = { ...state.hiredExecs };
      delete next[id];
      return { hiredExecs: next };
    });
  },

  resolveDisagreement: (winnerId: string) => {
    const s = get();
    const diag = s.activeDisagreement;
    if (!diag) return;

    const loserId = diag.execA === winnerId ? diag.execB : diag.execA;

    set(state => {
      const next = { ...state.hiredExecs };
      if (next[winnerId]) next[winnerId].loyalty = Math.min(100, next[winnerId].loyalty + 15);
      if (next[loserId]) next[loserId].loyalty -= 20;

      // Handle quit
      if (next[loserId] && next[loserId].loyalty <= 0) {
        delete next[loserId];
        // Could fire a notification here, but we'll let the UI or tick handle it
      }

      return {
        hiredExecs: next,
        activeDisagreement: null,
      };
    });
  },

  tickExecutives: () => {
    const s = get();
    const execs = Object.values(s.hiredExecs);
    
    if (!s.activeDisagreement) {
      // 1. Check for poaching (loyalty < 30)
      for (const exec of execs) {
        if (exec.loyalty < 30 && Math.random() < 0.1) {
          const { RIVAL_CATALOG } = require('../../data/rivals');
          const aggressives = RIVAL_CATALOG.filter((r: any) => r.personality === 'aggressive');
          const poacher = aggressives[Math.floor(Math.random() * aggressives.length)] || { name: 'A rival' };
          
          set({
            activeDisagreement: {
              id: 'diag_' + Date.now(),
              execA: exec.id,
              execB: exec.id,
              desc: `${poacher.name} (Aggressive) has poached ${C_SUITE_ROSTER[exec.id].name}!`,
              optionA: 'Damn',
              optionB: 'Good riddance',
            }
          });
          const next = { ...get().hiredExecs }; delete next[exec.id]; set({ hiredExecs: next });
          return;
        }
      }

      // 2. Normal disagreement (5% chance)
      if (execs.length >= 2 && Math.random() < 0.05) {
        const a = execs[0];
        const b = execs[1];
        set({
          activeDisagreement: {
            id: 'diag_' + Date.now(),
            execA: a.id,
            execB: b.id,
            desc: 'Strategic direction dispute in the boardroom.',
            optionA: 'Prioritize ' + C_SUITE_ROSTER[a.id].specialty,
            optionB: 'Focus on ' + C_SUITE_ROSTER[b.id].specialty,
          }
        });
      }
    }
  },
});
