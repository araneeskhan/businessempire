const mockRpc = jest.fn();
jest.mock('./supabase', () => ({ supabase: { rpc: (name: string) => mockRpc(name) } }));

import { readWorld } from './world';

it('picks up the campaign endpoint after an app session has already fallen back', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-11-23T12:00:00Z'));
  mockRpc.mockReset();
  const oldSnapshot = { account: { supply_convoy_version: 1 } };
  const campaignSnapshot = { account: { campaign_version: 3 } };
  let available = false;
  mockRpc.mockImplementation((name: string) => ({
    abortSignal: async () => name === 'world_campaign_snapshot'
      ? available ? { data: campaignSnapshot } : { error: { code: 'PGRST202' } }
      : { data: oldSnapshot },
  }));
  try {
    expect(await readWorld()).toEqual(oldSnapshot);
    available = true;
    jest.advanceTimersByTime(59_000);
    expect(await readWorld()).toEqual(oldSnapshot);
    expect(mockRpc.mock.calls.filter(([name]) => name === 'world_campaign_snapshot')).toHaveLength(1);
    jest.advanceTimersByTime(1_000);
    expect(await readWorld()).toEqual(campaignSnapshot);
    expect(mockRpc.mock.calls.filter(([name]) => name === 'world_campaign_snapshot')).toHaveLength(2);
  } finally {
    jest.useRealTimers();
  }
});
