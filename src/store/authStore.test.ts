import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { GUEST_KEY, useAuthStore } from './authStore';
import { supabase } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
  supabase: { auth: { signOut: jest.fn() } },
}));

const LOCAL_SAVE = 'business-empire-v2';
const savedProgress = JSON.stringify({ money: '125000', ownedProperties: { apartment: { count: 3 } } });
const session: Session = {
  access_token: 'test-access', refresh_token: 'test-refresh', expires_in: 3600, token_type: 'bearer',
  user: { id: 'returning-player', aud: 'authenticated', app_metadata: {}, user_metadata: {},
    created_at: '2026-10-05T00:00:00Z' },
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  useAuthStore.setState(useAuthStore.getInitialState());
  await AsyncStorage.setItem(LOCAL_SAVE, savedProgress);
});

afterEach(() => jest.restoreAllMocks());

describe('guest sign-in entry', () => {
  it('opens and cancels login without clearing guest identity or progress', async () => {
    useAuthStore.getState().setGuest();
    useAuthStore.getState().openGuestSignIn();
    expect(useAuthStore.getState()).toMatchObject({ isGuest: true, guestSignInOpen: true, session: null });
    useAuthStore.getState().closeGuestSignIn();
    expect(useAuthStore.getState()).toMatchObject({ isGuest: true, guestSignInOpen: false });
    expect(await AsyncStorage.getItem(GUEST_KEY)).toBe('true');
    expect(await AsyncStorage.getItem(LOCAL_SAVE)).toBe(savedProgress);
    expect(supabase.auth.signOut).not.toHaveBeenCalled();
  });

  it('does not dismiss login when the auth listener reports an empty session', () => {
    useAuthStore.getState().setGuest();
    useAuthStore.getState().openGuestSignIn();
    useAuthStore.getState().setSession(null);
    expect(useAuthStore.getState()).toMatchObject({ isGuest: true, guestSignInOpen: true });
  });

  it('finishes the guest login flow on a real session without wiping the save', async () => {
    useAuthStore.getState().setGuest();
    useAuthStore.getState().openGuestSignIn();
    useAuthStore.getState().setSession(session);
    expect(useAuthStore.getState()).toMatchObject({ isGuest: false, guestSignInOpen: false, session, user: session.user });
    expect(await AsyncStorage.getItem(GUEST_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(LOCAL_SAVE)).toBe(savedProgress);
  });

  it('does not open the guest entry point for a signed-in player', () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().openGuestSignIn();
    expect(useAuthStore.getState().guestSignInOpen).toBe(false);
  });
});

describe('guest restoration', () => {
  it('keeps cold-start callback failures visible after restoring guest identity', async () => {
    await AsyncStorage.setItem(GUEST_KEY, 'true');
    useAuthStore.getState().setAuthError('Link expired');
    await useAuthStore.getState().restoreGuest();
    expect(useAuthStore.getState()).toMatchObject({ isGuest: true, guestSignInOpen: true, authError: 'Link expired' });
    useAuthStore.getState().setGuest();
    expect(useAuthStore.getState()).toMatchObject({ isGuest: true, guestSignInOpen: false, authError: '' });
  });
  it('restores a persisted guest without clearing progress', async () => {
    await AsyncStorage.setItem(GUEST_KEY, 'true');
    await useAuthStore.getState().restoreGuest();
    expect(useAuthStore.getState()).toMatchObject({ isGuest: true, loading: false, session: null });
    expect(await AsyncStorage.getItem(LOCAL_SAVE)).toBe(savedProgress);
  });

  it('does not overwrite a login completed while guest storage is being read', async () => {
    let finishRead!: (value: string | null) => void;
    const pendingRead = new Promise<string | null>(resolve => { finishRead = resolve; });
    jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(pendingRead);

    const restore = useAuthStore.getState().restoreGuest();
    useAuthStore.getState().setSession(session);
    finishRead('true');
    await restore;

    expect(useAuthStore.getState()).toMatchObject({ session, user: session.user, isGuest: false, loading: false });
    expect(await AsyncStorage.getItem(LOCAL_SAVE)).toBe(savedProgress);
  });

  it('preserves guest mode entered while a stale empty storage read is pending', async () => {
    let finishRead!: (value: string | null) => void;
    const pendingRead = new Promise<string | null>(resolve => { finishRead = resolve; });
    jest.spyOn(AsyncStorage, 'getItem').mockReturnValueOnce(pendingRead);

    const restore = useAuthStore.getState().restoreGuest();
    useAuthStore.getState().setGuest();
    useAuthStore.getState().openGuestSignIn();
    finishRead(null);
    await restore;

    expect(useAuthStore.getState()).toMatchObject({ isGuest: true, guestSignInOpen: true, loading: false });
    expect(await AsyncStorage.getItem(LOCAL_SAVE)).toBe(savedProgress);
  });

  it('finishes startup if the guest flag cannot be read', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('Storage unavailable'));
    await useAuthStore.getState().restoreGuest();
    expect(useAuthStore.getState()).toMatchObject({ isGuest: false, loading: false, session: null });
    expect(await AsyncStorage.getItem(LOCAL_SAVE)).toBe(savedProgress);
  });
});
