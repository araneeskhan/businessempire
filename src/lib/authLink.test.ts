import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { handleAuthDeepLink } from './authLink';
import { supabase } from './supabase';
import { GUEST_KEY, useAuthStore } from '../store/authStore';
import { clearWebAuthCallback } from './authRedirect';

jest.mock('./supabase', () => ({ supabase: { auth: { setSession: jest.fn(), exchangeCodeForSession: jest.fn() } } }));
jest.mock('./authRedirect', () => ({ isAuthCallback: (url: string) => url.startsWith('businessempire://auth/callback'), clearWebAuthCallback: jest.fn() }));
const session = { access_token: 'test-access', refresh_token: 'test-refresh', user: { id: 'player' } } as Session;
let sequence = 0;
const callback = (extra = '') => `businessempire://auth/callback?code=test-${++sequence}${extra}`;
beforeEach(async () => {
  jest.clearAllMocks();
  useAuthStore.setState(useAuthStore.getInitialState());
  await AsyncStorage.clear();
  await AsyncStorage.setItem('business-empire-v2', 'original-empire');
  jest.mocked(supabase.auth.exchangeCodeForSession).mockResolvedValue({ data: { session, user: session.user }, error: null });
  jest.mocked(supabase.auth.setSession).mockResolvedValue({ data: { session, user: session.user }, error: null });
});
it('establishes PKCE sessions and preserves local progress', async () => {
  useAuthStore.getState().setGuest();
  const url = callback();
  expect(await handleAuthDeepLink(url)).toBe(true);
  expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledWith(new URL(url).searchParams.get('code'));
  expect(useAuthStore.getState()).toMatchObject({ session, user: session.user, isGuest: false, authError: '' });
  expect(await AsyncStorage.getItem('business-empire-v2')).toBe('original-empire');
  expect(await AsyncStorage.getItem(GUEST_KEY)).toBeNull();
});
it('exchanges a callback once across simultaneous browser and Linking delivery', async () => {
  const url = callback();
  const first = handleAuthDeepLink(url), second = handleAuthDeepLink(url);
  expect(first).toBe(second);
  expect(await first).toBe(true);
  expect(await handleAuthDeepLink(url)).toBe(true);
  expect(supabase.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
});
it('supports previously issued implicit-token links', async () => {
  expect(await handleAuthDeepLink(`businessempire://auth/callback#access_token=test-${++sequence}&refresh_token=refresh&type=signup`)).toBe(true);
  expect(supabase.auth.setSession).toHaveBeenCalledWith({ access_token: `test-${sequence}`, refresh_token: 'refresh' });
});
it('sets recovery mode before exchanging the session and keeps it after listener delivery', async () => {
  jest.mocked(supabase.auth.exchangeCodeForSession).mockImplementationOnce(async () => {
    expect(useAuthStore.getState().passwordResetMode).toBe(true);
    useAuthStore.getState().setSession(session);
    return { data: { session, user: session.user }, error: null };
  });
  expect(await handleAuthDeepLink(callback('&type=recovery'))).toBe(true);
  expect(useAuthStore.getState().passwordResetMode).toBe(true);
});
it('recognizes SDK recovery metadata on callbacks without a type parameter', async () => {
  jest.mocked(supabase.auth.exchangeCodeForSession).mockResolvedValueOnce({ data: { session, user: session.user, redirectType: 'recovery' }, error: null } as any);
  await handleAuthDeepLink(callback());
  expect(useAuthStore.getState().passwordResetMode).toBe(true);
});
it('shows expired-link errors without exchanging or clearing the guest save', async () => {
  useAuthStore.getState().setGuest();
  expect(await handleAuthDeepLink('businessempire://auth/callback#error=access_denied&error_code=otp_expired')).toBe(false);
  expect(useAuthStore.getState()).toMatchObject({ isGuest: true, guestSignInOpen: true, session: null });
  expect(useAuthStore.getState().authError).toContain('expired');
  expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
  expect(clearWebAuthCallback).toHaveBeenCalled();
  expect(await AsyncStorage.getItem('business-empire-v2')).toBe('original-empire');
});
it('allows a failed callback to be retried without leaving reset mode stuck', async () => {
  const url = callback('&type=recovery');
  jest.mocked(supabase.auth.exchangeCodeForSession).mockRejectedValueOnce(new Error('network failed'));
  expect(await handleAuthDeepLink(url)).toBe(false);
  expect(useAuthStore.getState().passwordResetMode).toBe(false);
  expect(useAuthStore.getState().authError).toContain('newest link');
  expect(await handleAuthDeepLink(url)).toBe(true);
  expect(useAuthStore.getState().authError).toBe('');
});
it('does not replace an existing recovery mode when another recovery link fails', async () => {
  useAuthStore.getState().setPasswordResetMode(true);
  jest.mocked(supabase.auth.exchangeCodeForSession).mockRejectedValueOnce(new Error('expired'));
  await handleAuthDeepLink(callback('&type=recovery'));
  expect(useAuthStore.getState().passwordResetMode).toBe(true);
});
it('ignores unrelated URLs and incomplete callback payloads', async () => {
  expect(await handleAuthDeepLink('https://other.example?code=token')).toBe(false);
  expect(await handleAuthDeepLink('businessempire://auth/callback#access_token=missing-refresh')).toBe(false);
  expect(supabase.auth.setSession).not.toHaveBeenCalled();
  expect(supabase.auth.exchangeCodeForSession).not.toHaveBeenCalled();
});
