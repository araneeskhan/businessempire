import { supabase } from './supabase';
import type { WorldAction, WorldAtlasCursor, WorldAtlasPage, WorldBounds, WorldEstate, WorldPlayerPage, WorldRegion, WorldSnapshot } from '../data/world';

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
// Recheck missing capabilities after rollout without probing both RPCs on
// every 15-second poll of an older server.
const capabilityRetryMs = 60_000;
let retryCommandSnapshotAt = 0;
let retryCampaignSnapshotAt = 0;
export async function readWorld(): Promise<WorldSnapshot> {
  if (Date.now() >= retryCampaignSnapshotAt) {
    try {
      const snapshot = await callWorld<WorldSnapshot>('world_campaign_snapshot');
      retryCampaignSnapshotAt = 0;
      return snapshot;
    } catch (error) {
      if (!(error instanceof WorldUnavailableError)) throw error;
      retryCampaignSnapshotAt = Date.now() + capabilityRetryMs;
    }
  }
  if (Date.now() >= retryCommandSnapshotAt) {
    try {
      const snapshot = await callWorld<WorldSnapshot>('world_command_snapshot');
      retryCommandSnapshotAt = 0;
      return snapshot;
    } catch (error) {
      if (!(error instanceof WorldUnavailableError)) throw error;
      retryCommandSnapshotAt = Date.now() + capabilityRetryMs;
    }
  }
  try { return await callWorld<WorldSnapshot>('world_army_snapshot'); }
  catch (error) { if (!(error instanceof WorldUnavailableError)) throw error; return callWorld<WorldSnapshot>('world_snapshot'); }
}
export const readWorldRegion = (worldId: number, bounds: WorldBounds) =>
  callWorld<WorldRegion>('world_region', { target_world: worldId, ...bounds });
export const searchWorld = (query: string) => callWorld<WorldEstate[]>('world_search', { query_text: query.trim() });
export const readWorldPlayers = (offset = 0) => callWorld<WorldPlayerPage>('world_players', { page_offset: offset, page_size: 24 });
export const commandWorld = (action: WorldAction, payload: Record<string, unknown>, requestId: string) =>
  action === 'transport' ? callWorld<{ job_id: string | null }>('world_send_supply_convoy', { payload, request_id: requestId })
    : action === 'train_support' ? callWorld<{ job_id: string | null }>('world_train_logistics', { payload, request_id: requestId })
    : action === 'support_orders' ? callWorld<{ job_id: string | null }>('world_set_allied_defense', { payload, request_id: requestId })
    : action === 'field_resupply' ? callWorld<{ job_id: string | null }>('world_field_resupply', { payload, request_id: requestId })
    : action === 'business_funding' ? callWorld<{ job_id: string | null }>('world_business_funding', { payload, request_id: requestId })
    : action === 'home_transfer' ? callWorld<{ job_id: string | null }>('world_home_transfer', { payload, request_id: requestId })
    : action === 'recall_expedition' ? callWorld<{ job_id: string | null }>('world_recall_expedition', { payload, request_id: requestId })
    : callWorld<{ job_id: string | null }>(['mine','use_item','buy_item','general_recruit','general_upgrade','general_equip'].includes(action)||action==='train'&&payload.cohort===true?'world_army_command':'world_command', { action_name: action, payload, request_id: requestId });

// Older deployed servers retain their local-world behavior until the map migration is applied.
export async function enrollWorldEstate() {
  try { return await callWorld<WorldEstate>('world_enroll_self'); }
  catch (error) {
    if (!(error instanceof WorldUnavailableError)) throw error;
    const snapshot = await enterWorld();
    if (!snapshot.account) throw new Error('World connection unavailable');
    return null;
  }
}
export async function readAtlasRegion(world: number, bounds: WorldBounds) {
  try { return await callWorld<WorldRegion>('world_atlas_region', { target_world: world, ...bounds }); }
  catch (error) { if (!(error instanceof WorldUnavailableError)) throw error; return readWorldRegion(world,bounds); }
}
export async function readAtlasPlayers(cursor: WorldAtlasCursor | null, oldOffset = 0): Promise<WorldAtlasPage> {
  try { return await callWorld<WorldAtlasPage>('world_atlas_players', {
    after_world: cursor?.world_id ?? 0, after_x: cursor?.x ?? -1, after_y: cursor?.y ?? -1,
  }); }
  catch (error) {
    if (!(error instanceof WorldUnavailableError)) throw error;
    return { ...await readWorldPlayers(oldOffset), scope: 'world', next_cursor: null };
  }
}
export async function searchAtlas(query: string) {
  try { return await callWorld<WorldEstate[]>('world_atlas_search',{ query_text: query.trim() }); }
  catch (error) { if (!(error instanceof WorldUnavailableError)) throw error; return searchWorld(query); }
}
