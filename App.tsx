import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, ActivityIndicator, AppState } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableFreeze, enableScreens } from 'react-native-screens';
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
import { DailySpinModal }        from './src/components/DailySpinModal';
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

/**
 * Hide inactive screens — REQUIRED, not an optimisation.
 *
 * react-native-screens defaults `ENABLE_SCREENS` to `Platform.OS` being
 * ios/android/windows, so on WEB it is false. With it false, react-navigation's
 * `MaybeScreen` falls back to a plain <View> that keeps every visited scene
 * mounted, laid out and VISIBLE — it only pushes it to `zIndex: -1`. Because
 * TabNavigator deliberately renders scenes transparent over one shared Screen3D
 * canvas, "behind" is not "hidden": every screen you had ever opened painted
 * through the gaps of the current one (Dashboard's goal bars showing through
 * Empire's sector list, Empire's stat strip showing through HQ, etc).
 *
 * Turning it on makes the web <Screen> apply `display: none` when its
 * activityState is 0, which is what actually hides it. Native already behaved
 * correctly, so this is a no-op there.
 *
 * NOTE the asymmetry with enableFreeze below: `enableScreens` assigns its flag
 * BEFORE its `isNativePlatformSupported` early-return, so it takes effect on
 * web; `enableFreeze` returns FIRST and is therefore a no-op on web.
 */
enableScreens(true);

// Freeze inactive screens. Bottom tabs keep every visited screen mounted, so
// without this the five screens you cannot see still re-render on every tab
// switch and every store change. react-freeze suspends them until focused.
// (Native only — see the note above.)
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
  const [spinPending,    setSpinPending] = useState(false);
  const hasHydrated      = useGameStore(s => s._hasHydrated);
  const dailyPromptShown = useRef(false);

  // One-shot per app launch, guarded by a ref rather than re-run off
  // `offlineEarnings` changing. It used to depend on `[hasHydrated,
  // offlineEarnings]` so it could wait for the offline-earnings pass to
  // resolve before showing — but dismissing the Offline Earnings modal
  // resets `offlineEarnings` back to null, which re-satisfied that same
  // dependency and popped the Daily Bonus modal again right after: two
  // "welcome back" rewards back to back for a single login. Checking the
  // live store state once, after a fixed delay, gets the same "don't stack
  // on top of the offline-earnings modal" behavior without ever firing twice.
  useEffect(() => {
    if (!hasHydrated || dailyPromptShown.current) return;
    dailyPromptShown.current = true;
    const t = setTimeout(() => {
      // Skip if the Offline Earnings modal is currently up — the Daily Bonus
      // stays claimable from the Dashboard's streak card either way, it just
      // doesn't also force its own popup on top of the one already showing.
      if (useGameStore.getState().offlineEarnings !== null) return;
      if (useGameStore.getState().isDailyBonusReady()) setShowDaily(true);
      // The wheel queues in the SAME one-shot rather than getting a timer of
      // its own — independent timers are exactly how the first-run popups used
      // to land on top of each other. `pending` only marks it as owed; the
      // derived flag below decides when there is room for it.
      if (useGameStore.getState().shouldPromptDailySpin()) setSpinPending(true);
    }, 900);
    return () => clearTimeout(t);
  }, [hasHydrated]);

  // ── Guest → "save your progress to the cloud" nudge ───────────────────────
  // Onboarding drops new players straight into the game as a guest instead of
  // gating them behind sign-up. This is the one-time follow-up: invite them
  // to create an account once they've actually seen the game, rather than
  // fighting them for an email address before they know if they even like it.
  // Shown once ever (tracked in AsyncStorage, not game state — it's a
  // UI nag, not progress) — after that it's just the Profile → Save Progress
  // button, same as everyone else.
  // `pending` rather than `show`: the two are separated so this prompt can WAIT
  // for whatever else is on screen instead of landing on top of it. All three
  // first-run popups (offline earnings, daily bonus, this) used to fire on
  // independent timers, so a brand-new player's very first frame was the
  // tutorial coachmark, the Daily Bonus modal and this one stacked together.
  const [cloudPromptPending, setCloudPromptPending] = useState(false);
  const isGuest = useAuthStore(s => s.isGuest);
  const offlineEarnings = useGameStore(s => s.offlineEarnings);

  useEffect(() => {
    if (!isGuest || !hasHydrated) return;
    let cancelled = false;
    let t: ReturnType<typeof setTimeout> | undefined;
    AsyncStorage.getItem(CLOUD_PROMPT_KEY).then(shown => {
      if (cancelled || shown === 'true') return;
      t = setTimeout(() => setCloudPromptPending(true), 1500);
    });
    return () => { cancelled = true; if (t) clearTimeout(t); };
  }, [isGuest, hasHydrated]);

  // Priority order, highest first: offline earnings (the "welcome back" summary)
  // → daily bonus (a reward worth claiming) → daily spin (a reward worth taking)
  // → cloud-save nudge (a one-time nag). Each simply appears on the render after
  // the one above it closes, so they queue instead of stacking.
  //
  // The spin sits BELOW the bonus deliberately: the bonus is a streak, and
  // breaking one is permanent, so it gets the player's first attention.
  const showSpinPrompt  = spinPending && !showDaily && offlineEarnings === null;
  const showCloudPrompt = cloudPromptPending && !showDaily && !showSpinPrompt && offlineEarnings === null;

  // Marked when the wheel actually reaches the screen, not when it is queued —
  // an app killed during the offline-earnings summary would otherwise burn the
  // day's prompt on a modal the player never saw.
  useEffect(() => {
    if (showSpinPrompt) useGameStore.getState().markDailySpinPrompted();
  }, [showSpinPrompt]);

  // The spotlight tutorial points at things BEHIND these modals, so running it
  // while one is up highlights a target the player cannot reach. Hold it until
  // the screen is clear; `tutorialStep` lives in the store, so unmounting the
  // overlay pauses the tour rather than losing its place.
  const modalOccupyingScreen = showDaily || showSpinPrompt || showCloudPrompt || offlineEarnings !== null;

  const dismissCloudPrompt = () => {
    setCloudPromptPending(false);
    AsyncStorage.setItem(CLOUD_PROMPT_KEY, 'true').catch(() => {});
  };

  return (
    <>
      <StatusBar style="light" backgroundColor="transparent" translucent />
      <TabNavigator />
      <AchievementToast />
      <OfflineEarningsModal />
      <DailyBonusModal visible={showDaily} onClose={() => setShowDaily(false)} />
      {showSpinPrompt && <DailySpinModal visible onClose={() => setSpinPending(false)} />}
      {showCloudPrompt && <GuestUpgradeModal visible onClose={dismissCloudPrompt} />}
      {!modalOccupyingScreen && <CoachmarkOverlay />}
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
    // A guest has no Supabase session, so an empty result here is not the same
    // as "not signed in" — fall back to the persisted guest flag before routing
    // to AuthScreen, otherwise every cold start gates a guest behind sign-in.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setSession(session);
      else useAuthStore.getState().restoreGuest();
    });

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
    // Kick off tutorial step 1 — spotlight the Empire tab to start the new-player tour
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
