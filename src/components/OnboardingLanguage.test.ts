import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { Animated, Pressable, TextInput, View } from 'react-native';
import OnboardingScreen from '../screens/OnboardingScreen';
import { getLanguageState, setLanguage } from '../i18n';

const mockGame = { avatarId: 'don', setAvatarId: jest.fn(), setEmpireNamee: jest.fn() };
jest.mock('../store/gameStore', () => ({ useGameStore: Object.assign((read: any) => read(mockGame), { getState: () => mockGame }) }));
jest.mock('../theme/haptics', () => ({ haptics: { tap: jest.fn(), success: jest.fn() } }));
jest.mock('./ui/GameBackground', () => ({ GameBackground: ({ children }: any) => children }));
jest.mock('./AvatarPicker', () => ({ __esModule: true, default: (props: any) => {
  const React = require('react'), { View } = require('react-native');
  return React.createElement(View, { ...props, testID: 'avatar-chooser' });
} }));
jest.mock('./LanguagePicker', () => ({ LanguageOptions: () => {
  const React = require('react'), { View } = require('react-native');
  return React.createElement(View, { testID: 'language-options' });
} }));
jest.mock('lucide-react-native', () => ({ ArrowLeft: () => null }));
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, Pressable, TextInput } = require('react-native');
  const copy = (props: any) => React.createElement(Text, props, props.children);
  const button = (props: any) => React.createElement(Pressable, { ...props, accessibilityLabel: props.accessibilityLabel ?? props.label }, React.createElement(Text, {}, props.label));
  return { Panel: View, Well: View, Surface3D: View, Slot3D: () => null, Icon3D: () => null,
    T3D: copy, Body: copy, Caption: copy, Btn3D: button, IconBtn3D: button, Input3D: TextInput, glyphOn: () => 'paper' };
});

let renderer: ReactTestRenderer;
const findButton = (name: string) => renderer.root.findAll(n => n.props.accessibilityLabel === name && typeof n.props.onPress === 'function')[0];
const has = (id: string) => renderer.root.findAll(n => n.type === View && n.props.testID === id).length > 0;
const press = async (name: string) => { await act(async () => findButton(name).props.onPress()); };
beforeEach(async () => {
  jest.clearAllMocks(); jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(Animated, 'timing').mockImplementation((value: any, config: any) => ({ start: (callback: any) => { value.setValue(config.toValue); callback?.({ finished: true }); }, stop: () => {}, reset: () => {} }));
  await setLanguage('en');
});
afterEach(async () => { if (renderer) await act(async () => renderer.unmount()); jest.restoreAllMocks(); });

it('shows language selection after the intro and before empire naming and avatar selection', async () => {
  const done = jest.fn();
  await act(async () => { renderer = TestRenderer.create(React.createElement(OnboardingScreen, { onDone: done })); });
  expect(has('avatar-chooser')).toBe(false);
  for (let i = 0; i < 4; i++) await press('Next');
  expect(has('onboarding-language-step')).toBe(true); expect(has('avatar-chooser')).toBe(false);
  await act(async () => { await setLanguage('ur'); });
  await press('Continue');
  expect(has('avatar-chooser')).toBe(true);
  const input = renderer.root.findAll(n => n.type === TextInput)[0];
  await act(async () => input.props.onChangeText('My Empire'));
  await press('Back'); expect(has('onboarding-language-step')).toBe(true);
  await press('Continue');
  expect(renderer.root.findAll(n => n.type === TextInput)[0].props.value).toBe('My Empire');
  await press('Start Building');
  expect(mockGame.setEmpireNamee).toHaveBeenCalledWith('My Empire');
  expect(mockGame.setAvatarId).toHaveBeenCalledWith('don'); expect(done).toHaveBeenCalledTimes(1);
  expect(getLanguageState().code).toBe('ur');
});
it('does not let Skip or a progress dot bypass the language step', async () => {
  await act(async () => { renderer = TestRenderer.create(React.createElement(OnboardingScreen, { onDone: jest.fn() })); });
  await press('6 / 6'); expect(has('onboarding-language-step')).toBe(true); expect(has('avatar-chooser')).toBe(false);
  await press('1 / 6'); await press('Skip'); expect(has('onboarding-language-step')).toBe(true);
});
