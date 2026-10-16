import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from './supabase';
import { handleAuthDeepLink, looksLikeEmail } from './authLink';
import { getAuthRedirectUrl } from './authRedirect';
import { empireNameError, normalizeIdentityName, normalizePlayerBio, playerNameError } from '../utils/playerName';

export function authErrorMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : (error as { message?: string } | null)?.message;
  if (code === 'email_not_confirmed') return 'Confirm your email before signing in. You can resend the confirmation below.';
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message ?? '')) return 'Wrong email or password.';
  if (code === 'user_already_exists') return 'This email already has an account. Sign in instead.';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'Too many requests. Please wait a minute before trying again.';
  if (code === 'provider_disabled') return 'Google sign-in is currently unavailable. Please use email or try again later.';
  if (/fetch|network|connection/i.test(message ?? '')) return 'Could not reach the server. Check your connection and try again.';
  return message || 'Sign-in could not complete. Please try again.';
}

interface Registration {
  email: string;
  password: string;
  username: string;
  empire: string;
  avatarId: string;
  playerBio: string;
}

/** Both registration entry points use the same identity and redirect contract. */
export async function registerPlayer(input: Registration) {
  const identityError = playerNameError(input.username) || empireNameError(input.empire);
  if (identityError) throw new Error(identityError);
  if (!looksLikeEmail(input.email)) throw new Error('That does not look like an email address.');
  if (input.password.length < 6) throw new Error('Password must be at least 6 characters.');
  const username = normalizeIdentityName(input.username);
  const { data: taken, error: checkError } = await supabase.rpc('is_username_taken', { uname: username });
  if (checkError) throw new Error('Could not verify your player name. Please try again.');
  if (taken) throw new Error('Player name already taken. Choose another, or sign in to your existing account.');
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim(), password: input.password,
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
      data: { username, empire_name: normalizeIdentityName(input.empire), avatar_id: input.avatarId,
        player_bio: normalizePlayerBio(input.playerBio) },
    },
  });
  if (error) throw error;
  if (!data.session && data.user?.identities?.length === 0) {
    throw new Error('This email may already have an account. Sign in, or use Forgot password.');
  }
  if (!data.user && !data.session) throw new Error('Account creation did not complete. Please try again.');
  return data;
}

export async function resendConfirmation(email: string): Promise<void> {
  if (!looksLikeEmail(email)) throw new Error('Enter your email address first.');
  const { error } = await supabase.auth.resend({
    type: 'signup', email: email.trim(), options: { emailRedirectTo: getAuthRedirectUrl() },
  });
  if (error) throw error;
}

export async function signInWithGoogle(): Promise<'success' | 'cancelled' | 'redirecting'> {
  const redirectUri = getAuthRedirectUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google', options: {
      redirectTo: redirectUri, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  if (!data.url) throw new Error('Could not open Google sign-in. Please try again.');
  if (Platform.OS === 'web') {
    // Same-tab navigation avoids popup blockers and retains this origin's PKCE verifier.
    await Linking.openURL(data.url);
    return 'redirecting';
  }
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUri);
  if (result.type === 'cancel' || result.type === 'dismiss') return 'cancelled';
  if (result.type !== 'success' || !result.url || !await handleAuthDeepLink(result.url)) {
    throw new Error('Google sign-in did not complete. Please try again.');
  }
  return 'success';
}
