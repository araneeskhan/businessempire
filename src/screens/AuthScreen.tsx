import React, { useRef, useState, useEffect } from 'react';
import {
  View, StyleSheet, TextInput, Pressable,
  KeyboardAvoidingView, Platform, Animated, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Linking    from 'expo-linking';
import { supabase }     from '../lib/supabase';
import { useAuthStore } from '../store/authStore';
import { Icons, type IconName } from '../theme/icons';
import { shakeDurations } from '../theme/motion';
import { GameBackground } from '../components/ui/GameBackground';
import {
  Panel, Well, Btn3D, Slot3D, Tabs3D,
  T3D, Value, ValueSm, Caption, Label,
  inkOnDark, type MaterialName,
} from '../components/ui3d';

type Mode = 'signin' | 'signup' | 'reset';

// ─────────────────────────────────────────────────────────────────────────────
// INPUT FIELD — a recessed Well that lights up on focus
// ─────────────────────────────────────────────────────────────────────────────
function Field({
  icon, placeholder, value, onChange, secureTextEntry,
  keyboardType, autoCapitalize, autoComplete, rightEl,
}: {
  icon: IconName; placeholder: string; value: string; onChange: (v: string) => void;
  secureTextEntry?: boolean; keyboardType?: any; autoCapitalize?: any;
  autoComplete?: any; rightEl?: React.ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const Ic = Icons[icon];

  return (
    <Well
      style={[fi.wrap, focused && fi.wrapFocused]}
      contentStyle={fi.content}
    >
      <Ic size={16} color={focused ? inkOnDark.money : inkOnDark.muted} />
      <TextInput
        style={fi.input}
        placeholder={placeholder}
        placeholderTextColor={inkOnDark.muted}
        value={value}
        onChangeText={onChange}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize ?? 'none'}
        autoComplete={autoComplete}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {rightEl}
    </Well>
  );
}

const fi = StyleSheet.create({
  wrap:        { alignSelf: 'stretch', borderColor: 'rgba(0,0,0,0.35)' },
  wrapFocused: { borderColor: '#FFD24A' },
  content:     { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 13 },
  input: {
    flex: 1,
    fontSize: 15,
    color: '#FFFFFF',
    fontFamily: 'Fredoka_500Medium',
    paddingVertical: 0,
  },
});

/** Circular social / guest entry point. */
function SocialButton({
  icon, label, material, onPress,
}: { icon: React.ReactNode; label: string; material: MaterialName; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={so.wrap} accessibilityRole="button" accessibilityLabel={label}>
      <Slot3D size={54} material={material} icon={icon} />
      <Caption size={11}>{label}</Caption>
    </Pressable>
  );
}

const so = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 6 },
});

