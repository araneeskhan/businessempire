import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../store/gameStore';
import type { CrimeContext } from '../data/crimePlanning';

export function useCrimeContext(): CrimeContext {
  return useGameStore(useShallow(s => ({
    xp: s.xp, hqLevel: s.hqLevel, money: s.money, crimeStats: s.crimeStats, crimeEnergy: s.crimeEnergy,
    crimeMaxEnergy: s.crimeMaxEnergy, lastEnergyRegen: s.lastEnergyRegen, bustUntil: s.bustUntil,
    statBoostExpiry: s.statBoostExpiry, statBoostAmount: s.statBoostAmount, hiredCrew: s.hiredCrew,
    plannedOperation: s.plannedOperation, crimeProficiency: s.crimeProficiency, policeIntel: s.policeIntel,
    wantedLevel: s.wantedLevel, heat: s.heat, dirtyMoney: s.dirtyMoney,
    bribedOfficials: s.bribedOfficials, unlockedInfamyPerks: s.unlockedInfamyPerks,
  })));
}
