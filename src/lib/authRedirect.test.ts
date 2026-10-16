import { Platform } from 'react-native';
import { getAuthRedirectUrl, isAuthCallback, clearWebAuthCallback } from './authRedirect';

jest.mock('expo-linking', () => ({ createURL: jest.fn(() => 'http://localhost:8081/auth/callback') }));
const originalOS = Platform.OS;
afterEach(() => { Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true }); });

it('uses a stable native callback independent of Expo host or leading slash', () => {
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  expect(getAuthRedirectUrl()).toBe('businessempire://auth/callback');
  expect(getAuthRedirectUrl(true)).toBe('businessempire://auth/callback?type=recovery');
});
it('uses the current web origin for sign-in and password recovery', () => {
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  expect(getAuthRedirectUrl()).toBe('http://localhost:8081/auth/callback');
  expect(getAuthRedirectUrl(true)).toBe('http://localhost:8081/auth/callback?type=recovery');
  expect(isAuthCallback('http://localhost:8081/auth/callback?code=one-time')).toBe(true);
  expect(isAuthCallback('http://localhost:3000/auth/callback?code=one-time')).toBe(false);
});
it.each(['businessempire://auth/callback', 'businessempire:///auth/callback'])('accepts supported native callback %s', url => {
  expect(isAuthCallback(`${url}#access_token=test`)).toBe(true);
});
it.each(['https://malicious.example/auth/callback', 'businessempire://market?code=test', 'businessempire://auth/callback/extra', 'invalid-url'])('rejects unrelated callback %s', url => {
  expect(isAuthCallback(url)).toBe(false);
});
it('does not attempt browser history operations on native', () => {
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  expect(() => clearWebAuthCallback()).not.toThrow();
});