// ─────────────────────────────────────────────────────────────────────────────
// MAIN SCREEN
// ─────────────────────────────────────────────────────────────────────────────
export default function AuthScreen() {
  const [mode,        setMode]        = useState<Mode>('signin');
  const [email,       setEmail]       = useState('');
  const [password,    setPassword]    = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [username,    setUsername]    = useState('');
  const [error,       setError]       = useState('');
  const [info,        setInfo]        = useState('');
  const [loading,     setLoading]     = useState(false);
  const [showPass,    setShowPass]    = useState(false);
  const [checking,    setChecking]    = useState(false);

  const shakeAnim         = useRef(new Animated.Value(0)).current;
  const setGuest          = useAuthStore(s => s.setGuest);
  const setSession        = useAuthStore(s => s.setSession);
  const passwordResetMode = useAuthStore(s => s.passwordResetMode);
  const setResetMode      = useAuthStore(s => s.setPasswordResetMode);

  useEffect(() => { if (passwordResetMode) setMode('reset'); }, [passwordResetMode]);

  const shake = () => Animated.sequence([
    Animated.timing(shakeAnim, { toValue: 10,  duration: shakeDurations[0], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: -10, duration: shakeDurations[1], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: 6,   duration: shakeDurations[2], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: -6,  duration: shakeDurations[3], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: 0,   duration: shakeDurations[4], useNativeDriver: true }),
  ]).start();

  const switchMode = (m: Mode) => { setMode(m); setError(''); setInfo(''); };

  const handleSubmit = async () => {
    setError(''); setInfo('');
    if (mode === 'reset') {
      if (!password.trim()) { setError('Enter a new password.'); shake(); return; }
      if (password.length < 6) { setError('Password must be at least 6 characters.'); shake(); return; }
      if (password !== confirmPass) { setError('Passwords do not match.'); shake(); return; }
      setLoading(true);
      try {
        const { error: err } = await supabase.auth.updateUser({ password });
        if (err) { setError(err.message); shake(); return; }
        setInfo('Password updated!');
        setResetMode(false); switchMode('signin');
      } catch { setError('Something went wrong.'); shake(); }
      finally { setLoading(false); }
      return;
    }
    if (!email.trim() || !password.trim()) { setError('Please fill in all fields.'); shake(); return; }
    if (mode === 'signup' && !username.trim()) { setError('Please enter a username.'); shake(); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters.'); shake(); return; }
    setLoading(true);
    try {
      if (mode === 'signup') {
        setChecking(true);
        const { data: taken, error: rpcErr } = await supabase.rpc('is_username_taken', { uname: username.trim() });
        setChecking(false);
        if (rpcErr) {
          console.error('is_username_taken RPC failed:', rpcErr);
          setError(`Could not verify username: ${rpcErr.message}`);
          shake();
          return;
        }
        if (taken)  { setError('Username already taken.'); shake(); return; }
        const { data, error: err } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { username: username.trim() } } });
        if (err) { setError(err.message); shake(); return; }
        if (data.session) setSession(data.session);
        else { setInfo('Check your email to confirm your account.'); switchMode('signin'); }
      } else {
        const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) { setError(err.message.includes('Invalid login') ? 'Wrong email or password.' : err.message); shake(); return; }
        if (data.session) setSession(data.session);
      }
    } catch { setError('Something went wrong.'); shake(); }
    finally { setLoading(false); }
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setError('');
    const redirectUri = Linking.createURL('/auth/callback');
    const { data, error: err } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectUri, skipBrowserRedirect: true } });
    if (err || !data.url) { setError(`Could not start ${provider} sign-in.`); return; }
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUri);
    if (result.type === 'cancel') setError('Sign-in cancelled.');
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) { setError('Enter your email first, then tap forgot password.'); return; }
    await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL('/auth/callback') });
    setInfo('Reset link sent — check your inbox.');
  };

  const isSignIn = mode === 'signin';
  const isReset  = mode === 'reset';
  const busy     = loading || checking;

  const passwordToggle = (
    <Pressable onPress={() => setShowPass(v => !v)} hitSlop={12} accessibilityLabel="Toggle password visibility">
      {showPass
        ? <Icons.eyeOff size={16} color={inkOnDark.muted} />
        : <Icons.eye    size={16} color={inkOnDark.muted} />}
    </Pressable>
  );

  return (
    <GameBackground style={s.root}>
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={s.kav} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={s.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* ══ HERO ══════════════════════════════════════════════════════ */}
            <View style={s.hero}>
              <Slot3D size={92} material="gold" icon={<Icons.crown size={44} color="#FFFFFF" />} />
              <Label size={11}>Business Empire</Label>
              <T3D variant="display" size={32} align="center">
                {isReset ? 'Reset Password' : isSignIn ? 'Welcome Back' : 'Start Your Empire'}
              </T3D>
            </View>

            {/* ══ FORM CARD ═════════════════════════════════════════════════ */}
            <Panel padding={16} elevation="lg">
              {!isReset && (
                <Tabs3D
                  tabs={[
                    { key: 'signin', label: 'Sign In' },
                    { key: 'signup', label: 'Sign Up' },
                  ]}
                  active={mode}
                  onChange={k => switchMode(k as Mode)}
                  material="gold"
                  style={s.tabs}
                />
              )}

              {isReset && (
                <View style={s.resetRow}>
                  <Slot3D size={40} material="gold" icon={<Icons.key size={19} color="#FFFFFF" />} />
                  <Value size={15} containerStyle={s.shrink}>Set a new password</Value>
                </View>
              )}

              {/* Fields — the shake is the error feedback */}
              <Animated.View style={[s.fields, { transform: [{ translateX: shakeAnim }] }]}>
                {isReset ? (
                  <>
                    <Field
                      icon="key" placeholder="New password (6+ characters)"
                      value={password} onChange={setPassword}
                      secureTextEntry={!showPass} rightEl={passwordToggle}
                    />
                    <Field
                      icon="key" placeholder="Confirm new password"
                      value={confirmPass} onChange={setConfirmPass}
                      secureTextEntry={!showPass}
                    />
                  </>
                ) : (
                  <>
                    {mode === 'signup' && (
                      <Field icon="user" placeholder="Username" value={username} onChange={setUsername} />
                    )}
                    <Field
                      icon="mail" placeholder="Your e-mail address"
                      value={email} onChange={setEmail}
                      keyboardType="email-address" autoComplete="email"
                    />
                    <Field
                      icon="key" placeholder="Password"
                      value={password} onChange={setPassword}
                      secureTextEntry={!showPass} rightEl={passwordToggle}
                    />
                  </>
                )}
              </Animated.View>

              {isSignIn && (
                <Pressable onPress={handleForgotPassword} hitSlop={10} style={s.forgotBtn}>
                  <ValueSm size={12} ink="money">Forgot password?</ValueSm>
                </Pressable>
              )}

              {!!error && (
                <Well contentStyle={s.banner} style={s.bannerWrap}>
                  <Icons.warning size={14} color={inkOnDark.bad} />
                  <ValueSm size={12} ink="bad" containerStyle={s.shrink}>{error}</ValueSm>
                </Well>
              )}
              {!!info && (
                <Well contentStyle={s.banner} style={s.bannerWrap}>
                  <Icons.sparkles size={14} color={inkOnDark.good} />
                  <ValueSm size={12} ink="good" containerStyle={s.shrink}>{info}</ValueSm>
                </Well>
              )}

              <Btn3D
                label={busy
                  ? (checking ? 'Checking…' : 'Please wait…')
                  : isReset ? 'Update Password'
                  : isSignIn ? 'Sign In' : 'Sign Up'}
                material="blue"
                size="lg"
                fullWidth
                glow={!busy}
                disabled={busy}
                haptic="success"
                onPress={handleSubmit}
                style={s.cta}
              />

              {!isReset && (
                <>
                  <View style={s.orRow}>
                    <View style={s.orLine} />
                    <Label size={10}>Or sign in with</Label>
                    <View style={s.orLine} />
                  </View>

                  <View style={s.socialRow}>
                    {Platform.OS === 'ios' && (
                      <SocialButton
                        label="Apple"
                        material="slate"
                        icon={<Icons.crown size={24} color="#FFFFFF" />}
                        onPress={() => handleOAuth('apple')}
                      />
                    )}
                    <SocialButton
                      label="Google"
                      material="paper"
                      icon={<Icons.google size={24} />}
                      onPress={() => handleOAuth('google')}
                    />
                    <SocialButton
                      label="Guest"
                      material="purple"
                      icon={<Icons.user size={24} color="#FFFFFF" />}
                      onPress={setGuest}
                    />
                  </View>

                  <View style={s.switchRow}>
                    <Caption size={12}>
                      {isSignIn ? "Don't have an account? " : 'Already have an account? '}
                    </Caption>
                    <Pressable onPress={() => switchMode(isSignIn ? 'signup' : 'signin')} hitSlop={10}>
                      <ValueSm size={12} ink="money">{isSignIn ? 'Sign up' : 'Sign in'}</ValueSm>
                    </Pressable>
                  </View>
                </>
              )}
            </Panel>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </GameBackground>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1 },
  safe:   { flex: 1 },
  kav:    { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 24, gap: 22 },
  shrink: { flex: 1, minWidth: 0 },

  hero: { alignItems: 'center', gap: 8 },

  tabs:   { marginBottom: 14 },
  fields: { gap: 10 },

  resetRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },

  forgotBtn: { alignSelf: 'flex-end', paddingVertical: 8 },

  bannerWrap: { marginTop: 4 },
  banner:     { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },

  cta: { marginTop: 12 },

  orRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18, marginBottom: 14 },
  orLine: { flex: 1, height: 1.5, backgroundColor: 'rgba(255,255,255,0.14)' },

  socialRow: { flexDirection: 'row', justifyContent: 'center', gap: 22 },

  switchRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 18 },
});
