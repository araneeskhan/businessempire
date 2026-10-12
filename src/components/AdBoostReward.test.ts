import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { useAdBoost, type AdBoostHandle } from '../hooks/useAdBoost';
import { __resetAdProvider } from '../lib/rewardedAds';

const mockGrant = jest.fn(() => true), mockToast = jest.fn(), mockGranted = jest.fn();
const mockState = { saveOwnerId: 'player-a', boostUsesLeft: () => 3, grantBoost: mockGrant };
jest.mock('../store/gameStore', () => ({ useGameStore: Object.assign(
  (selector: any) => selector(mockState), { getState: () => mockState },
) }));
jest.mock('./ui/Toast', () => ({ useToast: () => ({ show: mockToast }) }));
jest.mock('../theme/haptics', () => ({ haptics: { warning: jest.fn(), success: jest.fn() } }));
let handle: AdBoostHandle, deliver: () => void, renderer: ReactTestRenderer;
function Harness() { handle = useAdBoost('turbo', { onGranted: mockGranted }); return null; }
beforeEach(async () => {
  jest.clearAllMocks(); mockState.saveOwnerId = 'player-a';
  __resetAdProvider({ name: 'controlled', show: async callback => {
    deliver = callback!; return { status: 'pending' };
  } });
  await act(async () => { renderer = TestRenderer.create(React.createElement(Harness)); });
});
afterEach(async () => { await act(async () => renderer.unmount()); __resetAdProvider(); });
it('applies delayed confirmation once after the button unlocks', async () => {
  await act(async () => { await handle.run(); });
  expect(handle.busy).toBe(false); expect(mockGrant).not.toHaveBeenCalled();
  await act(async () => { deliver(); deliver(); });
  expect(mockGrant).toHaveBeenCalledTimes(1);
  expect(mockGrant).toHaveBeenCalledWith('turbo');
  expect(mockGranted).toHaveBeenCalledTimes(1);
});
it('never credits a delayed confirmation to another account', async () => {
  await act(async () => { await handle.run(); });
  mockState.saveOwnerId = 'player-b';
  await act(async () => deliver());
  expect(mockGrant).not.toHaveBeenCalled(); expect(mockGranted).not.toHaveBeenCalled();
});
it('preserves a confirmed reward after unmount, without calling obsolete screen callbacks', async () => {
  await act(async () => { await handle.run(); renderer.unmount(); });
  const notifications = mockToast.mock.calls.length;
  deliver();
  expect(mockGrant).toHaveBeenCalledTimes(1);
  expect(mockGranted).not.toHaveBeenCalled();
  expect(mockToast).toHaveBeenCalledTimes(notifications);
});
