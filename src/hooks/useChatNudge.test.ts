import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

const handlers: { broadcast?: () => void; status?: (s: string) => void } = {};
interface MockChannel { on: jest.Mock; subscribe: jest.Mock }
const mockChannel: MockChannel = {
  on: jest.fn((_type: string, _filter: object, cb: () => void): MockChannel => { handlers.broadcast = cb; return mockChannel; }),
  subscribe: jest.fn((cb: (s: string) => void): MockChannel => { handlers.status = cb; return mockChannel; }),
};
const mockCreate = jest.fn((_topic: string, _opts: object) => mockChannel);
const mockRemove = jest.fn(async () => 'ok');
const mockSetAuth = jest.fn(async () => undefined);
jest.mock('../lib/supabase', () => ({ supabase: {
  channel: (topic: string, opts: object) => mockCreate(topic, opts), removeChannel: () => mockRemove(),
  realtime: { setAuth: () => mockSetAuth() },
} }));
import { useChatNudge } from './useChatNudge';

let live = false;
function Probe({ topic, enabled, onNudge }: { topic: string | null; enabled: boolean; onNudge: () => void }) {
  live = useChatNudge(topic, enabled, onNudge);
  return null;
}
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => { jest.clearAllMocks(); live = false; });

it('joins a private topic, reports live, nudges on broadcast and leaves on unmount', async () => {
  const onNudge = jest.fn();
  let r!: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(Probe, { topic: 'world_chat:3', enabled: true, onNudge })); });
  await flush();
  expect(mockCreate).toHaveBeenCalledWith('world_chat:3', { config: { private: true } });
  await act(async () => handlers.status!('SUBSCRIBED'));
  expect(live).toBe(true);
  expect(onNudge).toHaveBeenCalledTimes(1);              // catch-up read on join
  await act(async () => handlers.broadcast!());
  expect(onNudge).toHaveBeenCalledTimes(2);
  await act(async () => handlers.status!('CHANNEL_ERROR'));
  expect(live).toBe(false);                              // back to fast polling
  await act(async () => r.unmount());
  expect(mockRemove).toHaveBeenCalledTimes(1);
});

it('never joins without a topic or while disabled', async () => {
  let r!: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(Probe, { topic: null, enabled: true, onNudge: () => {} })); });
  await act(async () => r.update(React.createElement(Probe, { topic: 'world_chat:3', enabled: false, onNudge: () => {} })));
  await flush();
  expect(mockCreate).not.toHaveBeenCalled();
  expect(live).toBe(false);
  await act(async () => r.unmount());
});
