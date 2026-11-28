import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Text } from 'react-native';
import { withHQGate } from './HQGate';
import { useGameStore } from '../store/gameStore';

jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text } = require('react-native');
  const copy = (props: any) => React.createElement(Text, null, props.children ?? props.label);
  return { Panel: (p: any) => React.createElement(View, null, p.children), T3D: copy, Caption: copy, Icon3D: () => null,
    Bar3D: () => null, Btn3D: (p: any) => React.createElement(Text, { onPress: p.onPress, testID: 'btn' }, p.label) };
});

const Real = () => <Text>REAL ARMY SCREEN</Text>;
const Gated = withHQGate('army', Real as any) as React.ComponentType<{ navigation: { navigate: (n: string) => void } }>;
const text = (r: ReactTestRenderer) => JSON.stringify(r.toJSON());

describe('withHQGate — the one choke point for gated tabs', () => {
  it('shows the locked panel (and never mounts the real screen) below the unlock level, from ANY route', () => {
    useGameStore.setState({ hqLevel: 1, hqLegacyAccess: [] } as never);
    const navigate = jest.fn();
    let r!: ReactTestRenderer;
    act(() => { r = TestRenderer.create(<Gated navigation={{ navigate }} />); });
    expect(text(r)).not.toContain('REAL ARMY SCREEN');
    expect(r.root.findAll(n => n.props.testID === 'hq-locked-army').length).toBeGreaterThan(0);
    act(() => { r.root.findAll(n => n.props.testID === 'btn')[0].props.onPress(); });
    expect(navigate).toHaveBeenCalledWith('Dashboard');
  });

  it('opens at the unlock level, and for a pre-HQ player with legacy access', () => {
    useGameStore.setState({ hqLevel: 2, hqLegacyAccess: [] } as never);
    let r!: ReactTestRenderer;
    act(() => { r = TestRenderer.create(<Gated navigation={{ navigate: jest.fn() }} />); });
    expect(text(r)).toContain('REAL ARMY SCREEN');
    act(() => { useGameStore.setState({ hqLevel: 1, hqLegacyAccess: ['army'] } as never); });
    expect(text(r)).toContain('REAL ARMY SCREEN');
  });
});
