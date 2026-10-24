import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, TextInput } from 'react-native';
import { WorldQuantity, WorldWarRoom, type WarRoomSection } from './WorldWarRoom';
import type { WorldAccount, WorldJob } from '../../data/world';
import { resolveMaterial, themes } from '../../theme/skin';

let mockTheme = 'light';
jest.mock('../../theme/skinTheme', () => ({ useSkinThemeName: () => mockTheme,
  useSkinTheme: () => require('../../theme/skin').themes[mockTheme] }));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => Date.UTC(2026, 9, 3, 12) }));
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable, TextInput } = require('react-native');
  const { resolveMaterial, themes } = require('../../theme/skin');
  const panel = (props: any) => React.createElement(View, { style: [{ backgroundColor: resolveMaterial(props.tone ?? themes[mockTheme].panel).face[0] }, props.style] },
    props.title && React.createElement(Text, {}, props.title), props.titleIcon, props.titleRight,
    React.createElement(View, { style: props.bodyStyle }, props.children));
  const button = (props: any) => React.createElement(Pressable, props, props.icon, props.children ?? React.createElement(Text, {}, props.label));
  const copy = (props: any) => React.createElement(Text, props, props.children);
  const surface = (props: any) => React.createElement(View, { style: props.style },
    React.createElement(View, { style: props.contentStyle }, props.children));
  return { TroopPortrait: () => null, Icon3D: () => null, Slot3D: () => null, Badge3D: copy, Divider3D: () => null,
    glyphOn: () => 'paper', Surface3D: surface, Panel: panel, Btn3D: button, IconBtn3D: button,
    Caption: copy, Label: copy, Value: copy, ValueSm: copy,
    T3D: (props: any) => React.createElement(Text, props, props.children), Input3D: (props: any) => React.createElement(TextInput, props),
    Bar3D: (props: any) => React.createElement(View, props),
    Well: (props: any) => React.createElement(View, { style: props.style }, React.createElement(View, { style: props.contentStyle }, props.children)),
    Tabs3D: (props: any) => React.createElement(View, {}, props.tabs.map((tab: any) => React.createElement(Pressable,
      { key: tab.key, accessibilityLabel: tab.label, onPress: () => props.onChange(tab.key) }, React.createElement(Text, {}, tab.label)))),
  };
});
jest.mock('./CommandBase', () => ({ CommandBase: () => null }));
jest.mock('lucide-react-native', () => {
  const icons: Record<string, () => null> = {};
  for (const name of ['ArrowLeft', 'ArrowDownLeft', 'ArrowUpRight', 'ArrowRight', 'Building2', 'Check', 'ChevronRight', 'Clock3', 'Crosshair', 'Eye',
    'Flag', 'HeartPulse', 'LockKeyhole', 'Map', 'Minus', 'Plus', 'Shield', 'Swords', 'Wallet']) icons[name] = () => null;
  return icons;
});
jest.mock('react-native-svg', () => {
  const React = require('react'), { View } = require('react-native');
  const graphic = ({ children }: { children?: React.ReactNode }) => React.createElement(View, {}, children);
  return { __esModule: true, default: graphic, Circle: graphic, Ellipse: graphic, G: graphic, Path: graphic, Rect: graphic };
});

const account = (changes: Partial<WorldAccount> = {}): WorldAccount => ({ player_code: 'BE-ALICE', world_id: 1, x: 12, y: 24,
  credits: 3000, supplies: 100, troops: { infantry: 20, armor: 0, artillery: 0, spy: 2 }, wounded: { infantry: 3, armor: 0, artillery: 0, spy: 0 },
  fort_level: 1, raids: false, duels: true, shield_until: '', raid_lock_until: '', wins: 0, losses: 0, properties: [],
  barracks_level: 1, hospital_level: 1, weapons_level: 0, armor_level: 0, logistics_level: 0, defense_posture: 'balanced',
  power: 82, available_power: 82, escrow_credits: 0, trained_total: 20, troops_killed: 0, troops_lost: 0, credits_spent: 0,
  looted_total: 0, looted_lost: 0, ...changes });
const job = (id: string): WorldJob => ({ id, kind: 'train', status: 'outbound', target_code: null, target_name: '',
  started_at: '2026-10-03T12:00:00Z', due_at: '2026-10-03T12:01:00Z', army: { infantry: 5, armor: 0, artillery: 0, spy: 0 },
  unit: 'infantry', count: 5, from_x: 12, from_y: 24, to_x: 12, to_y: 24 });
