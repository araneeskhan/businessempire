import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { HubPlaces } from './HubPlaces';
import { SceneCameraTools } from './SceneCameraTools';
import type { HubPlace } from '../../data/hubNavigation';
import { setLanguage, t } from '../../i18n';

const mockClock = jest.fn(() => 1000);
jest.mock('../../theme/haptics',()=>({haptics:{tap:jest.fn()}}));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => mockClock() }));
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable, TextInput } = require('react-native');
  const copy = ({ children, localize, ...props }: any) => React.createElement(Text, props,
    localize && typeof children === 'string' ? require('../../i18n').t(children) : children);
  return { T3D: copy, Caption: copy, SearchField3D: TextInput,
    Btn3D: ({ label, accessibilityLabel, children, sublabel, icon, trailing, ...props }: any) => React.createElement(Pressable,
      { ...props, accessibilityLabel: accessibilityLabel ?? label }, icon, label, sublabel, children, trailing),
    IconBtn3D: ({ icon, ...props }: any) => React.createElement(Pressable, props, icon),
    Modal3D: ({ visible, children, headerContent, footer, onClose }: any) => visible ? React.createElement(View,
      { testID: 'places-dialog', onClose }, React.createElement(View,{testID:'pinned-search'},headerContent), children, footer) : null,
  };
});

let tree: ReactTestRenderer | undefined;
const items: HubPlace[] = [
  { id: 'barracks', title: 'Barracks', description: 'Recruit troops', value: '2/3', label: 'Queues' },
  { id: 'hospital', title: 'Field Hospital', description: 'Treat wounded', attention: 4 },
  { id: 'research', title: 'Research', description: 'Research & upgrades', finishAt: 61000, working: true },
];
const button = (label: string) => tree!.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
const byId = (id: string) => tree!.root.findAll(node => node.props.testID === id && typeof node.props.onPress === 'function')[0];
async function render(places = items) {
  const onOpen = jest.fn(), onOverview = jest.fn();
  await act(async () => { tree = Renderer.create(React.createElement(HubPlaces, { title: 'Army', places, preferredId: 'barracks', onOpen, onOverview })); });
  return { onOpen, onOverview };
}
beforeEach(async () => { mockClock.mockClear(); await setLanguage('en'); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { if (tree) await act(async () => tree!.unmount()); tree = undefined; await setLanguage('en'); jest.restoreAllMocks(); });

it('opens the actual urgent destination directly, with no hidden timer subscriptions', async () => {
  const { onOpen } = await render();
  expect(tree!.root.findAll(node => node.props.testID === 'places-dialog')).toHaveLength(0);
  expect(mockClock).not.toHaveBeenCalled();
  await act(async () => byId('hub-shortcut').props.onPress());
  expect(onOpen).toHaveBeenCalledTimes(1); expect(onOpen).toHaveBeenLastCalledWith('hospital');
});
it('opens each place directly from the directory, closes it, and keeps overview available', async () => {
  const { onOpen, onOverview } = await render();
  for (const place of items) {
    await act(async () => button('Places').props.onPress());
    expect(JSON.stringify(tree!.toJSON())).toContain(place.description);
    await act(async () => byId(`hub-place-${place.id}`).props.onPress());
    expect(onOpen).toHaveBeenLastCalledWith(place.id);
    expect(tree!.root.findAll(node => node.props.testID === 'places-dialog')).toHaveLength(0);
  }
  await act(async () => button('Places').props.onPress());
  await act(async () => button('All systems').props.onPress());
  expect(onOverview).toHaveBeenCalledTimes(1); expect(onOpen).toHaveBeenCalledTimes(3);
});
it('shows literal values and countdowns, with clock subscriptions only for timed entries while open', async () => {
  await render();
  await act(async () => button('Places').props.onPress());
  const rendered = JSON.stringify(tree!.toJSON());
  expect(rendered).toContain('2/3'); expect(rendered).toContain('4'); expect(rendered).toContain('1:00');
  expect(tree!.root.findAll(node => node.props.testID === 'hub-attention-hospital').length).toBeGreaterThan(0);
  expect(tree!.root.findAll(node => node.props.testID === 'hub-attention-barracks')).toHaveLength(0);
  expect(mockClock).toHaveBeenCalledTimes(1);
});
it('searches translated names and handles an empty search result', async () => {
  await setLanguage('fr'); await render();
  await act(async () => button('Places').props.onPress());
  const input = () => tree!.root.findAll(node => node.props.accessibilityLabel === 'Find a place' && node.props.onChangeText)[0];
  await act(async () => input().props.onChangeText(t('Barracks')));
  expect(byId('hub-place-barracks')).toBeDefined(); expect(byId('hub-place-hospital')).toBeUndefined();
  await act(async () => input().props.onChangeText('zzzz'));
  expect(JSON.stringify(tree!.toJSON())).toContain(t('No places found'));
});
it('supports RTL layout without changing destination IDs and renders no empty dock', async () => {
  await setLanguage('ar'); const { onOpen } = await render();
  const dock = tree!.root.findAll(node => node.props.testID === 'hub-places-dock')[0];
  expect(dock.props.dir ?? StyleSheet.flatten(dock.props.style).direction).toBe('rtl');
  await act(async () => byId('hub-shortcut').props.onPress()); expect(onOpen).toHaveBeenCalledWith('hospital');
  await act(async () => tree!.update(React.createElement(HubPlaces, { title: 'Army', places: [], onOpen })));
  expect(tree!.toJSON()).toBeNull();
});
it('keeps camera controls quiet by default without removing zoom or reset', async () => {
  const onZoom = jest.fn(), onReset = jest.fn();
  await act(async () => { tree = Renderer.create(React.createElement(SceneCameraTools, { onZoom, onReset })); });
  expect(button('Zoom in')).toBeUndefined();
  await act(async () => button('Reset view').props.onPress()); expect(onReset).toHaveBeenCalledTimes(1);
  await act(async () => button('Show zoom controls').props.onPress());
  await act(async () => button('Zoom in').props.onPress()); expect(onZoom).toHaveBeenLastCalledWith(.25);
  await act(async () => button('Zoom out').props.onPress()); expect(onZoom).toHaveBeenLastCalledWith(-.25);
  await act(async () => button('Hide zoom controls').props.onPress()); expect(button('Zoom in')).toBeUndefined();
});

it('names what needs attention on the shortcut, and falls back to the generic line', async () => {
  const sublabel = () => String(tree!.root.findAll(node => node.props.testID === 'hub-shortcut')[0].props.sublabel);
  await render();
  expect(sublabel()).toContain('Needs attention');
  await act(async () => tree!.unmount()); tree = undefined;
  await render([items[0], { ...items[1], attentionText: 'Tax bill overdue' }, items[2]]);
  expect(sublabel()).toContain('Tax bill overdue');
  expect(sublabel()).not.toContain('Needs attention');
});
