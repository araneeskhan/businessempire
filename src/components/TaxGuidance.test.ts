import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { TaxOffice } from './TaxOffice';
import type { GameState } from '../store/types';
import { D } from '../lib/num';

const mockNow = Date.UTC(2026, 9, 18, 12);
let mockState: GameState, mockGuided = true;
jest.mock('../hooks/useGuidedView', () => ({ useGuidedView: () => ({ guided: mockGuided }) }));
jest.mock('../store/gameStore', () => ({ useGameStore: Object.assign((selector: (s: GameState) => unknown) => selector(mockState), { getState: () => mockState }) }));
jest.mock('../context/ClockContext', () => ({ useScreenNow: () => mockNow }));
jest.mock('./ui/Toast', () => ({ useToast: () => ({ show: jest.fn() }) }));
jest.mock('./AdRescueButton', () => ({ AdRescueButton: () => null }));
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const text = (props: any) => React.createElement(Text, {}, props.children);
  return { Panel: (props: any) => React.createElement(View, {}, props.children), Well: (props: any) => React.createElement(View, {}, props.children),
    T3D: text, Caption: text, Label: text, BodyBold: text, Value: text, ValueSm: text,
    Bar3D: () => null, Icon3D: () => null, Input3D: () => null, Modal3D: () => null, glyphOn: () => 'steel',
    useInk: () => ({ primary: '#33444B', muted: '#88999C' }),
    Btn3D: (props: any) => React.createElement(Pressable, { accessibilityLabel: props.label, onPress: props.onPress }, React.createElement(Text, {}, props.label)) };
});

let renderer: ReactTestRenderer | undefined;
const button = (name: string) => renderer!.root.findAll(n => n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')[0];
async function render() { await act(async () => { renderer = TestRenderer.create(React.createElement(TaxOffice)); }); }
beforeEach(() => {
  mockGuided = true;
  const initial = jest.requireActual('../store/gameStore').useGameStore.getInitialState() as GameState;
  mockState = { ...initial, money: D(100000), taxBillAmount: 5000, taxDueAt: mockNow + 3600000, taxArrears: 2000,
    incomePerSecond: () => D(100), payTax: jest.fn(), payTaxArrears: jest.fn() };
});
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; });

it('keeps tax payment, automatic filing and debt recovery visible without expanding details', async () => {
  await render();
  expect(button('Pay accrued tax')).toBeDefined();
  expect(button('Clear Tax Debt')).toBeDefined();
  expect(renderer!.root.findAll(n => n.props.accessibilityLabel === 'Automatic tax filing').length).toBeGreaterThan(0);
  expect(button('Tax calculation').props.accessibilityState.expanded).toBe(false);
  expect(button('Filing Receipts')).toBeUndefined();
  expect(mockState.payTax).not.toHaveBeenCalled();
  expect(mockState.payTaxArrears).not.toHaveBeenCalled();
});
it('reveals optional controls without making a payment', async () => {
  await render();
  await act(async () => button('Other tax options').props.onPress());
  expect(button('Filing Receipts')).toBeDefined();
  expect(mockState.payTax).not.toHaveBeenCalled();
});
it('keeps an active records review visible even in Guided', async () => {
  mockState.taxPeriod = { ...mockState.taxPeriod!, review: { startedAt: mockNow - 1000, completesAt: mockNow + 1000, maximumCredit: 1000, completed: false } } as GameState['taxPeriod'];
  await render();
  expect(button('Other tax options').props.accessibilityState.expanded).toBe(true);
  expect(button('Filing Receipts')).toBeDefined();
});
it('retains expanded calculations and receipts in All systems', async () => {
  mockGuided = false;
  await render();
  expect(button('Tax calculation').props.accessibilityState.expanded).toBe(true);
  expect(button('Filing Receipts')).toBeDefined();
});
