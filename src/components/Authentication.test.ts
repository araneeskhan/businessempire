import React from 'react';
import TestRenderer, { act, type ReactTestRenderer } from 'react-test-renderer';
import { TextInput } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AuthScreen from '../screens/AuthScreen';
import { GuestUpgradeModal } from './GuestUpgradeModal';
import { registerPlayer, resendConfirmation, signInWithGoogle } from '../lib/authFlow';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../store/authStore';

const mockGame = { empireNamee: 'My Empire', avatarId: 'don', playerBio: '', setEmpireNamee: jest.fn() };
jest.mock('./LanguagePicker', () => ({ LanguagePicker: () => null }));
jest.mock('../store/gameStore', () => ({ useGameStore: Object.assign((selector: any) => selector(mockGame), { getState: () => mockGame }) }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { signInWithPassword: jest.fn(), resetPasswordForEmail: jest.fn(), updateUser: jest.fn() } } }));
jest.mock('../lib/authFlow', () => ({ ...jest.requireActual('../lib/authFlow'), registerPlayer: jest.fn(), resendConfirmation: jest.fn(), signInWithGoogle: jest.fn() }));
jest.mock('expo-linking', () => ({ createURL: () => 'http://localhost:8081/auth/callback' }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('../theme/icons', () => ({ Icons: new Proxy({}, { get: () => () => null }) }));
jest.mock('./ui/GameBackground', () => ({ GameBackground: ({ children }: any) => children }));
jest.mock('./CheckEmailModal', () => {
  const React = require('react'), { View } = require('react-native');
  return { CheckEmailModal: (props: any) => props.visible ? React.createElement(View, { ...props, testID: 'check-email' }) : null };
});
jest.mock('./ui3d', () => {
  const React = require('react'), { View, Text, TextInput, Pressable } = require('react-native');
  const text = (props: any) => React.createElement(Text, props, props.children);
  const button = (props: any) => React.createElement(Pressable, { ...props, accessibilityLabel: props.accessibilityLabel??props.label }, React.createElement(Text, {}, props.label));
  return { Panel: View, Well: View, Slot3D: () => null, Icon3D: () => null, Btn3D: button,IconBtn3D:button, Input3D: TextInput,
    inkFor:require('../theme/skin').inkFor,resolveMaterial:require('../theme/skin').resolveMaterial,
    T3D: text, Value: text, ValueSm: text, Caption: text, Label: text, glyphOn: () => 'paper', useInk: () => ({ muted: '#555', money: '#080', bad: '#900' }),
    Tabs3D: (props: any) => React.createElement(View, {}, props.tabs.map((tab: any) => React.createElement(Pressable,
      { key: tab.key, accessibilityLabel: `Tab ${tab.label}`, onPress: () => props.onChange(tab.key) }, React.createElement(Text, {}, tab.label)))) };
});
jest.mock('./ui', () => {
  const React = require('react'), { Pressable, Text } = require('react-native');
  return { ToastPortal: () => null, InlineBanner: ({ title }: any) => React.createElement(Text, {}, title),
    GameButton: (props: any) => React.createElement(Pressable, { ...props, accessibilityLabel: props.label }, React.createElement(Text, {}, props.label)) };
});

let renderer: ReactTestRenderer | undefined, quiet: jest.SpyInstance;
const button = (label: string) => renderer!.root.findAll(n => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];
const input = (label: string) => renderer!.root.findAll(n => n.type === TextInput && n.props.accessibilityLabel === label)[0];
const textContains = (text: string) => renderer!.root.findAll(n => typeof n.props.children === 'string' && n.props.children.includes(text)).length > 0;
async function render(guest = false, onClose = jest.fn()) {
  await act(async () => { renderer = TestRenderer.create(guest ? React.createElement(GuestUpgradeModal, { visible: true, onClose }) : React.createElement(AuthScreen)); });
  return onClose;
}
beforeEach(async () => {
  jest.clearAllMocks();
  quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  useAuthStore.setState(useAuthStore.getInitialState());
  useAuthStore.getState().setGuest();
  useAuthStore.getState().openGuestSignIn();
  await AsyncStorage.setItem('business-empire-v2', 'untouched-empire');
  jest.mocked(registerPlayer).mockResolvedValue({ user: { id: 'new' }, session: null } as any);
  jest.mocked(signInWithGoogle).mockResolvedValue('cancelled');
  jest.mocked(resendConfirmation).mockResolvedValue(undefined);
});
afterEach(async () => { if (renderer) await act(async () => renderer!.unmount()); renderer = undefined; quiet.mockRestore(); });

it('shows unconfirmed-email guidance and resends from the sign-in form', async () => {
  jest.mocked(supabase.auth.signInWithPassword).mockResolvedValueOnce({ data: { session: null, user: null }, error: { code: 'email_not_confirmed', message: 'Email not confirmed' } } as any);
  await render();
  await act(async () => { input('Your e-mail address').props.onChangeText('player@example.com'); input('Password').props.onChangeText('test-password'); });
  await act(async () => button('Sign In').props.onPress());
  expect(textContains('Confirm your email')).toBe(true);
  await act(async () => button('Resend confirmation email').props.onPress());
  expect(resendConfirmation).toHaveBeenCalledWith('player@example.com');
  expect(renderer!.root.findAll(n => n.props.testID === 'check-email')[0].props).toMatchObject({ kind: 'confirm', email: 'player@example.com' });
  expect(await AsyncStorage.getItem('business-empire-v2')).toBe('untouched-empire');
});
it('submits valid signup once and leaves a usable confirmation dialog', async () => {
  await render(); await act(async () => button('Tab Sign Up').props.onPress());
  await act(async () => {
    input('Public player name').props.onChangeText('Player One'); input('Empire name').props.onChangeText('One Empire');
    input('Your e-mail address').props.onChangeText('player@example.com'); input('Password').props.onChangeText('test-password');
  });
  const submit = button('Sign Up').props.onPress;
  await act(async () => { await Promise.all([submit(), submit()]); });
  expect(registerPlayer).toHaveBeenCalledTimes(1);
  expect(renderer!.root.findAll(n => n.props.testID === 'check-email')[0].props.kind).toBe('confirm');
  expect(button('Resend confirmation email')).toBeDefined();
});
it('holds the Google request through same-tick taps and preserves guest progress on cancellation', async () => {
  await render(); const google = button('Google').props.onPress;
  await act(async () => { await Promise.all([google(), google()]); });
  expect(signInWithGoogle).toHaveBeenCalledTimes(1);
  expect(textContains('Sign-in cancelled.')).toBe(true);
  expect(useAuthStore.getState().isGuest).toBe(true);
  expect(await AsyncStorage.getItem('business-empire-v2')).toBe('untouched-empire');
});
it('renders a callback error delivered outside the screen handler', async () => {
  await render(); await act(async () => useAuthStore.getState().setAuthError('This sign-in link has expired.'));
  expect(textContains('link has expired')).toBe(true);
});
it('keeps recovery metadata in the password-reset return URL', async () => {
  jest.mocked(supabase.auth.resetPasswordForEmail).mockResolvedValueOnce({ data: {}, error: null });
  await render(); await act(async () => input('Your e-mail address').props.onChangeText('player@example.com'));
  await act(async () => button('Forgot password').props.onPress());
  expect(supabase.auth.resetPasswordForEmail).toHaveBeenCalledWith('player@example.com', { redirectTo: 'businessempire://auth/callback?type=recovery' });
});
it('provides Google access in the guest upgrade sheet without requiring signup fields', async () => {
  await render(true);
  await act(async () => button('Continue with Google').props.onPress());
  expect(signInWithGoogle).toHaveBeenCalledTimes(1);
  expect(registerPlayer).not.toHaveBeenCalled();
  expect(useAuthStore.getState().isGuest).toBe(true);
});
it('returns the guest Google button to an actionable state after failure', async () => {
  jest.mocked(signInWithGoogle).mockRejectedValueOnce(new Error('Google is unavailable'));
  const close = await render(true);
  await act(async () => button('Continue with Google').props.onPress());
  expect(textContains('Google is unavailable')).toBe(true);
  expect(button('Continue with Google').props.disabled).toBe(false);
  expect(close).not.toHaveBeenCalled();
  expect(await AsyncStorage.getItem('business-empire-v2')).toBe('untouched-empire');
});
