import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView } from 'react-native';
import { IndustryManagementContent as IndustryContent } from '../screens/IndustryScreen';
import { ConfirmDialog } from './ui';
import { D } from '../lib/num';

const mockToast = { show: jest.fn() };
jest.mock('../hooks/useGuidedView', () => ({ useGuidedView: () => ({ guided: false }) }));
// The management content is rendered in isolation here, outside navigation.
jest.mock('../context/ClockContext', () => ({ useScreenNow: () => Date.now() }));
let mockState = {
  facilities: {}, industryUpgradeJobs: {}, warehouseStock: { steel: 25 } as Record<string, number>, warehouseTier: 1,
  money: D(100_000), xp: 0, totalIndustryEarned: 0,
  getWarehouseCapacity: () => 150, getMegaProjectBuffs: () => ({ exportPriceBonusPct: 0.2 }),
  getWarehouseTotalItems: () => Object.values(mockState.warehouseStock).reduce((sum, qty) => sum + qty, 0),
  sellIndustrialGoods: jest.fn().mockReturnValue(3600),
};
jest.mock('../store/gameStore', () => ({ useGameStore: Object.assign(
  (selector: (state: typeof mockState) => unknown) => selector(mockState), { getState: () => mockState }) }));
jest.mock('./IndustryPlant', () => ({ IndustryPlant: () => null }));
jest.mock('./industry/IndustryDistrict',()=>({IndustryDistrict:()=>null}));
jest.mock('./EmpireOperations', () => ({ OperationsModal: () => null }));
jest.mock('../screens/MegaProjectsScreen', () => ({ MegaProjectsContent: () => null }));
jest.mock('lucide-react-native', () => Object.fromEntries(
  ['ArrowRight', 'Boxes', 'ChevronDown', 'ChevronUp', 'Factory', 'Lightbulb', 'LockKeyhole', 'Package', 'ShoppingCart', 'Truck', 'Warehouse'].map(name => [name, () => null])));
jest.mock('./ui', () => {
  const React = require('react'), { View } = require('react-native');
  return { useToast: () => mockToast, ConfirmDialog: (props: { visible: boolean }) => props.visible
    ? React.createElement(View, { ...props, testID: 'sale-confirmation' }) : null };
});
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  return { Well: (props: any) => React.createElement(View, {}, props.children),
    T3D: (props: any) => React.createElement(Text, {}, props.children),
    Caption: (props: any) => React.createElement(Text, {}, props.children),
    useInk: () => ({ primary: '#33444B', muted: '#88999C' }),
    Btn3D: (props: any) => React.createElement(Pressable, props, React.createElement(Text, {}, props.label)) };
});
jest.mock('./ui/ManagementUI', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const text = (props: any) => React.createElement(Text, props, props.children);
  return { useDeskPalette: () => ({ blue: '#206AA5', soft: '#555555', good: '#247B59' }),
    DeskCaption: text, DeskLabel: text, DeskTitle: text, DeskValue: text, DeskProgress: () => null,
    DeskPanel: (props: any) => React.createElement(View, {}, props.children),
    DeskButton: (props: any) => React.createElement(Pressable,
      { ...props, accessibilityLabel: props.accessibilityLabel ?? props.label }, React.createElement(Text, {}, props.label)),
    DeskTabs: (props: any) => React.createElement(View, {}, props.tabs.map((tab: any) => React.createElement(Pressable,
      { key: tab.key, accessibilityLabel: tab.label, onPress: () => props.onChange(tab.key) }, React.createElement(Text, {}, tab.label)))) };
});

let renderer: ReactTestRenderer | undefined, quiet: jest.SpyInstance;
const button = (label: string) => renderer!.root.findAll(node => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
const dialog = () => renderer!.root.findAll(node => node.type === ConfirmDialog)[0];
async function openWarehouse() {
  await act(async () => { renderer = TestRenderer.create(React.createElement(IndustryContent)); });
  await act(async () => button('Warehouse').props.onPress());
}
beforeEach(() => {
  jest.clearAllMocks(); mockState.warehouseStock = { steel: 25 };
  mockState.sellIndustrialGoods.mockReturnValue(3600);
  quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  if (renderer) await act(async () => renderer!.unmount());
  renderer = undefined; quiet.mockRestore();
});

it.each([
  ['Sell 10 Structural Steel', 25, 10],
  ['Sell all Structural Steel', 25, 25],
  ['Sell 3 Structural Steel', 3, 3],
])('opens a viewport-level confirmation for %s and sells only after confirmation', async (label, held, qty) => {
  mockState.warehouseStock = { steel: held };
  await openWarehouse();
  await act(async () => button(label).props.onPress());
  expect(dialog().props.visible).toBe(true);
  expect(dialog().props.description).toContain(qty + ' Structural Steel');
  expect(mockState.sellIndustrialGoods).not.toHaveBeenCalled();
  for (const scroll of renderer!.root.findAll(node => node.type === ScrollView)) {
    expect(scroll.findAll(node => node.type === ConfirmDialog)).toHaveLength(0);
  }
  await act(async () => dialog().props.onConfirm());
  expect(mockState.sellIndustrialGoods).toHaveBeenCalledWith('steel', qty);
  expect(dialog().props.visible).toBe(false);
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ variant: 'success' }));
});
it('cancels without selling or clearing the warehouse', async () => {
  await openWarehouse(); await act(async () => button('Sell all Structural Steel').props.onPress());
  await act(async () => dialog().props.onCancel());
  expect(dialog().props.visible).toBe(false);
  expect(mockState.sellIndustrialGoods).not.toHaveBeenCalled();
  expect(mockState.warehouseStock.steel).toBe(25);
});
it('quotes the export bonus and reports inventory changes instead of claiming a sale', async () => {
  mockState.sellIndustrialGoods.mockReturnValue(0);
  await openWarehouse(); await act(async () => button('Sell 10 Structural Steel').props.onPress());
  expect(dialog().props.description).toContain('$3.6K');
  await act(async () => dialog().props.onConfirm());
  expect(mockToast.show).toHaveBeenCalledWith(expect.objectContaining({ variant: 'warning', title: 'Goods not sold' }));
});
