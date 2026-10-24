import { callWorld } from './world';
import { businessAuthoritySnapshot } from '../data/businessAuthority';
import { useAuthStore } from '../store/authStore';

// Read-only until the complete economy and reviewed ownership cutover are ready.
// There is deliberately no player-facing approval or local-progress upload API.
export async function readBusinessAuthority() {
  const owner = useAuthStore.getState().user?.id;
  if (!owner) throw new Error('Sign in required');
  const snapshot = businessAuthoritySnapshot(await callWorld<unknown>('business_authority_snapshot'));
  if (useAuthStore.getState().user?.id !== owner || snapshot.owner_id !== owner) {
    throw new Error('Business data unavailable. Please refresh.');
  }
  return snapshot;
}
