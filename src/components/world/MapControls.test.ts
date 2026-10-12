import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { MapLayers, MapToggle, MapTool } from './MapControls';

jest.mock('../ui3d', () => {
  const React = require('react'), { View } = require('react-native');
  return { Surface3D: ({ children }: any) => React.createElement(View, {}, children), IconBtn3D: () => null };
});

it('makes zero-result layers selectable and reports their current count', async () => {
  const onChange = jest.fn();
  let renderer: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(MapLayers, {
    active: 'all', counts: { all: 1, allies: 0, contested: 0 }, dark: false, onChange,
  })); });
  try {
    const tabs = renderer!.root.findAll(n => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function');
    expect(tabs).toHaveLength(3);
    expect(tabs[0].props.accessibilityState.selected).toBe(true);
    await act(async () => tabs[1].props.onPress());
    await act(async () => tabs[2].props.onPress());
    expect(onChange.mock.calls).toEqual([['allies'], ['contested']]);
    await act(async () => renderer!.update(React.createElement(MapLayers, {
      active: 'contested', counts: { all: 5, allies: 2, contested: 1 }, dark: true, onChange,
    })));
    const selected = renderer!.root.findAll(n => n.props.accessibilityLabel === 'Contested, 1 loaded' && typeof n.props.onPress === 'function')[0];
    expect(selected.props.accessibilityState.selected).toBe(true);
  } finally { await act(async () => renderer!.unmount()); }
});

it('exposes map layer toggles as checked controls and invokes their handler', async () => {
  const onChange = jest.fn();
  let renderer: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(MapToggle, {
    label: 'Tactical terrain', checked: false, onChange, ink: '#222',
  })); });
  try {
    const toggle = renderer!.root.findAll(n => n.props.accessibilityRole === 'checkbox' && typeof n.props.onPress === 'function')[0];
    expect(toggle.props.accessibilityState.checked).toBe(false);
    await act(async () => toggle.props.onPress());
    expect(onChange).toHaveBeenCalledTimes(1);
  } finally { await act(async () => renderer!.unmount()); }
});

it('shows an icon tool tooltip on hover without adding a second interactive button', async () => {
  let renderer: ReactTestRenderer;
  await act(async () => { renderer = TestRenderer.create(React.createElement(MapTool, {
    label: 'Map settings', icon: null, material: 'steel', onPress: jest.fn(),
  })); });
  try {
    const buttons = renderer!.root.findAll(n => n.props.accessibilityRole === 'button' && typeof n.props.onHoverIn === 'function');
    expect(buttons).toHaveLength(1);
    await act(async () => buttons[0].props.onHoverIn());
    expect(JSON.stringify(renderer!.toJSON())).toContain('tooltip');
    await act(async () => buttons[0].props.onHoverOut());
    expect(renderer!.root.findAll(n => n.type === 'Text' && n.props.children === 'Map settings')).toHaveLength(0);
  } finally { await act(async () => renderer!.unmount()); }
});
