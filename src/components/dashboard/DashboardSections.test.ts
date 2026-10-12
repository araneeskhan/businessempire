import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { DashboardSections } from './DashboardSections';
import { haptics } from '../../theme/haptics';

let mockTheme = 'light';
jest.mock('../../theme/skinTheme', () => ({
  useSkinTheme: () => require('../../theme/skin').themes[mockTheme],
}));
jest.mock('../../theme/haptics', () => ({ haptics: { tap: jest.fn() } }));
jest.mock('../ui3d/SurfaceContext', () => ({ SurfaceProvider: ({ children }: any) => children }));
jest.mock('../ui3d', () => {
  const React = require('react'), { View, Text } = require('react-native');
  const surface = ({ children, contentStyle }: any) => React.createElement(View, { style: contentStyle }, children);
  const { materials, resolveMaterial } = require('../../theme/skin');
  return { Well: surface, Surface3D: surface, Slot3D: () => null, Icon3D: () => null, materials, resolveMaterial,
    T3D: ({ children }: any) => React.createElement(Text, {}, children) };
});

it.each(['light', 'dark'])('exposes the selected section and only switches on a new tab in %s mode', async theme => {
  mockTheme = theme;
  jest.clearAllMocks();
  const onChange = jest.fn();
  let renderer: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(DashboardSections, { active: 'today', onChange })); });
  try {
    const tab = (label: string) => renderer!.root.findAll(node =>
      node.props.accessibilityRole === 'tab' && node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
    expect(tab('Today').props.accessibilityState.selected).toBe(true);
    expect(tab('Empire').props.accessibilityState.selected).toBe(false);
    await act(async () => tab('Today').props.onPress());
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => tab('Markets').props.onPress());
    expect(onChange).toHaveBeenCalledWith('markets');
    expect(haptics.tap).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => renderer!.unmount());
  }
});