const props = (section: WarRoomSection = 'command') => ({ account: account(), jobs: [] as WorldJob[], incoming: [], journal: [],
  busy: false, offset: 0, initialSection: section, routeSeq: 0, onAction: jest.fn().mockResolvedValue(true), onEngagement: jest.fn(), onMap: jest.fn(), onReports: jest.fn() });
let renderer: ReactTestRenderer | undefined;
let quiet: jest.SpyInstance;
function textOf(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(' ');
  return node && typeof node === 'object' ? textOf((node as { children?: unknown }).children) : '';
}
const text = () => textOf(renderer!.toJSON());
const button = (label: string) => {
  const found = renderer!.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
  expect(found).toBeDefined(); return found;
};
beforeEach(() => { mockTheme = 'light'; quiet = jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; quiet.mockRestore(); });

it('uses the verified roster and keeps map/report shortcuts in the shared flow', async () => {
  const handlers = props();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  expect(text()).toContain('Garrison Overview'); expect(text()).toContain('82'); expect(text()).toMatch(/88\s*%/);
  await act(async () => button('Tactical map').props.onPress());
  await act(async () => button('Battle reports').props.onPress());
  expect(handlers.onMap).toHaveBeenCalledTimes(1); expect(handlers.onReports).toHaveBeenCalledTimes(1);
  expect(handlers.onAction).not.toHaveBeenCalled();
});
it('saves absolute home reserves through the shared authoritative command', async () => {
  const handlers = props();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  const preset = renderer!.root.findAll(n => n.props.label === '50% of ready' && typeof n.props.onPress === 'function')[0];
  await act(async () => preset.props.onPress());
  await act(async () => button('Save reserve orders').props.onPress());
  expect(handlers.onAction).toHaveBeenCalledWith('reserve', { army: { infantry: 10, armor: 0, artillery: 0, spy: 1 } }, 'Home reserves updated');
});
it('confirms recall and never offers it for an already returning march', async () => {
  const handlers = { ...props(), jobs: [{ ...job('march'), kind: 'raid' as const }] };
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  await act(async () => button('Recall formation').props.onPress());
  expect(handlers.onAction).not.toHaveBeenCalled();
  expect(text()).toContain('not refunded');
  await act(async () => button('Confirm withdrawal').props.onPress());
  expect(handlers.onAction).toHaveBeenCalledWith('recall', { job_id: 'march' }, 'Formation returning');
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, jobs: [{ ...handlers.jobs[0], status: 'returning' }] })));
  expect(text()).not.toContain('Recall formation');
});
it('uses game-style section cards and keeps the parent drill-down header synchronized', async () => {
  const handlers = { ...props(), onSectionChange: jest.fn(), onOperations: jest.fn(), unreadReports: 2 };
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  expect(button('Barracks').props.material).toBe('paperRaised');
  expect(button('Facilities & Research').props.material).toBe('paperRaised');
  await act(async () => button('Joint Operations').props.onPress());
  expect(handlers.onOperations).toHaveBeenCalledTimes(1);
  await act(async () => button('Battle Reports, 2 needs attention').props.onPress());
  expect(handlers.onReports).toHaveBeenCalledTimes(1);
  await act(async () => button('Barracks').props.onPress());
  expect(handlers.onSectionChange).toHaveBeenCalledWith('training');
  expect(text()).toContain('Recruitment academy');
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, routeSeq: 1 })));
  expect(text()).toContain('Garrison Overview');
  expect(handlers.onAction).not.toHaveBeenCalled();
});
it('recruits the quoted quantity through the existing military action', async () => {
  const handlers = props('training');
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  expect(text()).toContain('Barracks level 2 required'); expect(text()).toContain('Barracks level 3 required');
  await act(async () => button('Select 25 Infantry').props.onPress());
  expect(text()).toContain('500'); expect(button('Recruit troops').props.disabled).toBe(false);
  await act(async () => button('Recruit troops').props.onPress());
  expect(handlers.onAction).toHaveBeenCalledWith('train', { unit: 'infantry', count: 25 }, 'Training started');
});
it('disables recruitment for queue, capacity, credit and server-busy constraints', async () => {
  const handlers = props('training');
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, { ...handlers, jobs: [job('a'), job('b')] })); });
  expect(text()).toContain('All facility slots occupied'); expect(button('Recruit troops').props.disabled).toBe(true);
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, account: account({ credits: 0 }) })));
  expect(text()).toContain('100 more credits needed'); expect(button('Recruit troops').props.disabled).toBe(true);
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, account: account({ troops: { infantry: 1000, armor: 0, artillery: 0, spy: 0 } }) })));
  expect(text()).toContain('Roster capacity reached'); expect(button('Recruit troops').props.disabled).toBe(true);
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, busy: true })));
  expect(button('Recruit troops').props.disabled).toBe(true); expect(handlers.onAction).not.toHaveBeenCalled();
});
it('caps treatment to real wounds and keeps deep links synchronized', async () => {
  const handlers = props();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  await act(async () => button('Recruit').props.onPress());
  expect(text()).toContain('Recruitment academy');
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, initialSection: 'medical', routeSeq: 1 })));
  expect(text()).toContain('Recovery ward');
  await act(async () => button('Begin treatment').props.onPress());
  expect(handlers.onAction).toHaveBeenCalledWith('heal', { unit: 'infantry', count: 3 }, 'Treatment started');
  await act(async () => button('Recruit').props.onPress());
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, initialSection: 'medical', routeSeq: 2 })));
  expect(text()).toContain('Recovery ward');
});
it('retains facility unlocks and the single-project restriction', async () => {
  const handlers = props('development');
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  expect(text()).toContain('Research division'); expect(button('Upgrade to level 1').props.disabled).toBe(true);
  await act(async () => button('Upgrade to level 2').props.onPress());
  expect(handlers.onAction).toHaveBeenCalledWith('upgrade', { upgrade_key: 'barracks' }, 'Barracks project started');
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, jobs: [{ ...job('u'), kind: 'upgrade', upgrade_key: 'barracks', upgrade_level: 2 }] })));
  expect(text()).toContain('Development slot occupied'); expect(button('Upgrade to level 2').props.disabled).toBe(true);
});
it('renders different light and dark surfaces without changing army values', async () => {
  const handlers = props();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  const root = () => renderer!.root.findAll(n => n.props.style && StyleSheet.flatten(n.props.style)?.backgroundColor === resolveMaterial(themes[mockTheme as 'light' | 'dark'].panel).face[0]);
  expect(root().length).toBeGreaterThan(0);
  expect(button('Barracks').props.material).toBe('paperRaised');
  mockTheme = 'dark';
  await act(async () => renderer!.update(React.createElement(WorldWarRoom, { ...handlers, routeSeq: 1 })));
  expect(root().length).toBeGreaterThan(0); expect(text()).toContain('82'); expect(handlers.onAction).not.toHaveBeenCalled();
  expect(button('Barracks').props.material).toBe('steel');
});
it('bounds shared troop input to a valid integer even with invalid limits', async () => {
  const onChange = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldQuantity, { value: 5, max: 10, onChange })); });
  const input = () => renderer!.root.findAll(n => n.type === TextInput)[0];
  await act(async () => input().props.onChangeText('999'));
  expect(onChange).toHaveBeenLastCalledWith(10);
  await act(async () => input().props.onChangeText('abc'));
  expect(onChange).toHaveBeenLastCalledWith(0);
  await act(async () => renderer!.update(React.createElement(WorldQuantity, { value: 5, max: -2, onChange })));
  expect(input().props.value).toBe('0'); expect(button('Increase Troop quantity').props.disabled).toBe(true);
  await act(async () => renderer!.update(React.createElement(WorldQuantity, { value: NaN, max: Infinity, onChange })));
  expect(input().props.value).toBe('0');
  await act(async () => renderer!.update(React.createElement(WorldQuantity, { value: 1000, max: 2000, onChange })));
  await act(async () => input().props.onChangeText('2000'));
  expect(onChange).toHaveBeenLastCalledWith(2000); expect(input().props.maxLength).toBe(4);
});
it('opens true troop states and recruitment from a detail view without issuing a command', async () => {
  const handlers = { ...props(), onSectionChange: jest.fn(), jobs: [job('training'),{ ...job('healing'),kind: 'heal' as const }] };
  await act(async () => { renderer = TestRenderer.create(React.createElement(WorldWarRoom, handlers)); });
  await act(async () => button('Inspect Infantry').props.onPress());
  expect(text()).toContain('Troop states'); expect(text()).toContain('Battle contribution');
  expect(text()).toContain('Loot capacity per survivor'); expect(text()).not.toContain('Critical');
  expect(handlers.onAction).not.toHaveBeenCalled();
  await act(async () => button('Back to army').props.onPress());
  expect(text()).toContain('Army roster');
  await act(async () => button('Inspect Armor').props.onPress());
  expect(text()).toContain('Unlocks at barracks level 2');
  await act(async () => button('Expand barracks').props.onPress());
  expect(handlers.onSectionChange).toHaveBeenCalledWith('development'); expect(text()).toContain('Base development');
  expect(handlers.onAction).not.toHaveBeenCalled();
});
