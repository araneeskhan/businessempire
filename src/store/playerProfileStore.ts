import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './authStore';
import { accountName, empireName, normalizePlayerBio } from '../utils/playerName';

export interface PlayerProfile {
  userId: string;
  username: string;
  playerCode: string;
  joinedAt: string;
  empireName: string;
  avatarId: string;
  bio: string;
  emailConfirmed: boolean;
}

interface ProfileState {
  profile: PlayerProfile | null;
  status: 'idle' | 'loading' | 'ready' | 'error';
}

export const usePlayerProfileStore = create<ProfileState>(() => ({ profile: null, status: 'idle' }));
const requests = new Map<string, Promise<PlayerProfile | null>>();
const ownsSession = (id: string) => useAuthStore.getState().user?.id === id;

function parseProfile(userId: string, data: Record<string, unknown>): PlayerProfile {
  if (typeof data.username !== 'string' || !data.username.trim()
    || typeof data.player_code !== 'string' || !/^[A-Z0-9]{16}$/.test(data.player_code)
    || typeof data.joined_at !== 'string' || !Number.isFinite(Date.parse(data.joined_at))) {
    throw new Error('Incomplete player profile');
  }
  return {
    userId, username: data.username, playerCode: data.player_code, joinedAt: data.joined_at,
    empireName: empireName(typeof data.empire_name === 'string' ? data.empire_name : ''),
    avatarId: typeof data.avatar_id === 'string' && data.avatar_id ? data.avatar_id : 'don',
    bio: normalizePlayerBio(typeof data.player_bio === 'string' ? data.player_bio : ''),
    emailConfirmed: data.email_confirmed === true,
  };
}

async function readProfile(userId: string): Promise<PlayerProfile | null> {
  const previous = usePlayerProfileStore.getState().profile;
  usePlayerProfileStore.setState({ status: 'loading', profile: previous?.userId === userId ? previous : null });
  try {
    const { data, error } = await supabase.rpc('ensure_player_identity');
    let profile: PlayerProfile;
    if (error && (error.code === 'PGRST202' || error.code === '42883')) {
      // Existing deployments keep working until the identity migration is applied.
      const result = await supabase.from('profiles').select('username, created_at').eq('id', userId).single();
      if (result.error) throw result.error;
      const handle = await supabase.rpc('my_social_code');
      if (handle.error) throw handle.error;
      const user = useAuthStore.getState().user;
      profile = parseProfile(userId, {
        ...result.data, player_code: handle.data, joined_at: result.data.created_at,
        empire_name: user?.user_metadata?.empire_name, avatar_id: user?.user_metadata?.avatar_id,
        player_bio: user?.user_metadata?.player_bio, email_confirmed: !!user?.email_confirmed_at,
      });
    } else {
      if (error) throw error;
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Missing player profile');
      profile = parseProfile(userId, data as Record<string, unknown>);
    }
    if (!ownsSession(userId)) return null;
    usePlayerProfileStore.setState({ profile, status: 'ready' });
    return profile;
  } catch {
    if (ownsSession(userId)) usePlayerProfileStore.setState({ status: 'error' });
    return null;
  }
}

export async function loadPlayerProfile(userId: string, force = false): Promise<PlayerProfile | null> {
  if (!ownsSession(userId)) return null;
  const existing = requests.get(userId);
  if (existing) return existing;
  const state = usePlayerProfileStore.getState();
  if (!force && state.status === 'ready' && state.profile?.userId === userId) return state.profile;
  const request = readProfile(userId);
  requests.set(userId, request);
  try { return await request; }
  finally { if (requests.get(userId) === request) requests.delete(userId); }
}

export function currentPlayerName(): string {
  const user = useAuthStore.getState().user;
  const profile = usePlayerProfileStore.getState().profile;
  return user && profile?.userId === user.id ? profile.username : accountName(user);
}
