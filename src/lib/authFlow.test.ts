import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { authErrorMessage, registerPlayer, resendConfirmation, signInWithGoogle } from './authFlow';
import { handleAuthDeepLink } from './authLink';
import { supabase } from './supabase';

jest.mock('./supabase', () => ({ supabase: { rpc: jest.fn(), auth: { signUp: jest.fn(), resend: jest.fn(), signInWithOAuth: jest.fn() } } }));
jest.mock('expo-linking', () => ({ openURL: jest.fn(), createURL: jest.fn(() => 'http://localhost:8081/auth/callback') }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock('./authLink', () => ({ ...jest.requireActual('./authLink'), handleAuthDeepLink: jest.fn() }));
const originalOS = Platform.OS;
const input = { email: ' player@example.com ', password: 'test-password', username: ' Player   One ', empire: ' Test  Empire ', avatarId: 'don', playerBio: ' Hello ' };
beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  jest.mocked(supabase.rpc).mockResolvedValue({ data: false, error: null } as any);
  jest.mocked(supabase.auth.signUp).mockResolvedValue({ data: { user: { id: 'new-player', identities: [{}] }, session: null }, error: null } as any);
  jest.mocked(supabase.auth.resend).mockResolvedValue({ data: {}, error: null } as any);
  jest.mocked(supabase.auth.signInWithOAuth).mockResolvedValue({ data: { provider: 'google', url: 'https://accounts.google.com/test' }, error: null });
  jest.mocked(handleAuthDeepLink).mockResolvedValue(true);
  jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValue({ type: 'success', url: 'businessempire://auth/callback?code=test' } as any);
});
afterEach(() => { Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true }); });

it('registers with normalized public identity and an explicit native confirmation redirect', async () => {
  await registerPlayer(input);
  expect(supabase.rpc).toHaveBeenCalledWith('is_username_taken', { uname: 'Player One' });
  expect(supabase.auth.signUp).toHaveBeenCalledWith({ email: 'player@example.com', password: 'test-password', options: {
    emailRedirectTo: 'businessempire://auth/callback', data: { username: 'Player One', empire_name: 'Test Empire', avatar_id: 'don', player_bio: 'Hello' },
  } });
});
it('registers web email confirmation back to the preview instead of the Supabase fallback', async () => {
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  await registerPlayer(input);
  expect(jest.mocked(supabase.auth.signUp).mock.calls[0][0].options?.emailRedirectTo).toBe('http://localhost:8081/auth/callback');
});
it.each([{ username: 'x' }, { empire: '' }, { email: 'invalid' }, { password: 'short' }])('rejects invalid registration before sending it %j', async patch => {
  await expect(registerPlayer({ ...input, ...patch })).rejects.toThrow();
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
});
it('does not register an unavailable name', async () => {
  jest.mocked(supabase.rpc).mockResolvedValueOnce({ data: true, error: null } as any);
  await expect(registerPlayer(input)).rejects.toThrow('already taken');
  expect(supabase.auth.signUp).not.toHaveBeenCalled();
});
it('does not hide username verification failures', async () => {
  jest.mocked(supabase.rpc).mockResolvedValueOnce({ data: null, error: { message: 'RPC error' } } as any);
  await expect(registerPlayer(input)).rejects.toThrow('Could not verify');
});
it('does not report a new account when Supabase obscures an existing email', async () => {
  jest.mocked(supabase.auth.signUp).mockResolvedValueOnce({ data: { user: { identities: [] }, session: null }, error: null } as any);
  await expect(registerPlayer(input)).rejects.toThrow('may already have an account');
});
it('resends confirmation with the same explicit callback and reports server failures', async () => {
  await resendConfirmation(input.email);
  expect(supabase.auth.resend).toHaveBeenCalledWith({ type: 'signup', email: 'player@example.com', options: { emailRedirectTo: 'businessempire://auth/callback' } });
  jest.mocked(supabase.auth.resend).mockResolvedValueOnce({ error: new Error('rate limited') } as any);
  await expect(resendConfirmation(input.email)).rejects.toThrow('rate limited');
});
it('consumes the native Google browser callback', async () => {
  expect(await signInWithGoogle()).toBe('success');
  expect(WebBrowser.openAuthSessionAsync).toHaveBeenCalledWith('https://accounts.google.com/test', 'businessempire://auth/callback');
  expect(handleAuthDeepLink).toHaveBeenCalledWith('businessempire://auth/callback?code=test');
});
it('uses same-tab web navigation without opening a blocked popup', async () => {
  Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  expect(await signInWithGoogle()).toBe('redirecting');
  expect(Linking.openURL).toHaveBeenCalledWith('https://accounts.google.com/test');
  expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
  expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: {
    redirectTo: 'http://localhost:8081/auth/callback', skipBrowserRedirect: true, queryParams: { prompt: 'select_account' },
  } });
});
it.each(['cancel', 'dismiss'])('returns Google cancellation for %s without consuming a session', async type => {
  jest.mocked(WebBrowser.openAuthSessionAsync).mockResolvedValueOnce({ type } as any);
  expect(await signInWithGoogle()).toBe('cancelled');
  expect(handleAuthDeepLink).not.toHaveBeenCalled();
});
it('does not silently succeed when Google callback exchange fails', async () => {
  jest.mocked(handleAuthDeepLink).mockResolvedValueOnce(false);
  await expect(signInWithGoogle()).rejects.toThrow('did not complete');
});
it('does not navigate when the provider rejects the request', async () => {
  jest.mocked(supabase.auth.signInWithOAuth).mockResolvedValueOnce({ data: { provider: 'google', url: null }, error: new Error('provider unavailable') } as any);
  await expect(signInWithGoogle()).rejects.toThrow('provider unavailable');
  expect(Linking.openURL).not.toHaveBeenCalled();
  expect(WebBrowser.openAuthSessionAsync).not.toHaveBeenCalled();
});
it('provides actionable confirmation, connection, credential and rate-limit errors', () => {
  expect(authErrorMessage({ code: 'email_not_confirmed' })).toContain('resend');
  expect(authErrorMessage({ code: 'invalid_credentials' })).toBe('Wrong email or password.');
  expect(authErrorMessage(new Error('Failed to fetch'))).toContain('connection');
  expect(authErrorMessage({ code: 'over_email_send_rate_limit' })).toContain('wait a minute');
});
