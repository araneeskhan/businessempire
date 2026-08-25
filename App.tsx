import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, AppState } from 'react-native';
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
import * as SplashScreen from 'expo-splash-screen';
import { FloatingNumbersProvider } from './src/context/FloatingNumbersContext';
import { ClockProvider }           from './src/context/ClockContext';
import { CoachmarkProvider }       from './src/context/CoachmarkContext';
import { CoachmarkOverlay }        from './src/components/ui/CoachmarkOverlay';
import { ToastProvider }           from './src/components/ui/Toast';
import { LoadingScreen, type LaunchGates } from './src/components/LoadingScreen';
import { AchievementToast }      from './src/components/AchievementToast';
import { OfflineEarningsModal }  from './src/components/OfflineEarningsModal';
import { DailyBonusModal }       from './src/components/DailyBonusModal';
import { DailySpinModal }        from './src/components/DailySpinModal';
import { GuestUpgradeModal }     from './src/components/GuestUpgradeModal';
import { LevelUpModal }          from './src/components/LevelUpModal';
import TabNavigator              from './src/navigation/TabNavigator';
import AuthScreen                from './src/screens/AuthScreen';
import { handleAuthDeepLink }    from './src/lib/authLink';
import OnboardingScreen          from './src/screens/OnboardingScreen';
import { useGameLoop }           from './src/hooks/useGameLoop';
import { useOfflineEarnings }    from './src/hooks/useOfflineEarnings';
import { useCloudSync }          from './src/hooks/useCloudSync';
import { useGameStore }          from './src/store/gameStore';
import { useAuthStore }          from './src/store/authStore';
import { supabase }              from './src/lib/supabase';
import { surface, semantic, border as tokenBorder, fontFamily } from './src/theme/tokens';
import { hydrateSkinTheme, useSkinThemeName } from './src/theme/skinTheme';
import { initSentry, SentryWrap, addBreadcrumb } from './src/lib/sentry';
import { ErrorBoundary } from './src/components/ErrorBoundary';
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
  const pendingLevelUp  = useGameStore(s => s.pendingLevelUp);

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
  // A level-up is the only popup CAUSED by something the player just did, so it
  // outranks the whole welcome-back queue: firing a "here is your streak" modal
  // over the top of a celebration for the purchase that triggered it reads as a
  // bug. It owns its visibility off `pendingLevelUp` in the STORE rather than
  // local state, so an app killed mid-celebration still owes the bonus.
  const levelUpPending  = pendingLevelUp > 0;
  const showSpinPrompt  = spinPending && !showDaily && !levelUpPending && offlineEarnings === null;
  const showCloudPrompt = cloudPromptPending && !showDaily && !showSpinPrompt && !levelUpPending && offlineEarnings === null;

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
  const modalOccupyingScreen = showDaily || showSpinPrompt || showCloudPrompt || levelUpPending || offlineEarnings !== null;

  const dismissCloudPrompt = () => {
    setCloudPromptPending(false);
    AsyncStorage.setItem(CLOUD_PROMPT_KEY, 'true').catch(() => {});
  };

  return (
    <>
      <TabNavigator />
      <AchievementToast />
      <LevelUpModal />
      <OfflineEarningsModal />
      <DailyBonusModal visible={showDaily && !levelUpPending} onClose={() => setShowDaily(false)} />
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
  const skinName = useSkinThemeName();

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

  /** What the launch is genuinely waiting on — printed by <LoadingScreen/>. */
  const gates: LaunchGates = {
    fonts:   fontsLoaded,
    session: !loading,
    save:    onboardingDone !== null,
  };
  const gatesOpen = gates.fonts && gates.session && gates.save;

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
      <View style={styles.root}>
        {!appReady ? (
          <LoadingScreen gates={gates} />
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
