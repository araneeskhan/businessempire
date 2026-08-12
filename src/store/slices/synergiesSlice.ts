import type { StateCreator } from 'zustand';
import { SYNERGIES } from '../../data/synergies';
import type { GameState } from '../types';

export interface SynergiesSlice {
  activeSynergies: Record<string, number>;   // synergyId → expiresAt — time-limited synergy boosts
  activateSynergy: (id: string) => boolean;
  autoActivateSynergy: () => void;
}

export const createSynergiesSlice: StateCreator<GameState, [], [], SynergiesSlice> = (set, get) => ({
  activeSynergies: {},

  // Reads both ownedProperties (properties slice) AND ownedFleets
  // (transportation slice) by design — synergies are property↔transport
  // combos, not a single system's concern.
  activateSynergy: (id: string) => {
    const { ownedProperties, ownedFleets, activeSynergies } = get();
    const syn = SYNERGIES.find(s => s.id === id);
    if (!syn) return false;
    const propsOwned  = syn.requiredProperties.every(pid => ownedProperties[pid]);
    const fleetsOwned = (syn.requiredFleets ?? []).every(fid => (ownedFleets[fid] as any)?.count > 0);
    if (!propsOwned || !fleetsOwned) return false;
    const expiresAt = Date.now() + syn.durationMin * 60_000;
    set({ activeSynergies: { ...activeSynergies, [id]: expiresAt } });
    return true;
  },

  autoActivateSynergy: () => {
    const { ownedProperties, ownedFleets, activeSynergies } = get();
    const now = Date.now();
    const anyActive = SYNERGIES.some(s => (activeSynergies[s.id] ?? 0) > now);
    if (anyActive) return;
    const eligible = SYNERGIES.filter(s =>
      s.requiredProperties.every(pid => ownedProperties[pid]) &&
      (s.requiredFleets ?? []).every(fid => (ownedFleets[fid] as any)?.count > 0) &&
      (activeSynergies[s.id] ?? 0) <= now
    );
    if (eligible.length === 0) return;
    const syn = eligible[Math.floor(Math.random() * eligible.length)];
    const expiresAt = now + syn.durationMin * 60_000;
    set({ activeSynergies: { ...activeSynergies, [syn.id]: expiresAt } });
  },
});
