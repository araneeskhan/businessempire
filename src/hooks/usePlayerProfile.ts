import { useEffect } from 'react';
import { useAuthStore } from '../store/authStore';
import { loadPlayerProfile, usePlayerProfileStore } from '../store/playerProfileStore';
import { accountName } from '../utils/playerName';

export function usePlayerProfileSync() {
  const userId = useAuthStore(s => s.user?.id);
  useEffect(() => {
    if (userId) void loadPlayerProfile(userId);
    else usePlayerProfileStore.setState({ profile: null, status: 'idle' });
  }, [userId]);
}

export function usePlayerName(): string {
  const user = useAuthStore(s => s.user);
  const profile = usePlayerProfileStore(s => s.profile);
  return user && profile?.userId === user.id ? profile.username : accountName(user);
}
