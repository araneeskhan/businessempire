import AsyncStorage from '@react-native-async-storage/async-storage';
import { isFreshLocalSave, pullSave, pushSave, resolveCloudConflict, restoreSavedCopy, useSyncStore } from '../hooks/useCloudSync';

const mockAuth: any = { user: { id: 'player-a' } };
const mockGame: any = { saveOwnerId: null, money: 500, netWorth: () => 500, totalEarned: { toNumber: () => 500 }, prestigeCount: 0 };
const mockRead = jest.fn();
const mockCommit = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: {
  rpc: (...args: any[]) => mockCommit(...args),
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => mockRead(), single: () => mockRead() }) }) }),
} }));
jest.mock('../store/authStore', () => ({ useAuthStore: { getState: () => mockAuth } }));
jest.mock('../store/gameStore', () => ({ getFreshGameState: () => ({ money: 500, saveOwnerId: null, ownedProperties: {}, prestigeCount: 0, xp: 0, gameStartTime: 1 }), useGameStore: { getState: () => mockGame,
  setState: (value: any) => Object.assign(mockGame, value) } }));
jest.mock('../store/saveSchema', () => ({ extractGameSave: (state: any) => ({ money: state.money, saveOwnerId: state.saveOwnerId, ownedProperties: state.ownedProperties,
  prestigeCount: state.prestigeCount, xp: state.xp, gameStartTime: state.gameStartTime }) }));
