import AsyncStorage from '@react-native-async-storage/async-storage';
import { pullSave, pushSave, resolveCloudConflict, useSyncStore } from '../hooks/useCloudSync';

const mockAuth: any = { user: { id: 'player-a' } };
const mockGame: any = { saveOwnerId: null, money: 500, netWorth: () => 500, totalEarned: { toNumber: () => 500 }, prestigeCount: 0 };
const mockRead = jest.fn();
const mockCommit = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: {
  rpc: (...args: any[]) => mockCommit(...args),
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => mockRead(), single: () => mockRead() }) }) }),
} }));
jest.mock('../store/authStore', () => ({ useAuthStore: { getState: () => mockAuth } }));
jest.mock('../store/gameStore', () => ({ getFreshGameState: () => ({ money: 500, saveOwnerId: null, ownedProperties: {} }), useGameStore: { getState: () => mockGame,
  setState: (value: any) => Object.assign(mockGame, value) } }));
jest.mock('../store/saveSchema', () => ({ extractGameSave: (state: any) => ({ money: state.money, saveOwnerId: state.saveOwnerId, ownedProperties: state.ownedProperties }) }));
jest.mock('../store/saveMigration', () => ({ SAVE_VERSION: 1, migrateSave: (v: any) => v, normalizeSaveFields: (v: any, current: any) => ({ ...current, ...v }), ensureStateShape: (v: any) => v }));
jest.mock('./ui', () => ({ showToastImperative: jest.fn() }));
jest.mock('../data/shield', () => ({ shieldUntil: () => 0 }));
jest.mock('../hooks/useOfflineEarnings', () => ({ settleOfflineEarnings: jest.fn() }));

const remote = (revision = 3) => ({ data: { save_revision: revision, updated_at: '2026-10-18T10:00:00Z', save_data: { money: 900 } }, error: null });
beforeEach(async () => {
  jest.clearAllMocks(); await AsyncStorage.clear(); mockAuth.user = { id: 'player-a' };
  Object.assign(mockGame, { saveOwnerId: null, money: 500, _hasHydrated: true, ownedProperties: { apartment: { count: 99 } } });
  useSyncStore.setState({ conflict: null, choiceOpen: false, status: 'idle' });
  mockRead.mockResolvedValue(remote());
  mockCommit.mockResolvedValue({ data: { revision: 4, updated_at: '2026-10-18T10:01:00Z' }, error: null });
});
it('opens a comparison without loading or uploading either copy', async () => {
  expect(await pullSave('player-a')).toBe('conflict');
  expect(useSyncStore.getState().choiceOpen).toBe(true);
  expect(mockGame.money).toBe(500);
  expect(await pushSave('player-a')).toBe(false);
  expect(mockCommit).not.toHaveBeenCalled();
  useSyncStore.setState({ choiceOpen: false });
  expect(await pushSave('player-a')).toBe(false);
});
it('backs up both copies before loading cloud progress', async () => {
  await pullSave('player-a');
  expect(await resolveCloudConflict('cloud')).toBe(true);
  const backups = JSON.parse((await AsyncStorage.getItem('empire-save-recovery:player-a'))!);
  expect(backups[0]).toMatchObject({ local: { money: 500 }, cloud: { money: 900 } });
  expect(mockGame.money).toBe(900);
  expect(useSyncStore.getState()).toMatchObject({ conflict: null, choiceOpen: false });
  expect(mockCommit).not.toHaveBeenCalled();
});
it('uses fresh defaults for omitted cloud fields instead of inheriting another local empire', async () => {
  await pullSave('player-a');
  expect(await resolveCloudConflict('cloud')).toBe(true);
  expect(mockGame.ownedProperties).toEqual({});
});
it('requires a new comparison if the cloud revision changes', async () => {
  await pullSave('player-a'); mockRead.mockResolvedValue(remote(4));
  expect(await resolveCloudConflict('cloud')).toBe(false);
  expect(mockGame.money).toBe(500);
  expect(useSyncStore.getState().conflict?.revision).toBe(4);
  expect(await AsyncStorage.getItem('empire-save-recovery:player-a')).toBeNull();
});
it('keeps the choice available when uploading the device copy fails', async () => {
  await pullSave('player-a'); mockCommit.mockResolvedValue({ error: new Error('offline') });
  expect(await resolveCloudConflict('local')).toBe(false);
  expect(useSyncStore.getState()).toMatchObject({ choiceOpen: true, status: 'error', conflict: { revision: 3 } });
  expect(mockGame.money).toBe(500);
});
it('does not apply a save after switching accounts during the request', async () => {
  await pullSave('player-a');
  mockRead.mockImplementation(async () => { mockAuth.user = { id: 'player-b' }; return remote(); });
  expect(await resolveCloudConflict('cloud')).toBe(false);
  expect(mockGame.money).toBe(500);
  expect(mockCommit).not.toHaveBeenCalled();
});
it('does not read or upload unhydrated starter progress', async () => {
  mockGame._hasHydrated = false;
  expect(await pullSave('player-a')).toBe('busy');
  expect(await pushSave('player-a')).toBe(false);
  expect(mockRead).not.toHaveBeenCalled(); expect(mockCommit).not.toHaveBeenCalled();
});
it('does not replace local progress when the recovery backup cannot be written', async () => {
  await pullSave('player-a');
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('storage full'));
  expect(await resolveCloudConflict('cloud')).toBe(false);
  expect(mockGame.money).toBe(500);
  expect(useSyncStore.getState().conflict).not.toBeNull();
});
