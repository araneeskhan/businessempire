import { supabase } from './supabase';
import type { WorldAction, WorldBounds, WorldEstate, WorldPlayerPage, WorldRegion, WorldSnapshot } from '../data/world';

export class WorldUnavailableError extends Error {}
export async function callWorld<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const { data, error } = await supabase.rpc(name, args).abortSignal(controller.signal);
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') {
        throw new WorldUnavailableError('The world server has not been installed yet.');
      }
      if (controller.signal.aborted) throw new Error('World connection timed out. You can safely retry the same action.');
      throw new Error(error.message);
    }
    if (data == null) throw new Error('The world server returned an empty response.');
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

// A request ID is a retry token, not a credential or a source of combat randomness.
export function worldRequestId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const n = Math.floor(Math.random() * 16);
    return (c === 'x' ? n : (n & 3) | 8).toString(16);
  });
}
export const enterWorld = () => callWorld<WorldSnapshot>('world_enter');
export const readWorld = () => callWorld<WorldSnapshot>('world_snapshot');
export const readWorldRegion = (worldId: number, bounds: WorldBounds) =>
  callWorld<WorldRegion>('world_region', { target_world: worldId, ...bounds });
export const searchWorld = (query: string) => callWorld<WorldEstate[]>('world_search', { query_text: query.trim() });
export const readWorldPlayers = (offset = 0) => callWorld<WorldPlayerPage>('world_players', { page_offset: offset, page_size: 24 });
export const commandWorld = (action: WorldAction, payload: Record<string, unknown>, requestId: string) =>
  callWorld<{ job_id: string | null }>('world_command', { action_name: action, payload, request_id: requestId });
