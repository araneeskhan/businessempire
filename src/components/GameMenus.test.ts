import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { GameLanguageSelector } from './GameLanguageSelector';
import { DashboardDrawer } from './DashboardDrawer';
import { getLanguageState, setLanguage } from '../i18n';
import { LANGUAGES } from '../i18n/languages';

jest.mock('../store/authStore', () => ({ useAuthStore: (read: any) => read({ user: null }) }));
jest.mock('../store/gameStore', () => ({ useGameStore: (read: any) => read({ empireNamee: 'My test empire', activeCeoEvent: {} }) }));
jest.mock('../theme/haptics', () => ({ haptics: { tap: jest.fn(), success: jest.fn() } }));
jest.mock('./GameModal', () => ({ ...jest.requireActual('./GameModal'), GameModal: ({ children }: any) => children }));
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, Pressable } = require('react-native');
  const copy = (props: any) => React.createElement(Text, props, props.children);
  return { Screen3D: View, Surface3D: ({ children, contentStyle }: any) => React.createElement(View, { style: contentStyle }, children),
    Icon3D: () => null, Slot3D: () => null, Value: copy, ValueSm: copy, Caption: copy, Label: copy,
    IconBtn3D: (props: any) => React.createElement(Pressable, { ...props, accessibilityRole: 'button' }) };
});

let renderer: ReactTestRenderer;
beforeEach(async () => { await setLanguage('en'); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); await setLanguage('en'); jest.restoreAllMocks(); });

it.each(['rows', 'grid'] as const)('keeps the %s language list scrollable without visible scrollbars', async layout => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(GameLanguageSelector, { layout })); });
  const scroll = renderer.root.findAll(n => n.props.testID === `language-${layout}-scroll`)[0];
  expect(scroll.props.showsVerticalScrollIndicator).toBe(false);
  expect(scroll.props.showsHorizontalScrollIndicator).toBe(false);
  expect(scroll.props.scrollEnabled).not.toBe(false);
});

it('shows all ten native language choices and persists selection without game mutations', async () => {
  const selected = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(GameLanguageSelector, { onSelected: selected })); });
  const radios = () => renderer.root.findAll(n => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
  expect(radios()).toHaveLength(10);
  for (const language of LANGUAGES) {
    const label = language.nativeName === language.name ? language.nativeName : `${language.nativeName} (${language.name})`;
    const choice = radios().find(n => n.props.accessibilityLabel === label)!;
    await act(async () => choice.props.onPress());
    expect(getLanguageState().code).toBe(language.code);
    expect(radios().filter(n => n.props.accessibilityState.checked)).toHaveLength(1);
  }
  expect(selected).toHaveBeenCalledTimes(10);
});

it('closes the drawer before invoking each destination exactly once', async () => {
  const order: string[] = [], onClose = jest.fn(() => { order.push('close'); });
  const names = ['World', 'Regional Command', 'Events', 'Empire Operations', 'Players, friends & chats', 'Leaderboard', 'Profile', 'Settings'];
  const props: any = { visible: true, onClose };
  ['onWorld', 'onControl', 'onEvents', 'onOperations', 'onCommunity', 'onLeaderboard', 'onProfile', 'onSettings'].forEach((key, index) => {
    props[key] = jest.fn(() => order.push(names[index]));
  });
  await act(async () => { renderer = TestRenderer.create(React.createElement(DashboardDrawer, props)); });
  for (const name of names) {
    const choice = renderer.root.findAll(n => n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')[0];
    await act(async () => choice.props.onPress());
    expect(order.slice(-2)).toEqual(['close', name]);
  }
  expect(onClose).toHaveBeenCalledTimes(8);
  expect(renderer.root.findAll(n => n.props.children === 'My test empire').length).toBeGreaterThan(0);
});
it('uses full-width game rows in Settings while preserving native names and one checked choice', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(GameLanguageSelector, { layout: 'rows' })); });
  expect(renderer.root.findAll(n => n.props.testID === 'language-rows-scroll').length).toBeGreaterThan(0);
  const choices = renderer.root.findAll(n => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function');
  expect(choices).toHaveLength(10);
  for (const choice of choices) {
    const style = StyleSheet.flatten(choice.props.style({ pressed: false }));
    expect(style.width).toBe('100%'); expect(style.minHeight).toBeGreaterThanOrEqual(44);
    expect(style.flexBasis).toBeUndefined();
  }
  await act(async () => choices.find(n => n.props.testID === 'language-choice-ur')!.props.onPress());
  expect(getLanguageState().code).toBe('ur');
  const checked = renderer.root.findAll(n => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function' && n.props.accessibilityState.checked);
  expect(checked).toHaveLength(1); expect(checked[0].props.testID).toBe('language-choice-ur');
});
