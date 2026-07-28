import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, AppState } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableFreeze } from 'react-native-screens';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import {
  Fredoka_400Regular,
  Fredoka_500Medium,
  Fredoka_600SemiBold,
  Fredoka_700Bold,
} from '@expo-google-fonts/fredoka';
import {
  Nunito_400Regular,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
} from '@expo-google-fonts/nunito';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { FloatingNumbersProvider } from './src/context/FloatingNumbersContext';
import { ClockProvider }           from './src/context/ClockContext';
import { CoachmarkProvider }       from './src/context/CoachmarkContext';
import { CoachmarkOverlay }        from './src/components/ui/CoachmarkOverlay';
import { ToastProvider }           from './src/components/ui/Toast';
import { AchievementToast }      from './src/components/AchievementToast';
import { OfflineEarningsModal }  from './src/components/OfflineEarningsModal';
import { DailyBonusModal }       from './src/components/DailyBonusModal';
import { GuestUpgradeModal }     from './src/components/GuestUpgradeModal';
import TabNavigator              from './src/navigation/TabNavigator';
import AuthScreen                from './src/screens/AuthScreen';
import OnboardingScreen          from './src/screens/OnboardingScreen';
import { useGameLoop }           from './src/hooks/useGameLoop';
import { useOfflineEarnings }    from './src/hooks/useOfflineEarnings';
import { useCloudSync }          from './src/hooks/useCloudSync';
import { useGameStore }          from './src/store/gameStore';
import { useAuthStore }          from './src/store/authStore';
import { supabase }              from './src/lib/supabase';
import { colors }                from './src/theme';
import { surface, brand, semantic, border as tokenBorder, fontFamily } from './src/theme/tokens';
import { hydrateSkinTheme } from './src/theme/skinTheme';
import { initSentry, SentryWrap, addBreadcrumb } from './src/lib/sentry';
import { initAnalytics, trackAppOpen, track }    from './src/lib/analytics';
import { initAudio, playMusic, pauseMusic }      from './src/lib/audio';
import {
  ensureAndroidChannel,
  scheduleAllNotifications,
  cancelAllGameNotifications,
} from './src/lib/notify';

// Freeze inactive screens. Bottom tabs keep every visited screen mounted, so
// without this the five screens you cannot see still re-render on every tab
// switch and every store change. react-freeze suspends them until focused.
enableFreeze(true);

initSentry();
initAnalytics();
trackAppOpen();
// Restore the saved skin theme (dark/light). Fire-and-forget — components
// re-render via useSyncExternalStore once it resolves.
hydrateSkinTheme();

// Required for OAuth web sessions to complete properly
WebBrowser.maybeCompleteAuthSession();

const ONBOARDING_KEY = 'onboarding_done';
const CLOUD_PROMPT_KEY = 'cloud_prompt_shown';

// Parse Supabase auth tokens from a deep link URL fragment
// Handles: businessempire://auth/callback#access_token=...&type=signup|recovery
async function handleAuthDeepLink(url: string) {
  const fragment = url.split('#')[1] ?? '';
  if (!fragment) return;
  const params = new URLSearchParams(fragment);
  const accessToken  = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  const type         = params.get('type');

  if (!accessToken) return;

  if (type === 'recovery') {
    // Password reset link — set the session so the user can update their password,
    // then flip passwordResetMode so AuthScreen shows the "Set new password" form.
    if (refreshToken) {
      await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    }
    useAuthStore.getState().setPasswordResetMode(true);
    return;
  }

  // Email confirmation or OAuth callback — establish the session
  if (refreshToken) {
    const { data } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (data.session) {
      useAuthStore.getState().setSession(data.session);
    }
  }
}

function GameRoot() {
  useGameLoop();
  useOfflineEarnings();
  useCloudSync();

  // ── Session tracking + notifications ─────────────────────────────────────
  const sessionStartRef = useRef(Date.now());
  useEffect(() => {
    ensureAndroidChannel();
    initAudio().then(() => playMusic());

    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'background' || nextState === 'inactive') {
        track('session_end', {
          session_length_s: Math.round((Date.now() - sessionStartRef.current) / 1000),
        });
        sessionStartRef.current = Date.now();
        scheduleAllNotifications();
        pauseMusic();
      } else if (nextState === 'active') {
        cancelAllGameNotifications();
        playMusic();
      }
    });
    return () => sub.remove();
  }, []);

  const [showDaily,      setShowDaily]  = useState(false);
  const hasHydrated      = useGameStore(s => s._hasHydrated);
  const isDailyReady     = useGameStore(s => s.isDailyBonusReady);
  const offlineEarnings  = useGameStore(s => s.offlineEarnings);

  useEffect(() => {
    if (!hasHydrated || offlineEarnings !== null) return;
    if (isDailyReady()) {
      const t = setTimeout(() => setShowDaily(true), 700);
      return () => clearTimeout(t);
    }
  }, [hasHydrated, offlineEarnings]);

  // ── Guest → "save your progress to the cloud" nudge ───────────────────────
  // Onboarding drops new players straight into the game as a guest instead of
  // gating them behind sign-up. This is the one-time follow-up: invite them
  // to create an account once they've actually seen the game, rather than
  // fighting them for an email address before they know if they even like it.
  // Shown once ever (tracked in AsyncStorage, not game state — it's a
  // UI nag, not progress) — after that it's just the Profile → Save Progress
  // button, same as everyone else.
  const [showCloudPrompt, setShowCloudPrompt] = useState(false);
  const isGuest = useAuthStore(s => s.isGuest);

  useEffect(() => {
    if (!isGuest || !hasHydrated) return;
    let cancelled = false;
    let t: ReturnType<typeof setTimeout> | undefined;
    AsyncStorage.getItem(CLOUD_PROMPT_KEY).then(shown => {
      if (cancelled || shown === 'true') return;
      t = setTimeout(() => setShowCloudPrompt(true), 1500);
    });
    return () => { cancelled = true; if (t) clearTimeout(t); };
  }, [isGuest, hasHydrated]);

  const dismissCloudPrompt = () => {
    setShowCloudPrompt(false);
    AsyncStorage.setItem(CLOUD_PROMPT_KEY, 'true').catch(() => {});
  };

  return (
    <>
      <StatusBar style="light" backgroundColor="transparent" translucent />
      <TabNavigator />
      <AchievementToast />
      <OfflineEarningsModal />
      <DailyBonusModal visible={showDaily} onClose={() => setShowDaily(false)} />
      {showCloudPrompt && <GuestUpgradeModal visible onClose={dismissCloudPrompt} />}
      <CoachmarkOverlay />
    </>
  );
}

