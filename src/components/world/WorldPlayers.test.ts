import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { WorldPlayers } from './WorldPlayers';
import { readAtlasPlayers, readWorldPlayers, WorldUnavailableError } from '../../lib/world';
import type { WorldEstate, WorldPlayerPage } from '../../data/world';

jest.mock('../../lib/world', () => ({ readAtlasPlayers: jest.fn(), readWorldPlayers: jest.fn(), WorldUnavailableError: class extends Error {} }));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => Date.UTC(2026, 9, 3, 12) }));
jest.mock('./EstateArt', () => ({ EstateArt: () => null }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('lucide-react-native', () => ({ ChevronLeft: () => null, ChevronRight: () => null, RefreshCw: () => null, Users: () => null, X: () => null }));
jest.mock('../ui3d', () => {
  const React = require('react'), { Pressable, Text } = require('react-native');
  return { Caption: Text, Label: Text, ValueSm: Text, useInk: () => ({ good: '#248568', muted: '#7E9394' }),
    IconBtn3D: (props: object) => React.createElement(Pressable, props) };
});

const estate = (name: string): WorldEstate => ({ player_code: name.toUpperCase(), username: name, empire_name: `${name} Empire`,
  avatar_id: 'don', world_id: 1, x: 25, y: 60, power: 100, wealth_tier: 'Growing', properties: ['skyscraper'],
  mine: false, friend: false, raids: false, duels: true, shield_until: '', net_worth: '2500000' });
let renderer: ReactTestRenderer | undefined;
let quiet: jest.SpyInstance;
const props = () => ({ owner: 'alice', worldId: 1, active: true, offset: 0, maxHeight: 260, onSelect: jest.fn(), onClose: jest.fn() });
function textOf(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  return node && typeof node === 'object' ? textOf((node as { children?: unknown }).children) : '';
}
const text = () => textOf(renderer!.toJSON());
const press = (label: string) => {
  const button = renderer!.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  expect(button).toBeDefined();
  button.props.onPress();
};
beforeEach(() => {
  jest.useFakeTimers(); jest.clearAllMocks();
  (readWorldPlayers as jest.Mock).mockReset().mockResolvedValue({ estates: [estate('Bob')], has_more: true });
  quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined; quiet.mockRestore(); jest.useRealTimers();
});

it('renders real estate details and pages without accumulating unbounded markers', async () => {
  const handlers = props();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldPlayers, handlers)); });
  expect(text()).toContain('Bob'); expect(text()).toContain('net worth');
  await act(async () => press("Visit Bob's empire"));
  expect(handlers.onSelect).toHaveBeenCalledWith(estate('Bob'));
  (readWorldPlayers as jest.Mock).mockResolvedValue({ estates: [estate('Carol')], has_more: false });
  await act(async () => press('Next player page'));
  expect(readWorldPlayers).toHaveBeenLastCalledWith(24);
  expect(text()).toContain('Carol'); expect(text()).not.toContain('Bob');
  await act(async () => press('Previous player page'));
  expect(readWorldPlayers).toHaveBeenLastCalledWith(0);
});
it('ignores an outstanding response from the previous player identity', async () => {
  let resolve!: (page: WorldPlayerPage) => void;
  (readWorldPlayers as jest.Mock).mockImplementationOnce(() => new Promise(r => { resolve = r; }))
    .mockResolvedValue({ estates: [estate('Carol')], has_more: false });
  const handlers = props();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldPlayers, handlers)); });
  await act(async () => renderer!.update(React.createElement(WorldPlayers, { ...handlers, owner: 'dave' })));
  await act(async () => resolve({ estates: [estate('Bob')], has_more: true }));
  expect(text()).toContain('Carol'); expect(text()).not.toContain('Bob');
});
it('pauses network work when inactive and never overlaps slow page reads', async () => {
  let resolve!: (page: WorldPlayerPage) => void;
  (readWorldPlayers as jest.Mock).mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  const handlers = props();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldPlayers, handlers)); });
  await act(async () => jest.advanceTimersByTime(60_000));
  expect(readWorldPlayers).toHaveBeenCalledTimes(1);
  await act(async () => resolve({ estates: [], has_more: false }));
  await act(async () => renderer!.update(React.createElement(WorldPlayers, { ...handlers, active: false })));
  await act(async () => jest.advanceTimersByTime(90_000));
  expect(readWorldPlayers).toHaveBeenCalledTimes(1);
});
it('shows deployment errors and an honest empty state rather than fabricated players', async () => {
  (readWorldPlayers as jest.Mock).mockRejectedValueOnce(new WorldUnavailableError());
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldPlayers, props())); });
  expect(text()).toContain('updated supabase/world.sql');
  (readWorldPlayers as jest.Mock).mockResolvedValue({ estates: [], has_more: false });
  await act(async () => press('Refresh player estates'));
  expect(text()).toContain('No other estates yet');
  expect(text()).not.toContain('Bob');
});
it('browses every world with server cursors without filtering out foreign estates',async()=>{
  const foreign={...estate('Bob'),world_id:2},cursor={world_id:2,x:25,y:60};
  (readAtlasPlayers as jest.Mock).mockResolvedValueOnce({estates:[foreign],has_more:true,scope:'global',next_cursor:cursor})
    .mockResolvedValue({estates:[{...estate('Carol'),world_id:3}],has_more:false,scope:'global',next_cursor:null});
  const handlers={...props(),global:true};
  await act(async()=>{renderer=TestRenderer.create(React.createElement(WorldPlayers,handlers));});
  expect(text()).toContain('All worlds');expect(text()).toContain('Bob');
  await act(async()=>press("Visit Bob's empire"));expect(handlers.onSelect).toHaveBeenCalledWith(foreign);
  await act(async()=>press('Next player page'));
  expect(readAtlasPlayers).toHaveBeenLastCalledWith(cursor,24);expect(text()).toContain('Carol');
});
