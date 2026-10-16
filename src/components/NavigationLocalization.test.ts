import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet, View } from 'react-native';
import { TabBar3D } from '../navigation/TabBar3D';
import { setLanguage } from '../i18n';

const mockSpring = jest.fn((value: number) => value);
jest.mock('react-native-reanimated', () => {
  const React = require('react'), { View } = require('react-native');
  return { __esModule: true, default: { View },
    useSharedValue: (value: number) => React.useRef({ value }).current,
    useAnimatedStyle: (read: () => unknown) => read(), withSpring: (...args: any[]) => mockSpring(...args as [number]),
  };
});
jest.mock('../store/gameStore', () => ({ useGameStore: Object.assign((selector: any) => selector({ xp: 0 }), { getState: () => ({ hapticsEnabled: false }) }) }));
jest.mock('../hooks/useTabBadges', () => ({ useTabBadges: () => ({}) }));
jest.mock('../hooks/useReducedMotion', () => ({ useReducedMotion: () => false }));
jest.mock('../context/CoachmarkContext', () => ({ useRegisterCoachmark: () => {} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('./ui3d', () => {
  const React = require('react'), { Text } = require('react-native');
  return { T3D: (props: any) => React.createElement(Text, props, props.children),
    SurfaceProvider: ({ children }: any) => children, Badge3D: () => null, Icon3D: () => null };
});
jest.mock('./ui3d/Surface3D', () => ({ NanoTexture: () => null }));

let renderer: ReactTestRenderer | undefined;
beforeEach(() => { mockSpring.mockClear(); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; jest.restoreAllMocks(); });

it.each([['en', 11], ['ar', 311], ['ur', 311]] as const)('keeps the selection rail in physical coordinates for %s', async (language, target) => {
  await setLanguage(language);
  const routes = ['Dashboard', 'Empire', 'Portfolio', 'HQ', 'Crime', 'Army', 'Legal'].map(name => ({ name, key: name }));
  await act(async () => { renderer = TestRenderer.create(React.createElement(TabBar3D, {
    state: { routes, index: 0 }, navigation: { emit: jest.fn(), navigate: jest.fn() },
  } as any)); });
  const measured = renderer!.root.findAll(n => n.type === View && typeof n.props.onLayout === 'function')[0];
  await act(async () => measured.props.onLayout({ nativeEvent: { layout: { width: 350 } } }));
  expect(mockSpring.mock.calls.some(call => call[0] === target)).toBe(true);
  const rail = renderer!.root.findAll(n => n.type === View && n.props.testID === 'active-tab-indicator')[0];
  expect(StyleSheet.flatten(rail.props.style)).toMatchObject({ left: 0, width: 28 });
  expect(renderer!.root.findAll(n => n.type === View && StyleSheet.flatten(n.props.style)?.direction === 'ltr').length).toBeGreaterThan(0);
}, 15000);
