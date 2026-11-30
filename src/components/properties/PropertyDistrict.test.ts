import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { PropertyDistrict } from './PropertyDistrict';
import type { PropertyLot } from '../../data/propertyDistrict';
import { useGameStore } from '../../store/gameStore';
import { CoachmarkProvider, useCoachmarkContext } from '../../context/CoachmarkContext';
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../../context/ClockContext', () => ({ useNow: () => 100000 }));

jest.mock('./PropertyScene', () => {
  const React = require('react'), { View } = require('react-native');
  return { PropertyScene: React.forwardRef((props: any, ref: any) => {
    React.useImperativeHandle(ref, () => ({ zoom() {}, pan() {}, reset() {}, highlight() {} }));
    React.useEffect(() => props.onMarkers(props.lots.map((lot: PropertyLot, index: number) => ({ id: lot.id, x: 90 + index % 2 * 180, y: 220 + Math.floor(index / 2) * 65 }))), [props.lots]);
    return React.createElement(View, { testID: 'property-scene-mock', ...props });
  }) };
});
jest.mock('../ui3d', () => {
  const React = require('react'), { Text, View, Pressable, TextInput } = require('react-native');
  const text = ({ children }: any) => React.createElement(Text, {}, children);
  return { T3D: text, Caption: text, Input3D: TextInput, SearchField3D: TextInput,
    IconBtn3D: ({ accessibilityLabel, onPress, disabled }: any) => React.createElement(Pressable, { accessibilityLabel, onPress, disabled }),
    Btn3D: ({ label, onPress }: any) => React.createElement(Pressable, { accessibilityLabel: label, onPress }),
    Tabs3D: ({ tabs, onChange }: any) => React.createElement(View, {}, tabs.map((tab: any) => React.createElement(Pressable, {
      key: tab.key, accessibilityLabel: tab.label, onPress: () => onChange(tab.key),
    }, React.createElement(Text, {}, tab.label)))),
  };
});
const lots: PropertyLot[] = Array.from({ length: 12 }, (_, index) => ({ id: `lot-${index}`, name: `Property ${index}`, tier: 'apartment',
  count: index % 2, level: 0, condition: 100, cost: 100, income: 1, work: 'none' }));
