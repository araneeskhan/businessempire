import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { DashboardQuickActions } from './DashboardQuickActions';

jest.mock('../ui3d', () => {
  const React = require('react'), { Pressable, Text } = require('react-native');
  return { Btn3D: ({ label, accessibilityLabel, onPress }: any) =>
    React.createElement(Pressable, { accessibilityRole: 'button', accessibilityLabel, onPress },
      React.createElement(Text, {}, label)) };
});

it('opens the intended growth sections without performing purchases', async () => {
  const onOpen = jest.fn();
  let renderer: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(DashboardQuickActions, { onOpen })); });
  try {
    expect(onOpen).not.toHaveBeenCalled();
    const actions = [
      ['Browse properties', { kind: 'screen', tab: 'Empire', focus: 'properties' }],
      ['Manage transport', { kind: 'screen', tab: 'Empire', focus: 'transport' }],
      ['Open research', { kind: 'screen', tab: 'HQ', focus: 'research' }],
    ] as const;
    for (const [label, destination] of actions) {
      const button = renderer!.root.findAll(node => node.props.accessibilityRole === 'button'
        && node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')[0];
      await act(async () => button.props.onPress());
      expect(onOpen).toHaveBeenLastCalledWith(destination);
    }
    expect(onOpen).toHaveBeenCalledTimes(3);
  } finally {
    await act(async () => renderer!.unmount());
  }
});