function App() {
  const [fontsLoaded] = useFonts({
    Fredoka_400Regular,
    Fredoka_500Medium,
    Fredoka_600SemiBold,
    Fredoka_700Bold,
    Nunito_400Regular,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });
  const setSession          = useAuthStore(s => s.setSession);
  const session             = useAuthStore(s => s.session);
  const isGuest             = useAuthStore(s => s.isGuest);
  const loading             = useAuthStore(s => s.loading);
  const passwordResetMode   = useAuthStore(s => s.passwordResetMode);
  const [onboardingDone, setOnboardingDone] = useState<boolean | null>(null);

  useEffect(() => {
    // Restore onboarding flag + existing Supabase session
    AsyncStorage.getItem(ONBOARDING_KEY).then(v => setOnboardingDone(v === 'true'));
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));

    // Listen for live auth state changes (token refresh, sign-out, OAuth callbacks)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    // Handle deep links: email confirmation, password reset, OAuth redirect
    const handleUrl = ({ url }: { url: string }) => { handleAuthDeepLink(url); };
    const linkSub = Linking.addEventListener('url', handleUrl);

    // Handle the URL that launched the app (cold start from a link)
    Linking.getInitialURL().then(url => { if (url) handleAuthDeepLink(url); });

    return () => {
      subscription.unsubscribe();
      linkSub.remove();
    };
  }, []);

  const handleOnboardingDone = async () => {
    await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    setOnboardingDone(true);
    track('onboarding_complete');
    // Kick off tutorial step 1 — spotlight the BUY button on the Properties tab
    if (useGameStore.getState().tutorialStep === 0) {
      useGameStore.getState().advanceTutorial();
    }
    // Drop straight into the game as a guest instead of gating a brand-new
    // player behind sign-up/sign-in — the cloud-save prompt in GameRoot
    // invites them to create an account once they've actually seen the game.
    // (Guarded on `session` in case a deep link somehow already authenticated
    // them mid-onboarding — don't stomp a real session with guest mode.)
    if (!session) {
      useAuthStore.getState().setGuest();
    }
  };

  // Show AuthScreen when in password-reset mode even if already "authed" —
  // the user needs to set a new password before entering the game.
  const isAuthed = (!!session || isGuest) && !passwordResetMode;
  const appReady = onboardingDone !== null && !loading && fontsLoaded;

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        {!appReady ? (
          <View style={styles.splash}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : !onboardingDone ? (
          <OnboardingScreen onDone={handleOnboardingDone} />
        ) : !isAuthed ? (
          <AuthScreen />
        ) : (
          <CoachmarkProvider>
          <ClockProvider>
          <FloatingNumbersProvider>
          <ToastProvider>
            <NavigationContainer
              onStateChange={state => {
                const route = state?.routes[state.index];
                if (route) addBreadcrumb(`Tab: ${route.name}`);
              }}
              theme={{
                dark: false,
                colors: {
                  primary:      '#3B82F6',
                  background:   surface.bg0,
                  card:         surface.bg1,
                  text:         '#1E293B',
                  border:       tokenBorder.subtle,
                  notification: semantic.danger,
                },
                fonts: {
                  regular: { fontFamily: fontFamily.regular, fontWeight: '400' as const },
                  medium:  { fontFamily: fontFamily.medium,  fontWeight: '500' as const },
                  bold:    { fontFamily: fontFamily.bold,    fontWeight: '700' as const },
                  heavy:   { fontFamily: fontFamily.black,   fontWeight: '900' as const },
                },
              }}
            >
              <GameRoot />
            </NavigationContainer>
          </ToastProvider>
          </FloatingNumbersProvider>
          </ClockProvider>
          </CoachmarkProvider>
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: surface.bg0 },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: surface.bg0 },
});

export default SentryWrap(App);
