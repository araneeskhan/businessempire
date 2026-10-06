import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useAuthStore } from './authStore';
import { currentPlayerName, loadPlayerProfile, usePlayerProfileStore } from './playerProfileStore';

jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), from: jest.fn() } }));
const rpc = supabase.rpc as jest.Mock;
const session = (id: string): Session => ({
  access_token: 'test', refresh_token: 'test', expires_in: 3600, token_type: 'bearer',
  user: { id, aud: 'authenticated', created_at: '2026-10-05T00:00:00Z',
    app_metadata: {}, user_metadata: {}, email: 'private@example.com' },
});
const identity = (username = 'DatabasePlayer') => ({
  username, player_code: '0123456789ABCDEF', joined_at: '2026-10-05T00:00:00Z',
  empire_name: 'Test Holdings', avatar_id: 'commander', player_bio: 'Investor', email_confirmed: true,
});

beforeEach(() => {
  jest.clearAllMocks();
  rpc.mockReset();
  (supabase.from as jest.Mock).mockReset();
  useAuthStore.setState(useAuthStore.getInitialState());
  useAuthStore.getState().setSession(session('player-a'));
  usePlayerProfileStore.setState({ profile: null, status: 'idle' });
});

it('uses the database player name and a stable public code', async () => {
  rpc.mockResolvedValue({ data: identity(), error: null });
  const profile = await loadPlayerProfile('player-a');
  expect(profile).toMatchObject({ userId: 'player-a', username: 'DatabasePlayer', playerCode: '0123456789ABCDEF', emailConfirmed: true });
  expect(currentPlayerName()).toBe('DatabasePlayer');
  await loadPlayerProfile('player-a');
  expect(rpc).toHaveBeenCalledTimes(1);
});

it('deduplicates concurrent profile requests', async () => {
  let finish!: (result: unknown) => void;
  rpc.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const a = loadPlayerProfile('player-a');
  const b = loadPlayerProfile('player-a');
  finish({ data: identity(), error: null });
  await Promise.all([a, b]);
  expect(rpc).toHaveBeenCalledTimes(1);
});

it('discards an old account response after switching players', async () => {
  let finish!: (result: unknown) => void;
  rpc.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const oldRequest = loadPlayerProfile('player-a');
  useAuthStore.getState().setSession(session('player-b'));
  rpc.mockResolvedValueOnce({ data: identity('NewPlayer'), error: null });
  await loadPlayerProfile('player-b');
  finish({ data: identity('OldPlayer'), error: null });
  expect(await oldRequest).toBeNull();
  expect(currentPlayerName()).toBe('NewPlayer');
  expect(usePlayerProfileStore.getState().status).toBe('ready');
});

it('does not fabricate missing IDs or expose email-based names', async () => {
  rpc.mockResolvedValue({ data: { ...identity(), player_code: '' }, error: null });
  expect(await loadPlayerProfile('player-a')).toBeNull();
  expect(usePlayerProfileStore.getState().status).toBe('error');
  expect(currentPlayerName()).toBe('Player');
});

it('does not retry authorization errors using a less restrictive endpoint', async () => {
  rpc.mockResolvedValue({ data: null, error: { code: '42501' } });
  expect(await loadPlayerProfile('player-a')).toBeNull();
  expect(supabase.from).not.toHaveBeenCalled();
});

it('uses the existing own-profile endpoints on an older deployment', async () => {
  rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } })
    .mockResolvedValueOnce({ data: '0123456789ABCDEF', error: null });
  (supabase.from as jest.Mock).mockReturnValue({ select: () => ({ eq: () => ({
    single: async () => ({ data: { username: 'LegacyPlayer', created_at: '2026-10-05T00:00:00Z' }, error: null }),
  }) }) });
  expect(await loadPlayerProfile('player-a')).toMatchObject({ username: 'LegacyPlayer' });
});