let renderer: ReactTestRenderer, onSelect: jest.Mock, onList: jest.Mock;
const button = (label: string) => renderer.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
const scene = () => renderer.root.findAll(node => node.props.testID === 'property-scene-mock')[0];
beforeEach(async () => {
  onSelect = jest.fn(); onList = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(PropertyDistrict, { lots, active: true, onSelect, onList })); });
  await act(async () => renderer.root.findAll(node => node.props.testID === 'property-district-stage' && typeof node.props.onLayout === 'function')[0].props.onLayout({ nativeEvent: { layout: { width: 390, height: 800 } } }));
});
afterEach(async () => { await act(async () => renderer.unmount()); });
it('shows every type in one neighborhood and filters owned properties without changing game state', async () => {
  expect(scene().props.lots.map((lot: PropertyLot) => lot.id)).toEqual(lots.map(lot => lot.id));
  expect(renderer.root.findAll(node => node.props.accessibilityLabel === 'Next district')).toHaveLength(0);
  await act(async () => button('Owned').props.onPress());
  expect(scene().props.lots).toHaveLength(6);
  expect(scene().props.lots.every((lot: PropertyLot) => lot.count > 0)).toBe(true);
});
it('registers the apartment as the first purchase target and releases it when the dialog opens', async () => {
  const oldStep = useGameStore.getState().tutorialStep;
  let context: ReturnType<typeof useCoachmarkContext> | undefined;
  const Capture = () => { context = useCoachmarkContext(); return null; };
  const apartment = [{ ...lots[0], id: 'apartment', count: 0 }];
  const tree = (active: boolean) => React.createElement(CoachmarkProvider, { children: React.createElement(React.Fragment, null, React.createElement(Capture),
    React.createElement(PropertyDistrict, { lots: apartment, active, onSelect, onList })) });
  try {
    await act(async () => { useGameStore.setState({ tutorialStep: 2 }); renderer.update(tree(true)); });
    const stage = renderer.root.findAll(node => node.props.testID === 'property-district-stage' && node.props.onLayout)[0];
    await act(async () => stage.props.onLayout({ nativeEvent: { layout: { width: 390, height: 800 } } }));
    expect(context?.getRef('buy-first-property')).toBeDefined();
    await act(async () => renderer.update(tree(false)));
    expect(context?.getRef('buy-first-property')).toBeUndefined();
  } finally { await act(async () => { useGameStore.setState({ tutorialStep: oldStep }); }); }
});
it('searches and selects only the matching property', async () => {
  const input = renderer.root.findAll(node => node.props.accessibilityLabel === 'Search properties' && typeof node.props.onChangeText === 'function')[0];
  await act(async () => input.props.onChangeText('Property 7'));
  expect(scene().props.lots.map((lot: PropertyLot) => lot.id)).toEqual(['lot-7']);
  await act(async () => button('Property 7').props.onPress());
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith('lot-7');
  expect(renderer.root.findAll(node => node.props.testID === 'property-selection')).toHaveLength(0);
  await act(async () => input.props.onChangeText('missing'));
  expect(JSON.stringify(renderer.toJSON())).toContain('No properties found');
});
it('offers retry and a working list fallback after a renderer failure', async () => {
  await act(async () => scene().props.onFailure());
  expect(JSON.stringify(renderer.toJSON())).toContain('3D view unavailable');
  await act(async () => button('List').props.onPress());
  expect(onList).toHaveBeenCalled();
  await act(async () => button('Retry').props.onPress());
  expect(scene().props.lots).toHaveLength(12);
});
it('keeps the construction countdown on the building while opening its full details directly', async () => {
  const working = lots.map((lot, index) => index ? lot : { ...lot, work: 'upgrade' as const, startedAt: 70000, completesAt: 130000 });
  await act(async () => renderer.update(React.createElement(PropertyDistrict, { lots: working, active: true, onSelect, onList })));
  await act(async () => scene().props.onSelect('lot-0'));
  expect(onSelect).toHaveBeenCalledWith('lot-0');
  expect(JSON.stringify(renderer.toJSON())).toContain('0:30');
  expect(renderer.root.findAll(node => node.props.testID === 'property-work-marker-lot-0').length).toBeGreaterThan(0);
});
it('marks worn owned properties, including collapsed labels, and clears the warning after repair', async () => {
  const worn = lots.map((lot, index) => ({ ...lot,
    count: [1, 2, 3, 4, 5].includes(index) ? 1 : 0,
    condition: index === 4 ? 50 : index === 2 ? 49.9 : 20,
    work: index === 3 ? 'refurbish' as const : lot.work,
  }));
  const refresh = async (next: PropertyLot[]) => act(async () => renderer.update(React.createElement(PropertyDistrict,
    { lots: next, active: true, onSelect, onList })));
  const warning = (index: number) => renderer.root.findAll(node => node.props.testID === `property-refurbish-warning-lot-${index}` && node.props.pointerEvents === 'none')[0];
  await refresh(worn);
  for (const index of [1, 2, 5]) expect(warning(index)).toBeDefined();
  for (const index of [0, 3, 4, 6]) expect(warning(index)).toBeUndefined();
  const label = renderer.root.findAll(node => node.props.testID === 'property-lot-lot-1' && node.props.onPress)[0];
  expect(label.props.accessibilityHint).toContain('Needs refurbishment');
  await act(async () => label.props.onPress()); expect(onSelect).toHaveBeenCalledWith('lot-1');
  await refresh(worn.map(lot => ({ ...lot, condition: 100 })));
  expect(warning(1)).toBeUndefined(); expect(warning(2)).toBeUndefined(); expect(warning(5)).toBeUndefined();
});
it('uses a viewport-sized movable map and opens each valid building without an inspector', async () => {
  expect(scene().props.height).toBe(800);
  expect(scene().props.locked).not.toBe(true);
  await act(async () => button('Show zoom controls').props.onPress());
  expect(button('Zoom in')).toBeDefined();
  expect(button('Zoom out')).toBeDefined();
  expect(onSelect).not.toHaveBeenCalled();
  for (const [index, lot] of lots.entries()) {
    await act(async () => scene().props.onSelect(lot.id));
    expect(onSelect).toHaveBeenCalledTimes(index + 1);
    expect(onSelect).toHaveBeenLastCalledWith(lot.id);
  }
  await act(async () => scene().props.onSelect('not-a-building'));
  expect(onSelect).toHaveBeenCalledTimes(lots.length);
  await act(async () => scene().props.onDeselect());
  expect(renderer.root.findAll(node => node.props.testID === 'property-selection')).toHaveLength(0);
});

it('always offers one next property and the full list from the map', async () => {
  const next = button('Next: Property 0');
  expect(next).toBeDefined();
  await act(async () => next.props.onPress());
  expect(onSelect).toHaveBeenCalledWith('lot-0');
  await act(async () => button('All properties as a list').props.onPress());
  expect(onList).toHaveBeenCalledTimes(1);
});
