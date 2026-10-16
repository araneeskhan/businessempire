import { useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput, KeyboardAvoidingView, ScrollView, Animated, type TextProps } from 'react-native';
import { GameModal as Modal } from "./GameModal";
import { useAuthStore } from '../store/authStore';
import { useGameStore } from '../store/gameStore';
import { getAvatar } from '../data/avatars';
import { empireName, empireNameError, normalizeIdentityName, playerNameError, PLAYER_NAME_MAX, EMPIRE_NAME_MAX } from '../utils/playerName';
import { Icons }        from '../theme/icons';
import { GameButton, InlineBanner, ToastPortal } from './ui';
import { shakeDurations } from '../theme/motion';
import { CheckEmailModal } from './CheckEmailModal';
import { looksLikeEmail } from '../lib/authLink';
import { authErrorMessage, registerPlayer, signInWithGoogle } from '../lib/authFlow';
import { Btn3D } from './ui3d';
import { localizedFont, translateLabel, useLanguage } from '../i18n';
import { directionProps } from '../i18n/layoutDirection';

function Copy({ children, style, ...rest }: TextProps) {
  const language = useLanguage();
  return <Text {...rest} style={[style, localizedFont(language.code), { writingDirection: 'auto' }]}>
    {typeof children === 'string' ? translateLabel(children) : children}
  </Text>;
}

interface Props {
  visible:   boolean;
  onClose:   () => void;
}

