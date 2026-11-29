import { useEffect, useRef, useState } from 'react';
import { Alert, View, StyleSheet, AppState } from 'react-native';
import { LocalSaveFailure } from './src/components/LocalSaveFailure';
import { useHydrationStore } from './src/store/gameStore';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableFreeze, enableScreens } from 'react-native-screens';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Fredoka_400Regular } from '@expo-google-fonts/fredoka/400Regular';
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka/500Medium';
import { Fredoka_600SemiBold } from '@expo-google-fonts/fredoka/600SemiBold';
import { Fredoka_700Bold } from '@expo-google-fonts/fredoka/700Bold';
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular';
import { Nunito_600SemiBold } from '@expo-google-fonts/nunito/600SemiBold';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_800ExtraBold } from '@expo-google-fonts/nunito/800ExtraBold';
import { Nunito_900Black } from '@expo-google-fonts/nunito/900Black';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as SplashScreen from 'expo-splash-screen';
import { ClockProvider }           from './src/context/ClockContext';
import { CoachmarkProvider }       from './src/context/CoachmarkContext';
import { CoachmarkOverlay, TUTORIAL_DONE }        from './src/components/ui/CoachmarkOverlay';
import { ToastProvider }           from './src/components/ui/Toast';
import { LoadingScreen, type LaunchGates } from './src/components/LoadingScreen';
import { AchievementToast }      from './src/components/AchievementToast';
import { OfflineEarningsModal }  from './src/components/OfflineEarningsModal';
import { DailyBonusModal }       from './src/components/DailyBonusModal';
import { DailySpinModal }        from './src/components/DailySpinModal';
import { GuestUpgradeModal }     from './src/components/GuestUpgradeModal';
import { CloudSaveChoiceModal } from './src/components/CloudSaveChoiceModal';
import { GameUpdateModal } from './src/components/GameUpdateModal';
import { useGameUpdates } from './src/hooks/useGameUpdates';
import { useBannerState } from './src/hooks/useBannerPlacement';
import { LevelUpModal }          from './src/components/LevelUpModal';
import TabNavigator              from './src/navigation/TabNavigator';
import AuthScreen                from './src/screens/AuthScreen';
import { handleAuthDeepLink }    from './src/lib/authLink';
import OnboardingScreen          from './src/screens/OnboardingScreen';
import { useGameLoop }           from './src/hooks/useGameLoop';
import { useOfflineEarnings }    from './src/hooks/useOfflineEarnings';
import { useAdPresentation } from './src/hooks/useAdPresentation';
import { useCloudSync, useSyncStore } from './src/hooks/useCloudSync';
import { usePlayerProfileSync } from './src/hooks/usePlayerProfile';
import { useWorldRegistration } from './src/hooks/useWorldRegistration';
import { useGameStore }          from './src/store/gameStore';
import { useAuthStore }          from './src/store/authStore';
import { supabase }              from './src/lib/supabase';
import { surface, semantic, border as tokenBorder, fontFamily } from './src/theme/tokens';
import { hydrateSkinTheme, useSkinThemeName } from './src/theme/skinTheme';
import { hydrateLanguage, useLanguageState } from './src/i18n';
import { languageInfo } from './src/i18n/languages';
import { directionProps } from './src/i18n/layoutDirection';
import { initSentry, SentryWrap, addBreadcrumb } from './src/lib/sentry';
import { ErrorBoundary, installGlobalErrorHandlers } from './src/components/ErrorBoundary';
import { initAnalytics, trackAppOpen, track }    from './src/lib/analytics';
import { initAudio, playMusic, pauseMusic }      from './src/lib/audio';
import {
  ensureAndroidChannel,
  initializeGameNotifications,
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
installGlobalErrorHandlers();
initAnalytics();
trackAppOpen();
// Restore the saved skin theme (dark/light). Fire-and-forget — components
// re-render via useSyncExternalStore once it resolves.
hydrateSkinTheme();
void hydrateLanguage();

// Required for OAuth web sessions to complete properly
WebBrowser.maybeCompleteAuthSession();

/**
 * Hold the native splash until the app can actually draw itself.
 *
 * The splash tears down on its own the moment the root view mounts, which is
 * long before `useFonts` has nine Google fonts, before AsyncStorage has
 * answered with the onboarding flag, and before Supabase has restored the
 * session. Every one of those gaps used to be spent on a bare spinner. Held,
 * the launch is: splash → the game. Fire-and-forget: a rejection here only ever
 * means the splash was already gone, which is the state we wanted anyway.
 */
SplashScreen.preventAutoHideAsync().catch(() => {});
// Cross-fade rather than cut — the splash and <LoadingScreen/> share one
// background colour, so the seam is invisible either way, but a hard cut into
// the first painted frame of the game is not.
SplashScreen.setOptions?.({ duration: 320, fade: true });

/**
 * How long <LoadingScreen/> is guaranteed to be on screen, in ms.
 *
 * ~3s of launch in total once the native splash's own fade is counted. See the
 * `floorElapsed` note below for why this is a floor and not a delay.
 */
const MIN_LAUNCH_MS = 2400;

const ONBOARDING_KEY = 'onboarding_done';
const CLOUD_PROMPT_KEY = 'cloud_prompt_shown';

// Supabase auth deep links (email confirmation, password reset, OAuth) are
// handled by `lib/authLink.ts`.
//
// ⚠️ It does NOT live here any more. `WebBrowser.openAuthSessionAsync` captures
// the OAuth redirect on iOS and returns it as `result.url` WITHOUT emitting a
// `Linking` 'url' event, so AuthScreen has to be able to feed the same parser.
// A private copy in this file meant the listener below was the only caller and
// that platform had no code path at all.
function GameRoot() {
  usePlayerProfileSync();
  useWorldRegistration();
  useGameLoop();
  useOfflineEarnings();
  useCloudSync();

  // ── Session tracking + notifications ─────────────────────────────────────
  const sessionStartRef = useRef(Date.now());
  useEffect(() => {
    void ensureAndroidChannel().catch(error => console.warn('[Notifications] Channel unavailable:', error));
    initAudio().then(() => playMusic());

    const sub = AppState.addEventListener('change', nextState => {
      if (nextState === 'background' || nextState === 'inactive') {
        track('session_end', {
          session_length_s: Math.round((Date.now() - sessionStartRef.current) / 1000),
        });
        sessionStartRef.current = Date.now();
        void scheduleAllNotifications().catch(error => console.warn('[Notifications] Scheduling unavailable:', error));
        pauseMusic();
      } else if (nextState === 'active') {
        void cancelAllGameNotifications().catch(error => console.warn('[Notifications] Cancellation unavailable:', error));
        playMusic();
      }
    });
    return () => sub.remove();
  }, []);

  const hasHydrated = useGameStore(s => s._hasHydrated);
  const offlineEarnings = useGameStore(s => s.offlineEarnings);
  const pendingLevelUp = useGameStore(s => s.pendingLevelUp);
  const lastDailyBonus = useGameStore(s => s.lastDailyBonus);
  const lastDailySpin = useGameStore(s => s.lastDailySpinAt);
  const tutorialStep = useGameStore(s => s.tutorialStep);
  const isGuest = useAuthStore(s => s.isGuest);
  const adPhase = useAdPresentation();
  const update = useGameUpdates();
  const bannerState = useBannerState();
  const updatePending = update.phase === 'available' || update.phase === 'ready';
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [dailyPending, setDailyPending] = useState(false);
  const [spinPending, setSpinPending] = useState(false);
  const [cloudPromptPending, setCloudPromptPending] = useState(false);
  const saveChoiceOpen = useSyncStore(s => s.choiceOpen && !!s.conflict);
  const notificationsEnabled = useGameStore(s => s.notificationsEnabled);
  const notificationChecked = useRef(false);
  type Prompt = 'level' | 'offline' | 'daily' | 'spin' | 'cloud' | 'saveChoice' | 'update' | 'notifications';
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const queued = useRef(false);
  // At most ONE optional popup (daily bonus, daily spin, cloud nudge) per launch.
  // A return used to chain offline earnings → bonus → spin → cloud, four dialogs
  // before the player could tap anything; the rest wait for a later launch and
  // stay reachable from the Dashboard meanwhile.
  const optionalShown = useRef(false);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => subscription.remove();
  }, []);
  useEffect(() => {
    if (!hasHydrated || queued.current) return;
    const timer = setTimeout(() => {
      queued.current = true;
      const game = useGameStore.getState();
      setDailyPending(game.isDailyBonusReady());
      setSpinPending(game.shouldPromptDailySpin());
    }, 900);
    return () => clearTimeout(timer);
  }, [hasHydrated]);
  useEffect(() => {
    if (!isGuest || !hasHydrated) return;
    let cancelled = false;
    AsyncStorage.getItem(CLOUD_PROMPT_KEY).then(shown => {
      if (!cancelled && shown !== 'true') setCloudPromptPending(true);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [isGuest, hasHydrated]);

  // Keep an active reward uninterrupted; only choose the next modal once it closes.
  useEffect(() => {
    if (prompt === 'offline' && !(offlineEarnings !== null && offlineEarnings > 0)
      || prompt === 'level' && pendingLevelUp <= 0
      || prompt === 'daily' && !dailyPending
      || prompt === 'spin' && !spinPending
      || prompt === 'cloud' && (!cloudPromptPending || !isGuest)
      || prompt === 'saveChoice' && !saveChoiceOpen
      || prompt === 'update' && !updatePending) {
      setPrompt(null);
    }
  }, [prompt, offlineEarnings, pendingLevelUp, dailyPending, spinPending, cloudPromptPending, isGuest, saveChoiceOpen, updatePending]);
  useEffect(() => {
    // Manual menus and dialogs must finish before any queued startup prompt.
    if (!hasHydrated || prompt || !foreground || adPhase !== 'idle' || bannerState.blockers.size > 0) return;
    const optionalReady = tutorialStep === 0 || tutorialStep >= TUTORIAL_DONE;
    const offer = !optionalShown.current;
    const nextPrompt: Prompt | null = saveChoiceOpen ? 'saveChoice'
      : pendingLevelUp > 0 ? 'level'
      : offlineEarnings !== null && offlineEarnings > 0 ? 'offline'
      : !optionalReady ? null
      : offer && dailyPending ? 'daily'
      : offer && spinPending ? 'spin'
      : offer && cloudPromptPending && isGuest ? 'cloud'
      : updatePending && bannerState.blockers.size === 0 ? 'update'
      : notificationsEnabled && !notificationChecked.current && bannerState.blockers.size === 0 ? 'notifications' : null;
    if (!nextPrompt) return;
    const timer = setTimeout(() => setPrompt(nextPrompt), 800);
    return () => clearTimeout(timer);
  }, [hasHydrated, prompt, foreground, adPhase, pendingLevelUp, offlineEarnings, tutorialStep, dailyPending, spinPending, cloudPromptPending, isGuest, saveChoiceOpen, updatePending, bannerState.blockers.size, notificationsEnabled]);
  useEffect(() => {
    if (prompt !== 'notifications') return;
    notificationChecked.current = true;
    let active = true;
    void initializeGameNotifications().finally(() => { if (active) setPrompt(null); });
    return () => { active = false; };
  }, [prompt]);
  useEffect(() => {
    if (prompt === 'spin') useGameStore.getState().markDailySpinPrompted();
    if (prompt === 'daily' || prompt === 'spin' || prompt === 'cloud') optionalShown.current = true;
    // Welcome Back carries the daily bonus itself, so it is this launch's one optional sheet.
    if (prompt === 'offline' && dailyPending) { optionalShown.current = true; setDailyPending(false); }
  }, [prompt, dailyPending]);
  useEffect(() => {
    const game = useGameStore.getState();
    if (prompt !== 'daily' && !game.isDailyBonusReady()) setDailyPending(false);
    if (prompt !== 'spin' && !game.isDailySpinReady()) setSpinPending(false);
  }, [lastDailyBonus, lastDailySpin, prompt]);

  const modalOccupyingScreen = prompt !== null || pendingLevelUp > 0
    || offlineEarnings !== null || adPhase !== 'idle';

  const dismissCloudPrompt = () => {
    setCloudPromptPending(false);
    AsyncStorage.setItem(CLOUD_PROMPT_KEY, 'true').catch(() => {});
  };

  return (
    <>
      <TabNavigator />
      <AchievementToast />
      <CloudSaveChoiceModal visible={prompt === 'saveChoice'} />
      <GameUpdateModal visible={prompt === 'update' && foreground && adPhase === 'idle' && !update.busy} state={update} />
      <LevelUpModal enabled={prompt === 'level'} />
      <OfflineEarningsModal enabled={prompt === 'offline'} />
      <DailyBonusModal visible={prompt === 'daily'} onClose={() => setDailyPending(false)} />
      <DailySpinModal visible={prompt === 'spin'} onClose={() => setSpinPending(false)} />
      {prompt === 'cloud' && <GuestUpgradeModal visible onClose={dismissCloudPrompt} />}
      {!modalOccupyingScreen && <CoachmarkOverlay />}
    </>
  );
}

function App() {
  const [fontsLoaded, fontsError] = useFonts({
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
  const guestSignInOpen     = useAuthStore(s => s.guestSignInOpen);
  const loading             = useAuthStore(s => s.loading);
  const passwordResetMode   = useAuthStore(s => s.passwordResetMode);
  const [onboardingDone, setOnboardingDone] = useState<boolean | null>(null);
  const skinName = useSkinThemeName();
  const language = useLanguageState();
  const gameHydrated = useGameStore(s => s._hasHydrated);
  const hydrationError = useHydrationStore(s => s.error);
  const rtl = languageInfo(language.code).rtl;

  useEffect(() => {
    // Restore onboarding flag + existing Supabase session
    AsyncStorage.getItem(ONBOARDING_KEY).then(v => setOnboardingDone(v === 'true'))
      .catch(() => setOnboardingDone(false));
    // A guest has no Supabase session, so an empty result here is not the same
    // as "not signed in" — fall back to the persisted guest flag before routing
    // to AuthScreen, otherwise every cold start gates a guest behind sign-in.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setSession(session);
      else return useAuthStore.getState().restoreGuest();
    }).catch(() => useAuthStore.getState().restoreGuest());

    // Listen for live auth state changes (token refresh, sign-out, OAuth callbacks)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // The bootstrap above restores guest identity before exposing an empty session.
      if (_event === 'INITIAL_SESSION' && !session) return;
      if (_event === 'PASSWORD_RECOVERY') useAuthStore.getState().setPasswordResetMode(true);
      setSession(session);
    });

    // Handle deep links: email confirmation, password reset, OAuth redirect
    const handleUrl = ({ url }: { url: string }) => { handleAuthDeepLink(url); };
    const linkSub = Linking.addEventListener('url', handleUrl);

    // Handle the URL that launched the app (cold start from a link)
    Linking.getInitialURL().then(url => { if (url) void handleAuthDeepLink(url); }).catch(() => {});

    return () => {
      subscription.unsubscribe();
      linkSub.remove();
    };
  }, [setSession]);

  const handleOnboardingDone = async () => {
    try { await AsyncStorage.setItem(ONBOARDING_KEY, 'true'); }
    catch {
      Alert.alert('Setup could not be saved', 'Free some device storage and try again. Your progress has not been reset.');
      return;
    }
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
  const isAuthed = (!!session || isGuest) && !passwordResetMode && !guestSignInOpen;

  /** What the launch is genuinely waiting on — printed by <LoadingScreen/>. */
  const gates: LaunchGates = {
    // A missing font must not trap an otherwise healthy save behind the splash.
    fonts:   fontsLoaded || !!fontsError,
    session: !loading,
    save:    onboardingDone !== null && gameHydrated,
  };
  const gatesOpen = gates.fonts && gates.session && gates.save && language.ready;

  /**
   * ⚠️ A FLOOR ON HOW BRIEFLY THE LOADING SCREEN MAY APPEAR.
   *
   * On a warm start the three gates above answer in a few hundred milliseconds,
   * so the launch was: splash → a 200ms flicker of key art → the Dashboard. A
   * frame that appears and vanishes inside a blink reads as a GLITCH, not as a
   * loading screen, and it is the only place the game's own art is ever shown.
   *
   * The floor is a MINIMUM, never a delay added to a slow start: once the gates
   * take longer than `MIN_LAUNCH_MS` it costs nothing at all, because the timer
   * has already elapsed while the real work was running. It is why the screen
   * animates a real progress bar rather than a scripted one — the bar is
   * finished well before the floor is on a fast device, and a bar that reached
   * the end and then sat there for two seconds would be a lie in the other
   * direction. The caption carries the remaining beat instead.
   */
  const [floorElapsed, setFloorElapsed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFloorElapsed(true), MIN_LAUNCH_MS);
    return () => clearTimeout(t);
  }, []);

  const appReady = gatesOpen && floorElapsed;

  /**
   * ⚠️ The splash is dropped on the GATES, not on `appReady`.
   *
   * Waiting for the floor here would just hold the native splash for the same
   * two seconds and the loading screen would never be seen at all — which is
   * the defect the floor exists to fix, moved one layer down.
   */
  useEffect(() => {
    if (gatesOpen) SplashScreen.hideAsync().catch(() => {});
  }, [gatesOpen]);

  /**
   * ⚠️ A held splash with no floor is a black screen with no exit.
   *
   * `appReady` depends on a font fetch, a disk read and a network call; if any
   * of them never resolves — offline cold start, a wedged Supabase request —
   * the splash stays up forever and the app looks hung with nothing on screen
   * to say otherwise. Dropping it after 6s hands the wait to <LoadingScreen/>,
   * which at least names itself and shows motion.
   */
  useEffect(() => {
    const t = setTimeout(() => { SplashScreen.hideAsync().catch(() => {}); }, 6000);
    return () => clearTimeout(t);
  }, []);

  // Light content on the launch navy and on the dark skin; dark content on the
  // light skin, whose canvas tops out at #C6DEF6 — white glyphs on that pairing
  // are the least legible thing the app can put on screen, and it was hard-coded
  // to "light" for every theme.
  const statusStyle = !appReady ? 'light' : (skinName === 'light' ? 'dark' : 'light');

  return (
    <SafeAreaProvider>
      {/* Hoisted out of GameRoot: onboarding, the auth screen and the loading
          screen all render OUTSIDE it, so for three of the app's surfaces —
          including the two a new install sees first — there was no StatusBar
          element at all and the bar kept whatever the OS last set. */}
      <StatusBar style={statusStyle} backgroundColor="transparent" translucent />
      <View {...directionProps(rtl ? 'rtl' : 'ltr', styles.root)}>
        {hydrationError ? <LocalSaveFailure /> : !appReady ? (
          <LoadingScreen gates={gates} />
        ) : !onboardingDone ? (
          <OnboardingScreen onDone={handleOnboardingDone} />
        ) : !isAuthed ? (
          <AuthScreen />
        ) : (
          <CoachmarkProvider>
          <ClockProvider>
          <ToastProvider>
            <NavigationContainer
              direction={rtl ? 'rtl' : 'ltr'}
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
          </ClockProvider>
          </CoachmarkProvider>
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: surface.bg0 },
});

/**
 * The root net, OUTSIDE every provider.
 *
 * `SentryWrap` REPORTS a crash; it renders no fallback, so on its own a render
 * throw unmounts the tree to a blank screen with no way back. This boundary is
 * what turns that into a screen the player can read and retry from.
 *
 * It sits outside SafeAreaProvider, ClockProvider and the rest deliberately —
 * a provider that throws during render is exactly the case an inner boundary
 * could not catch. That is also why the fallback must never call
 * `useSafeAreaInsets`; see ErrorBoundary.tsx.
 */
function Root() {
  return (
    <ErrorBoundary scope="app">
      <App />
    </ErrorBoundary>
  );
}

export default SentryWrap(Root);
