import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { DashboardRewards } from './DashboardRewards';
import { setLanguage } from '../../i18n';

const mockNow = Date.UTC(2026, 9, 18, 12), mockClaim = jest.fn(), mockToast = jest.fn();
const mockState = { dailyStreak: 3, lastDailyBonus: 0, lastDailySpinAt: 0, rewardedSpinTickets: 0, claimDailyBonus: mockClaim };
jest.mock('../../store/gameStore', () => ({ useGameStore: Object.assign((select: any) => select(mockState), { getState: () => mockState }) }));
jest.mock('../../context/ClockContext', () => ({ useScreenNow: () => mockNow }));
jest.mock('../ui', () => ({ useToast: () => ({ show: mockToast }) }));
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const text = (props: any) => React.createElement(Text, {}, props.children);
  return { Panel: (props: any) => React.createElement(View, { style: props.bodyStyle }, props.children),
    Caption: text, ValueSm: text, Icon3D: () => null, useInk: () => ({ soft: '#455F70' }),
    Btn3D: (props: any) => React.createElement(Pressable, { accessibilityLabel: props.accessibilityLabel ?? props.label, onPress: props.onPress }, React.createElement(Text, {}, props.label)) };
});

let renderer: ReactTestRenderer | undefined;
const button = (name: string) => renderer!.root.findAll(n => n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')[0];
beforeEach(async () => { await setLanguage('en'); mockClaim.mockReset(); mockToast.mockClear(); mockState.lastDailyBonus = 0; mockState.lastDailySpinAt = 0; mockState.rewardedSpinTickets = 0; });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; });

it('renders both ready actions without claiming or opening anything automatically', async () => {
  const onSpin = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(DashboardRewards, { onSpin })); });
  expect(button('Claim reward')).toBeDefined();
  expect(button('Open the daily spin wheel')).toBeDefined();
  expect(mockClaim).not.toHaveBeenCalled();
  expect(onSpin).not.toHaveBeenCalled();
  await act(async () => button('Open the daily spin wheel').props.onPress());
  expect(onSpin).toHaveBeenCalledTimes(1);
  expect(mockClaim).not.toHaveBeenCalled();
});
it('shows a cooldown instead of a claim button after the daily reward was taken', async () => {
  mockState.lastDailyBonus = mockNow;
  await act(async () => { renderer = TestRenderer.create(React.createElement(DashboardRewards, { onSpin: jest.fn() })); });
  expect(button('Claim reward')).toBeUndefined();
  expect(JSON.stringify(renderer!.toJSON())).toContain('Next in');
  expect(button('Open the daily spin wheel')).toBeDefined();
  expect(mockClaim).not.toHaveBeenCalled();
});