jest.mock('../store/saveMigration', () => ({ SAVE_VERSION: 1, migrateSave: (v: any) => v, normalizeSaveFields: (v: any, current: any) => ({ ...current, ...v }), ensureStateShape: (v: any) => v }));
jest.mock('./ui', () => ({ showToastImperative: jest.fn() }));
jest.mock('../data/shield', () => ({ shieldUntil: () => 0 }));
jest.mock('../store/throttledStorage', () => ({ throttledStorage: { flush: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../hooks/useOfflineEarnings', () => ({ settleOfflineEarnings: jest.fn() }));

const remote = (revision = 3) => ({ data: { save_revision: revision, updated_at: '2026-10-18T10:00:00Z', save_data: { money: 900 } }, error: null });
beforeEach(async () => {
  jest.clearAllMocks(); await AsyncStorage.clear(); mockAuth.user = { id: 'player-a' };
  Object.assign(mockGame, { saveOwnerId: null, money: 500, _hasHydrated: true, xp: 0, prestigeCount: 0, gameStartTime: 1, ownedProperties: { apartment: { count: 99 } } });
  useSyncStore.setState({ conflict: null, choiceOpen: false, status: 'idle' });
  mockRead.mockResolvedValue(remote());
  mockCommit.mockResolvedValue({ data: { revision: 4, updated_at: '2026-10-18T10:01:00Z' }, error: null });
});
it('keeps unrelated guest progress available for explicit comparison without opening a popup', async () => {
  expect(await pullSave('player-a')).toBe('conflict');
  expect(useSyncStore.getState().choiceOpen).toBe(false);
  expect(mockGame.money).toBe(500);
  expect(await pushSave('player-a')).toBe(false);
  expect(mockCommit).not.toHaveBeenCalled();
  useSyncStore.setState({ choiceOpen: false });
  expect(await pushSave('player-a')).toBe(false);
});
it('loads a returning player on a genuinely fresh device after making a recovery backup', async () => {
  mockGame.ownedProperties = {};
  expect(await pullSave('player-a')).toBe('loaded');
  expect(mockGame.money).toBe(900);
  expect(mockGame.saveOwnerId).toBe('player-a');
  expect(useSyncStore.getState()).toMatchObject({ conflict: null, choiceOpen: false, status: 'saved' });
  expect(JSON.parse((await AsyncStorage.getItem('empire-save-recovery:player-a'))!)[0]).toMatchObject({ local: { money: 500 }, cloud: { money: 900 } });
  expect(mockCommit).not.toHaveBeenCalled();
});
it('falls back to a choice if the player makes progress during the cloud check', async () => {
  mockGame.ownedProperties = {};
  mockRead.mockResolvedValueOnce(remote()).mockImplementationOnce(async () => { mockGame.ownedProperties = { apartment: { count: 1 } }; return remote(); });
  expect(await pullSave('player-a')).toBe('conflict');
  expect(mockGame.money).toBe(500);
  expect(mockGame.ownedProperties.apartment.count).toBe(1);
});
it('loads the latest validated cloud revision when it changes during the check', async () => {
  mockGame.ownedProperties = {};
  mockRead.mockResolvedValueOnce(remote()).mockResolvedValueOnce(remote(4));
  expect(await pullSave('player-a')).toBe('loaded');
  expect(await AsyncStorage.getItem('empire-cloud-revision:player-a')).toBe('4');
  expect(mockGame.money).toBe(900);
});
it('does not automatically restore if the recovery backup fails', async () => {
  mockGame.ownedProperties = {};
  (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('storage full'));
  expect(await pullSave('player-a')).toBe('error');
  expect(mockGame.money).toBe(500);
  expect(mockCommit).not.toHaveBeenCalled();
});
it('does not automatically restore when the signed-in account changes mid-check', async () => {
  mockGame.ownedProperties = {};
  mockRead.mockResolvedValueOnce(remote()).mockImplementationOnce(async () => { mockAuth.user = { id: 'player-b' }; return remote(); });
  expect(await pullSave('player-a')).toBe('error');
  expect(mockGame.money).toBe(500);
});
it('treats unknown gameplay differences and a different account as real progress', () => {
  const fresh = { saveOwnerId: null, money: 500, troops: {}, tutorialStep: 0 };
  expect(isFreshLocalSave({ ...fresh, tutorialStep: 3 }, fresh)).toBe(true);
  expect(isFreshLocalSave({ ...fresh, troops: { infantry: 1 } }, fresh)).toBe(false);
  expect(isFreshLocalSave({ ...fresh, saveOwnerId: 'other' }, fresh)).toBe(false);
});
it('keeps an explicit restore request as a choice even on a fresh device', async () => {
  mockGame.ownedProperties = {};
  expect(await pullSave('player-a', { prompt: true })).toBe('conflict');
  expect(mockGame.money).toBe(500);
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
  expect(useSyncStore.getState()).toMatchObject({ choiceOpen: false, status: 'error', conflict: { revision: 3 } });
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

it('keeps the more advanced same-account device copy even with less cash', async () => {
  Object.assign(mockGame, { saveOwnerId: 'player-a', prestigeCount: 2, xp: 1200 });
  mockRead.mockResolvedValue({ ...remote(), data: { ...remote().data, save_data: { money: 900, xp: 5000, prestigeCount: 1 } } });
  expect(await pullSave('player-a')).toBe('kept_local');
  expect(mockCommit).toHaveBeenCalledWith('commit_game_save', expect.objectContaining({
    expected_revision: 3, payload: expect.objectContaining({ saveOwnerId: 'player-a', prestigeCount: 2 }),
  }));
  expect(mockGame.money).toBe(500);
  expect(useSyncStore.getState()).toMatchObject({ conflict: null, choiceOpen: false, status: 'saved' });
  expect(await AsyncStorage.getItem('empire-cloud-revision:player-a')).toBe('4');
});

it('selects the cloud copy for matching milestones and keeps the resolved revision on next login', async () => {
  Object.assign(mockGame, { saveOwnerId: 'player-a', xp: 1500, money: 1500 });
  mockRead.mockResolvedValue({ ...remote(), data: { ...remote().data, save_data: { money: 900, xp: 1500, prestigeCount: 0 } } });
  expect(await pullSave('player-a')).toBe('loaded');
  expect(mockGame.money).toBe(900);
  expect(await pullSave('player-a')).toBe('kept_local');
  expect(useSyncStore.getState().choiceOpen).toBe(false);
  expect(mockCommit).not.toHaveBeenCalled();
});

it('resolves a stale revision during upload without opening the comparison', async () => {
  Object.assign(mockGame, { saveOwnerId: 'player-a' });
  await AsyncStorage.setItem('empire-cloud-revision:player-a', '3');
  expect(await pullSave('player-a')).toBe('kept_local');
  mockCommit.mockResolvedValueOnce({ data: { conflict: true, revision: 4, updated_at: remote().data.updated_at,
    save_data: { money: 1200, xp: 1 } }, error: null });
  mockRead.mockResolvedValue({ ...remote(4), data: { ...remote(4).data, save_data: { money: 1200, xp: 1 } } });
  expect(await pushSave('player-a')).toBe(true);
  expect(mockGame.money).toBe(1200);
  expect(useSyncStore.getState()).toMatchObject({ conflict: null, choiceOpen: false, status: 'saved' });
  const backups = JSON.parse((await AsyncStorage.getItem('empire-save-recovery:player-a'))!);
  expect(backups[0]).toMatchObject({ local: { money: 500 }, cloud: { money: 1200 } });
});

it('does not upload a device copy that belongs to another account', async () => {
  mockGame.saveOwnerId = 'player-b';
  expect(await pullSave('player-a')).toBe('conflict');
  expect(await resolveCloudConflict('local')).toBe(false);
  expect(mockCommit).not.toHaveBeenCalled();
});

it('keeps an explicitly restored device backup when the cloud changes during upload', async () => {
  mockGame.saveOwnerId = 'player-a';
  mockGame.xp = 9000;
  mockCommit.mockResolvedValue({ data: { conflict: true, revision: 4, updated_at: remote().data.updated_at,
    save_data: { money: 1200, xp: 9000 } }, error: null });
  expect(await restoreSavedCopy('player-a', { money: 450, xp: 500 })).toBe('local');
  expect(mockGame).toMatchObject({ money: 450, xp: 500 });
  expect(useSyncStore.getState()).toMatchObject({ choiceOpen: false, conflict: { revision: 4 } });
  expect(await pushSave('player-a')).toBe(false);
});
