import type { StateCreator } from 'zustand';
import type { GameState } from '../types';
import type { ChronicleEvent } from '../../data/chronicle';

export interface ChronicleSlice {
  chronicle: ChronicleEvent[];
  logChronicleEvent: (event: Omit<ChronicleEvent, 'timestamp' | 'id'> & { id?: string }) => void;
}

export const createChronicleSlice: StateCreator<GameState, [], [], ChronicleSlice> = (set) => ({
  chronicle: [],
  logChronicleEvent: (event) => set(state => {
    const timestamp = Date.now();
    const id = event.id || `chron_${timestamp}_${Math.floor(Math.random() * 1000)}`;
    const newLog = [{ ...event, timestamp, id }, ...(state.chronicle || [])];
    if (newLog.length > 100) newLog.length = 100;
    return { chronicle: newLog };
  }),
});
