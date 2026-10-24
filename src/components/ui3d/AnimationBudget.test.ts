import React from 'react';
import Renderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Bar3D } from './Bar3D';
import { useSharedValue } from 'react-native-reanimated';

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: require('react-native').View },
  useSharedValue: jest.fn((value: number) => ({ value })),
  useAnimatedStyle: (read: () => unknown) => read(),
  withTiming: (value: number) => value,
  cancelAnimation: jest.fn(),
  Easing: { out: (value: unknown) => value, cubic: (value: number) => value },
}));
jest.mock('../../hooks/useAnimationActivity', () => ({ useAnimationActivity: () => false }));

it('does not allocate Reanimated mappers for default tick-driven progress bars', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  let tree: ReactTestRenderer;
  try {
    await act(async () => { tree = Renderer.create(React.createElement(Bar3D, { value: 0.1 })); });
    await act(async () => { tree!.update(React.createElement(Bar3D, { value: 0.9 })); });
    expect(useSharedValue).not.toHaveBeenCalled();
    await act(async () => tree!.unmount());
  } finally { jest.restoreAllMocks(); }
});