export function GuestUpgradeModal({ visible, onClose }: Props) {
  const language = useLanguage();
  const [username,  setUsername]  = useState('');
  const [empire, setEmpire] = useState(() => empireName(useGameStore.getState().empireNamee));
  const [email,     setEmail]     = useState('');
  const [password,  setPassword]  = useState('');
  const [showPass,  setShowPass]  = useState(false);
  const [error,     setError]     = useState('');
  const [loading,   setLoading]   = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  /**
   * The address a confirmation mail was actually sent to, or ''.
   *
   * ⚠️ This replaced an inline banner reading "Almost there! Check your email
   * to confirm, then sign back in." — copy that pointed a GUEST at a screen
   * guests cannot reach. Settings hides Sign Out for guests on purpose
   * (`signOut()` wipes the local save), so the only way to act on that
   * sentence was the one button that would destroy the empire they had just
   * asked to protect. The real mechanism is the confirmation deep link, which
   * signs them in on this device with the save untouched, and that is what
   * CheckEmailModal says.
   */
  const [confirmSentTo, setConfirmSentTo] = useState('');
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const inFlight = useRef(false);
  const setSession = useAuthStore(s => s.setSession);

  const shake = () => Animated.sequence([
    Animated.timing(shakeAnim, { toValue: 10,  duration: shakeDurations[0], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: -10, duration: shakeDurations[1], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: 6,   duration: shakeDurations[2], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: -6,  duration: shakeDurations[3], useNativeDriver: true }),
    Animated.timing(shakeAnim, { toValue: 0,   duration: shakeDurations[4], useNativeDriver: true }),
  ]).start();

  const reset = () => {
    setUsername(''); setEmail(''); setPassword('');
    setEmpire(empireName(useGameStore.getState().empireNamee));
    setError(''); setShowPass(false); setConfirmSentTo('');
  };

  const handleClose = () => {
    if (inFlight.current) return;
    reset(); onClose();
  };

  const handleSignIn = () => {
    if (inFlight.current) return;
    handleClose();
    useAuthStore.getState().openGuestSignIn();
  };

  const handleSubmit = async () => {
    if (inFlight.current) return;
    setError('');
    useAuthStore.getState().setAuthError('');
    const identityError = playerNameError(username) || empireNameError(empire);
    if (identityError) { setError(identityError); shake(); return; }
    if (!email.trim())    { setError('Enter your email.'); shake(); return; }
    // A typo here is unrecoverable in a way it is not on the sign-in form:
    // the confirmation link is the ONLY route back to this account, and a
    // guest cannot simply sign in again to correct it.
    if (!looksLikeEmail(email)) { setError('That does not look like an email address.'); shake(); return; }
    if (!password.trim() || password.length < 6) { setError('Password must be at least 6 characters.'); shake(); return; }

    inFlight.current = true;
    setLoading(true);
    try {
      const data = await registerPlayer({
        email, password, username, empire,
        avatarId: getAvatar(useGameStore.getState().avatarId).id,
        playerBio: useGameStore.getState().playerBio,
      });
      useGameStore.getState().setEmpireNamee(normalizeIdentityName(empire));

      if (data.session) {
        setSession(data.session);
        reset();
        onClose();
      } else {
        setConfirmSentTo(email.trim());
      }
    } catch (err) { setError(authErrorMessage(err)); shake(); }
    finally { inFlight.current = false; setLoading(false); }
  };

  const handleGoogle = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setGoogleBusy(true);
    setError('');
    useAuthStore.getState().setAuthError('');
    try {
      const result = await signInWithGoogle();
      if (result === 'success') { reset(); onClose(); }
    } catch (err) { setError(authErrorMessage(err)); }
    finally { inFlight.current = false; setLoading(false); setGoogleBusy(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={handleClose}>
      {/* See the native-window rule in ui/Toast.tsx. */}
      <ToastPortal />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="height">
        <View {...directionProps(language.rtl ? 'rtl' : 'ltr', s.root)}>
          
          <View style={s.card}>
            <View style={s.headerBar}>
              <Copy style={s.headerTitle}>LINK ACCOUNT</Copy>
            </View>

            <View style={s.header}>
              <View style={s.headerLeft}>
                <View style={s.iconWrap}>
                  <Icons.user size={24} color="#7CB3E8" />
                </View>
                <View>
                  <Copy style={s.title}>Save to Cloud</Copy>
                  <Copy style={s.subtitle}>Never lose your empire</Copy>
                </View>
              </View>
              <Pressable onPress={handleClose} disabled={loading} hitSlop={10} style={s.closeIconWell}
                accessibilityRole="button" accessibilityLabel="Continue as Guest" accessibilityState={{ disabled: loading }}>
                <Icons.close size={18} color="#94A3B8" />
              </Pressable>
            </View>

            <View style={s.accountActions}>
              <Btn3D label="Sign In" material="blue" fullWidth disabled={loading}
                icon={<Icons.key size={16} color="#FFFFFF" />} onPress={handleSignIn} />
              <Btn3D label={googleBusy ? 'Opening Google...' : 'Continue with Google'} material="paper" fullWidth disabled={loading}
                icon={<Icons.google size={18} />} onPress={handleGoogle} />
            </View>

            <ScrollView style={s.scroll} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag" showsVerticalScrollIndicator>

              <View style={s.benefitsCard}>
                {[
                  { icon: 'sparkles' as const,  label: 'Cloud save — never lose progress' },
                  { icon: 'trophy' as const,    label: 'Leaderboard & global rankings' },
                  { icon: 'refresh' as const,   label: 'Sync across all your devices' },
                ].map(({ icon, label }) => {
                  const Ic = Icons[icon];
                  return (
                    <View key={label} style={s.benefitRow}>
                      <View style={s.benefitIconWell}><Ic size={14} color="#7CB3E8" /></View>
                      <Copy style={s.benefitText}>{label}</Copy>
                    </View>
                  );
                })}
              </View>

              <Copy style={s.sectionLabel}>PUBLIC PLAYER NAME</Copy>
              <InputField
                icon="user"
                placeholder="Player name"
                value={username}
                onChange={setUsername}
                maxLength={PLAYER_NAME_MAX}
              />
              <Copy style={s.sectionLabel}>EMPIRE NAME</Copy>
              <InputField icon="briefcase" placeholder="Empire name" value={empire} onChange={setEmpire}
                maxLength={EMPIRE_NAME_MAX} />

              <Copy style={s.sectionLabel}>ACCOUNT DETAILS</Copy>
              <InputField
                icon="mail"
                placeholder="Email address"
                value={email}
                onChange={setEmail}
                keyboardType="email-address"
                autoComplete="email"
              />
              <InputField
                icon="key"
                placeholder="Password (min. 6 chars)"
                value={password}
                onChange={setPassword}
                secureTextEntry={!showPass}
                rightEl={
                  <Pressable onPress={() => setShowPass(v => !v)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Toggle password visibility">
                    {showPass ? <Icons.eyeOff size={18} color="#94A3B8" /> : <Icons.eye size={18} color="#94A3B8" />}
                  </Pressable>
                }
              />

              <Animated.View style={{ transform: [{ translateX: shakeAnim }], marginTop: 16 }}>
                {!!error && <InlineBanner severity="negative" icon="warning" title={error} style={{ marginBottom: 16 }} />}

                <View style={loading ? { opacity: 0.5, pointerEvents: 'none' } : undefined}>
                  <GameButton
                    label={loading ? "PLEASE WAIT..." : "CREATE ACCOUNT"}
                    onPress={handleSubmit}
                    color="green"
                  />
                </View>
              </Animated.View>

              <Copy style={s.note}>
                Your local progress will be synced to your new account automatically.
              </Copy>
            </ScrollView>
            <View style={s.guestFooter}>
              <Btn3D label="Continue as Guest" material="steel" fullWidth disabled={loading}
                onPress={handleClose} />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Dismissing it closes this sheet too: the form behind it is spent —
          the account exists and the next step is in their inbox, so leaving a
          live CREATE ACCOUNT button under the dialog only invites a second
          sign-up against an address that already has one. */}
      <CheckEmailModal
        visible={confirmSentTo !== ''}
        kind="confirm"
        email={confirmSentTo}
        onClose={handleClose}
      />
    </Modal>
  );
}

function InputField({
  icon, placeholder, value, onChange, secureTextEntry, keyboardType, autoComplete, maxLength, rightEl,
}: {
  icon: keyof typeof Icons; placeholder: string; value: string; onChange: (v: string) => void;
  secureTextEntry?: boolean; keyboardType?: any; autoComplete?: any; maxLength?: number; rightEl?: React.ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  const language = useLanguage();
  const literal = icon === 'key' || keyboardType === 'email-address';
  const IconComp = Icons[icon] as any;
  return (
    <View style={[inf.wrap, focused && inf.wrapFocused]}>
      <IconComp size={16} color={focused ? '#F59E0B' : '#94A3B8'} />
      <TextInput
        style={[inf.input, localizedFont(language.code), { writingDirection: literal ? 'ltr' : 'auto', textAlign: literal ? 'left' : language.rtl ? 'right' : 'left' }]}
        placeholder={translateLabel(placeholder)}
        placeholderTextColor="#94A3B8"
        value={value}
        onChangeText={onChange}
        secureTextEntry={secureTextEntry}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={autoComplete}
        maxLength={maxLength}
        accessibilityLabel={translateLabel(placeholder)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
      {rightEl}
    </View>
  );
}

const inf = StyleSheet.create({
  wrap: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    borderTopColor: '#1E293B',
    borderLeftColor: '#1E293B',
    borderBottomColor: '#FFFFFF',
    borderRightColor: '#FFFFFF',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    marginBottom: 8,
  },
  wrapFocused: { borderTopColor: '#F59E0B', borderLeftColor: '#F59E0B' },
  input: { flex: 1, fontFamily: 'Nunito_600SemiBold', fontSize: 14, color: '#1E293B', paddingVertical: 2 },
});

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'rgba(45, 58, 92, 0.85)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  scroll: { flexShrink: 1, minHeight: 0 },
  accountActions: { paddingHorizontal: 16, paddingBottom: 12, flexShrink: 0, gap: 8 },
  guestFooter: { padding: 16, flexShrink: 0 },
  
  card: {
    backgroundColor: '#FFF5E4',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderBottomWidth: 4,
    borderBottomColor: '#1E293B',
    overflow: 'hidden',
    width: '100%', maxWidth: 420, maxHeight: '100%', flexShrink: 1,
  },

  headerBar: {
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: '#7CB3E8',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0,0,0,0.15)',
  },
  headerTitle: {
    fontFamily: 'Nunito_900Black',
    fontSize: 12,
    color: '#FFFFFF',
    textTransform: 'uppercase',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconWrap: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: '#7CB3E818',
    alignItems: 'center', justifyContent: 'center',
  },
  title:    { fontFamily: 'Nunito_900Black', fontSize: 20, color: '#1E293B' },
  subtitle: { fontFamily: 'Nunito_600SemiBold', fontSize: 13, color: '#64748B', marginTop: 2 },
  closeIconWell: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: '#94A3B818',
    alignItems: 'center', justifyContent: 'center',
  },

  body: { paddingHorizontal: 20, paddingBottom: 24 },

  benefitsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1.5, borderColor: '#E2E8F0',
    borderBottomWidth: 4, borderBottomColor: '#CBD5E1',
    padding: 16,
    gap: 12,
    marginBottom: 20,
  },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  benefitIconWell: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#7CB3E818', alignItems: 'center', justifyContent: 'center' },
  benefitText: { fontFamily: 'Nunito_600SemiBold', color: '#475569', fontSize: 13 },

  sectionLabel: {
    fontFamily: 'Nunito_800ExtraBold', color: '#94A3B8',
    marginTop: 8, marginBottom: 8,
    fontSize: 10, letterSpacing: 1,
  },

  note: {
    fontFamily: 'Nunito_600SemiBold', color: '#94A3B8',
    textAlign: 'center',
    marginTop: 20,
    fontSize: 12,
  },
});
