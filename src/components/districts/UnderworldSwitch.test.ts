import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';

const mockNavigate = jest.fn(), mockToast = jest.fn();
let mockHq = 6;
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../../store/gameStore', () => ({ useGameStore: (read: any) => read({ hqLevel: mockHq, hqLegacyAccess: [] }) }));
jest.mock('../../lib/toastDispatch', () => ({ showToastImperative: (...a: unknown[]) => mockToast(...a) }));
jest.mock('../../theme/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('../ui3d', () => { const React = require('react'), { Text } = require('react-native'); return { T3D: (p: any) => React.createElement(Text, {}, p.children) }; });
import { UnderworldSwitch } from './UnderworldSwitch';
import { featureUnlockLevel } from '../../data/empireHQ';

const tab = (r: ReactTestRenderer, route: string) => r.root.findAll(n => n.props.testID === `underworld-${route}` && typeof n.props.onPress === 'function')[0];
beforeEach(() => { mockNavigate.mockClear(); mockToast.mockClear(); mockHq = 12; });

it('switches between the two halves and marks the current one', async () => {
  let r!: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(UnderworldSwitch, { current: 'Crime', ink: '#fff', accent: '#f0f' })); });
  expect(tab(r, 'Crime').props.accessibilityState.selected).toBe(true);
  await act(async () => tab(r, 'Crime').props.onPress());
  expect(mockNavigate).not.toHaveBeenCalled();
  await act(async () => tab(r, 'Legal').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('Legal');
});

it('explains a locked half instead of opening it', async () => {
  mockHq = featureUnlockLevel('legal') - 1;
  let r!: ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(React.createElement(UnderworldSwitch, { current: 'Crime', ink: '#fff', accent: '#f0f' })); });
  await act(async () => tab(r, 'Legal').props.onPress());
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(mockToast).toHaveBeenCalledTimes(1);
});
