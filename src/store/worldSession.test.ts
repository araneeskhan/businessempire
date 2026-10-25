import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { useWorldSession } from '../hooks/useWorldSession';
import { useAuthStore } from './authStore';
import { useWorldInbox } from './worldStore';
import { commandWorld, enrollWorldEstate, readWorld, worldRequestId } from '../lib/world';
import { emptyWorldArmy, type WorldAccount, type WorldSnapshot } from '../data/world';
import { WORLD_MILITARY_VERSION } from '../data/worldMilitary';

jest.mock('./authStore', () => ({ useAuthStore: require('zustand').create(() => ({ user: { id: 'alice' } })) }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('../lib/world', () => ({ readWorld: jest.fn(), enrollWorldEstate: jest.fn(), commandWorld: jest.fn(), enterWorld: jest.fn(),
  worldRequestId: jest.fn(), WorldUnavailableError: class extends Error {} }));

const T0 = Date.UTC(2026, 9, 2, 12);
const snapshot = (seconds: number, infantry: number): WorldSnapshot => {
  const account: WorldAccount = { player_code: 'ALICE', world_id: 1, x: 48, y: 48,
    credits: 3000, supplies: 300, troops: { ...emptyWorldArmy(), infantry }, wounded: emptyWorldArmy(),
    fort_level: 1, raids: false, duels: false, shield_until: '', raid_lock_until: '', wins: 0, losses: 0,
    properties: [], barracks_level: 1, hospital_level: 1, weapons_level: 0, armor_level: 0, logistics_level: 0,
    defense_posture: 'balanced', power: infantry * 4, available_power: infantry * 4, escrow_credits: 0,
    trained_total: infantry, troops_killed: 0, troops_lost: 0, credits_spent: 0, looted_total: 0, looted_lost: 0 };
  return { server_now: new Date(T0 + seconds * 1000).toISOString(), account,
    jobs: [], incoming: [], reports: [], journal: [], military_version: WORLD_MILITARY_VERSION };
};
const sessions = new Map<string, ReturnType<typeof useWorldSession>>();
function Probe({ name }: { name: string }) { sessions.set(name, useWorldSession()); return null; }
const tree = () => React.createElement(React.Fragment, null, ...['army', 'map'].map(name => React.createElement(Probe, { key: name, name })));
let renderer: ReactTestRenderer | undefined;
let quiet: jest.SpyInstance;

beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(T0); jest.clearAllMocks(); sessions.clear();
  useAuthStore.setState({ user: { id: 'alice' } as NonNullable<ReturnType<typeof useAuthStore.getState>['user']> });
  useWorldInbox.setState({ userId: null, snapshot: null, readThrough: '', activityReadThrough: '', serverOffset: 0 });
  (readWorld as jest.Mock).mockReset().mockResolvedValue(snapshot(0, 10));
  (commandWorld as jest.Mock).mockReset().mockResolvedValue({});
  (enrollWorldEstate as jest.Mock).mockReset().mockResolvedValue(null);
  (worldRequestId as jest.Mock).mockReturnValue('request-1');
  quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined; quiet.mockRestore(); jest.useRealTimers();
});

describe('Army and map session integration', () => {
  it('automatically enrolls a signed-in player whose first snapshot has no estate',async()=>{
    (readWorld as jest.Mock).mockResolvedValueOnce({...snapshot(0,0),account:null}).mockResolvedValue(snapshot(1,30));
    await act(async()=>{renderer=TestRenderer.create(React.createElement(Probe,{name:'map'}));});
    expect(enrollWorldEstate).toHaveBeenCalledTimes(1);
    expect(sessions.get('map')!.snapshot?.account?.troops.infantry).toBe(30);
  });
  it('keeps old-server snapshots readable but blocks tactical commands', async () => {
    (readWorld as jest.Mock).mockResolvedValue({ ...snapshot(0, 10), military_version: 2 });
    await act(async () => { renderer = TestRenderer.create(tree()); });
    expect(sessions.get('army')!.snapshot?.account?.troops.infantry).toBe(10);
    await act(async () => { expect(await sessions.get('map')!.run('reserve', { army: emptyWorldArmy() })).toBe(false); });
    expect(commandWorld).not.toHaveBeenCalled();
  });
  it('shares one roster after refresh and a command through either entry point', async () => {
    await act(async () => { renderer = TestRenderer.create(tree()); });
    expect(sessions.get('army')!.snapshot).toBe(sessions.get('map')!.snapshot);
    (readWorld as jest.Mock).mockResolvedValue(snapshot(10, 20));
    await act(async () => { await sessions.get('map')!.run('train', { unit: 'infantry', count: 10 }); });
    expect(sessions.get('army')!.snapshot?.account?.troops.infantry).toBe(20);
    expect(sessions.get('army')!.snapshot).toBe(sessions.get('map')!.snapshot);
    expect(commandWorld).toHaveBeenCalledWith('train', expect.objectContaining({ unit: 'infantry', count: 10 }), 'request-1');
  });
  it('does not let a slow map read roll back newer Army progress', async () => {
    let resolve!: (data: WorldSnapshot) => void;
    (readWorld as jest.Mock).mockImplementationOnce(() => new Promise(r => { resolve = r; })).mockResolvedValue(snapshot(20, 30));
    await act(async () => { renderer = TestRenderer.create(tree()); });
    await act(async () => { resolve(snapshot(10, 15)); });
    expect(sessions.get('army')!.snapshot?.account?.troops.infantry).toBe(30);
    expect(sessions.get('map')!.snapshot?.account?.troops.infantry).toBe(30);
  });
  it('ignores outstanding responses when the player signs out', async () => {
    let resolve!: (data: WorldSnapshot) => void;
    (readWorld as jest.Mock).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
    await act(async () => { renderer = TestRenderer.create(React.createElement(Probe, { name: 'army' })); });
    await act(async () => { useAuthStore.setState({ user: null }); });
    await act(async () => { resolve(snapshot(10, 20)); });
    expect(sessions.get('army')!.snapshot).toBeNull();
    expect(useWorldInbox.getState().snapshot).toBeNull();
  });
  it('reuses the idempotency key for an uncertain command retry', async () => {
    await act(async () => { renderer = TestRenderer.create(React.createElement(Probe, { name: 'army' })); });
    (commandWorld as jest.Mock).mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValueOnce({});
    const payload = { unit: 'infantry', count: 10 };
    await act(async () => { expect(await sessions.get('army')!.run('train', payload)).toBe(false); });
    await act(async () => { expect(await sessions.get('army')!.run('train', payload)).toBe(true); });
    const calls = (commandWorld as jest.Mock).mock.calls;
    expect(calls[0]).toEqual(calls[1]);
    expect(worldRequestId).toHaveBeenCalledTimes(1);
  });
});
