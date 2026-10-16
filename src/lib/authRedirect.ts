import { Platform } from 'react-native';
import * as Linking from 'expo-linking';

export const NATIVE_AUTH_CALLBACK = 'businessempire://auth/callback';

export function getAuthRedirectUrl(recovery = false): string {
  const callback = Platform.OS === 'web' ? Linking.createURL('/auth/callback') : NATIVE_AUTH_CALLBACK;
  return recovery ? `${callback}?type=recovery` : callback;
}

/** Accept legacy triple-slash links, but never consume tokens from unrelated deep links. */
export function isAuthCallback(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'businessempire:') {
      return (parsed.hostname === 'auth' && parsed.pathname === '/callback') ||
        (!parsed.hostname && parsed.pathname === '/auth/callback');
    }
    if (Platform.OS !== 'web') return false;
    const expected = new URL(getAuthRedirectUrl());
    return parsed.origin === expected.origin && parsed.pathname === expected.pathname;
  } catch { return false; }
}

export function clearWebAuthCallback(): void {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try { window.history.replaceState(window.history.state, '', '/'); } catch { /* Session remains valid if history is unavailable. */ }
  }
}
