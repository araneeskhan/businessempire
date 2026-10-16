/**
 * LoadingScreen — the gap between the native splash and the first real frame.
 *
 * ⚠️ What this replaces was a bare `<ActivityIndicator>` centred on a flat
 * `surface.bg0` rectangle. That is the FIRST THING a downloaded app shows after
 * its splash, and it held the screen for as long as nine Google fonts, an
 * AsyncStorage read and a Supabase `getSession()` round-trip took — i.e. exactly
 * as long as a cold start on a bad connection lasts. A spinner on a blank
 * rectangle at that moment reads as "this app is broken", not "this app is
 * loading".
 *
 * ⚠️ It renders BEFORE `useFonts` resolves, so every string here is deliberately
 * on the SYSTEM font — no `fontFamily`, no `T3D`. Asking for Fredoka before it
 * has loaded gets a silent fallback on Android and a flash of re-layout the
 * moment it arrives, which is worse than starting in the system face and never
 * changing. Same reason there is no ui3d primitive on this screen: the whole kit
 * is typographic and would re-flow under it.
 *
 * The background is the key art the splash slot used to point at. On Android 12+
 * the system splash can only draw a centred icon on a colour, so this is the one
 * surface where that painting can be shown on every platform — see the note in
 * `app.config.ts`.
 *
 * ── ⚠️ THE ART IS FADED IN ON `onLoad`, NEVER RENDERED BLIND ─────────────────
 *
 * `key-art.jpg` is 1600×2384. In a release APK it is embedded and decodes in a
 * frame or two, but in dev, in Expo Go and on web it is FETCHED FROM METRO over
 * whatever connection the device has — and an `<Image>` that has not decoded yet
 * draws nothing at all. Reported as "usually a black screen on slow internet".
 *
 * So the navy ground and the wordmark paint on frame one and never depend on the
 * bitmap, and the art crossfades in behind them whenever it arrives. `onError`
 * settles the same state as `onLoad`: a decode that FAILS must not leave the
 * screen waiting on it forever — the launch navy is a complete design on its
 * own, and the whole point of this screen is that it can never be the thing that
 * hangs.
 *
 * ⚠️ AND `onLoad` DOES NOT FIRE FOR AN ALREADY-CACHED IMAGE — which is the
 * WARM START, i.e. the exact case this whole change is about. Measured in the
 * browser on a second launch: `img.complete === true`, `naturalWidth === 1600`,
 * and the wrapper still sitting at `opacity: 0`, permanently. The bitmap was
 * decoded and ready and the screen was hiding it. `ART_REVEAL_MS` is the
 * backstop: whatever the image element does or does not report, the art is
 * revealed. Gating a visual on an event that is allowed not to fire is the same
 * class of mistake as gating the splash on a promise that is allowed not to
 * resolve, which is what the 6s splash floor in App.tsx already exists for.
 *
 * ⚠️ AND NOTHING HERE MAY BE VISIBLE ONLY IF AN ANIMATION RUNS.
 *
 * "Reduce motion" is an OS accessibility setting, and RN's `Animated` honours
 * it — so on a phone with it switched on, an opacity that only ever reaches 1
 * by way of a `timing` leaves the key art at 0 forever, and the progress bar
 * frozen at its initial 4%. Same outcome as the cached-`onLoad` bug above,
 * reached from a completely different direction. `animateOrSet` is the answer
 * to both: reduced motion SKIPS the tween and assigns the value, which is what
 * the setting is asking for anyway — no motion, still the final state.
 *
 * (Measured in a non-compositing browser pane, where `requestAnimationFrame`
 * ran once in 500ms: the JS-driven tween could not advance and both values sat
 * at their initial ones. A stalled frame clock is not a phone, but it is the
 * same failure the setting produces on one.)
 *
 * ── The captions are REAL GATES, not a scripted animation ────────────────────
 *
 * "Restoring your session…" is printed because the session call has not come
 * back yet, not because a timer said so at t+900ms. `gates` is what the launch
 * is genuinely waiting on, so the line advances when something actually
 * finished and the bar under it measures work rather than elapsed time. A fake
 * progress bar that reaches 90% and stops is the exact "this app is broken"
 * reading this screen exists to prevent — one rung further along than the bare
 * spinner it replaced.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ActivityIndicator, Animated, Easing, AccessibilityInfo,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { LocalizedText as GameLocalizedText } from "../i18n/LocalizedText";


/** === `surface.bg0`, === the splash `backgroundColor` in app.config.ts. */
export const LAUNCH_BG = '#2D3A5C';

/**
 * What a cold start is actually waiting on, in the order a player would say it.
 *
 * ⚠️ Keep this in step with the gates App.tsx passes — the caption names the
 * FIRST unfinished one, so a step with nothing behind it would sit on screen
 * announcing work that is not happening.
 */
export interface LaunchGates {
  /** Nine Google fonts. */
  fonts: boolean;
  /** Supabase `getSession()` (or the persisted guest flag). */
  session: boolean;
  /** The AsyncStorage read that decides onboarding vs. the game. */
  save: boolean;
}

const STEPS: { key: keyof LaunchGates; label: string }[] = [
  { key: 'fonts',   label: 'Warming up the presses' },
  { key: 'session', label: 'Restoring your session' },
  { key: 'save',    label: 'Counting your assets' },
];

/** Everything is in — say so for the beat before the game paints. */
const DONE_LABEL = 'Opening the empire';

/**
 * How long the art is given to announce itself before it is shown regardless.
 * Long enough that a genuinely slow decode still gets its crossfade, short
 * enough that a cached one is never held back for a visible beat.
 */
const ART_REVEAL_MS = 900;

/**
 * Tween to `to`, or jump straight there when the player has asked for less
 * motion. See the header — the END STATE is never optional.
 */
function animateOrSet(
  v: Animated.Value, to: number, duration: number, easing: (t: number) => number, reduced: boolean,
) {
  if (reduced) { v.setValue(to); return; }
  Animated.timing(v, {
    toValue: to,
    duration,
    easing,
    useNativeDriver: true,   // opacity and scaleX only — never a layout property.
  }).start();
}

export function LoadingScreen({
  gates,
  message,
}: {
  gates?: LaunchGates;
  message?: string;
}) {
  // The art starts invisible and is never *waited* on — see the header.
  const [artReady, setArtReady] = useState(false);
  const artFade = useRef(new Animated.Value(0)).current;

  // Unresolved reads as "animate" for the first frames; the effects below
  // depend on it, so a `true` answer re-runs them and assigns the end state.
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(v => { if (alive) setReduced(v); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // The backstop for a cached image, whose `onLoad` never fires. See the header.
  useEffect(() => {
    const t = setTimeout(() => setArtReady(true), ART_REVEAL_MS);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!artReady) return;
    animateOrSet(artFade, 1, 420, Easing.out(Easing.quad), reduced);
  }, [artReady, artFade, reduced]);

  const doneCount = gates ? STEPS.filter(st => gates[st.key]).length : 0;
  const pending   = gates ? STEPS.find(st => !gates[st.key]) : undefined;
  const caption   = message ?? (gates ? (pending?.label ?? DONE_LABEL) : 'Loading your empire');

  /**
   * Fraction of the gates that have answered, plus the art as one more step —
   * so the bar still visibly moves on a warm start, where the three gates
   * resolve almost together and the 700KB painting is the real wait.
   */
  const target = useMemo(
    () => (doneCount + (artReady ? 1 : 0)) / (STEPS.length + 1),
    [doneCount, artReady],
  );

  const fill = useRef(new Animated.Value(0.04)).current;
  useEffect(() => {
    // Never let it sit at a dead 0 — a bar with no fill at all reads as a
    // broken bar rather than as an early one.
    animateOrSet(fill, Math.max(0.04, target), 520, Easing.out(Easing.cubic), reduced);
  }, [target, fill, reduced]);

  return (
    <View style={s.root}>
      {/* Painted first and behind everything, so a slow decode shows the launch
          navy — the splash colour — rather than white or black. */}
      <Animated.Image
        source={require('../../assets/key-art.jpg')}
        style={[s.art, { opacity: artFade }]}
        resizeMode="cover"
        onLoad={() => setArtReady(true)}
        onError={() => setArtReady(true)}
        fadeDuration={0}
      />

      {/* The art runs from a bright sunset at the top to deep water at the
          bottom, so the copy sits in the dark half and gets a scrim rather than
          a text shadow. */}
      <LinearGradient
        colors={['rgba(45,58,92,0)', 'rgba(45,58,92,0.55)', 'rgba(24,32,53,0.96)']}
        locations={[0, 0.55, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      <View style={s.foot}>
        <GameLocalizedText localize style={s.wordmark}>BUSINESS EMPIRE</GameLocalizedText>
        <View style={s.rule} />

        <View style={s.row}>
          <ActivityIndicator size="small" color="#FBBF24" />
          <Text style={s.caption} numberOfLines={1}>{caption}…</Text>
        </View>

        {/* ⚠️ scaleX off a left origin, never an animated `width` — width is a
            layout property and cannot stay off the JS thread, which is the one
            thread a cold start has already saturated. */}
        <View style={s.track}>
          <Animated.View style={[s.fill, { transform: [{ scaleX: fill }] }]} />
        </View>
      </View>

      {/* The navy is dark, so the bar needs LIGHT content here regardless of
          which skin theme the player saved — the app-wide bar is set from the
          theme in App.tsx, but this screen is painted before that applies. */}
      <StatusBar style="light" />
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: LAUNCH_BG, justifyContent: 'flex-end' },
  art:  { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  foot: { alignItems: 'center', paddingBottom: 64, paddingHorizontal: 24, gap: 12 },
  wordmark: {
    color: '#F8FAFC', fontSize: 22, fontWeight: '800', letterSpacing: 3.2,
    textAlign: 'center',
  },
  rule: { width: 54, height: 2, borderRadius: 1, backgroundColor: '#FBBF24' },
  row:  { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 4 },
  caption: { color: '#CBD5E1', fontSize: 13, letterSpacing: 0.3 },
  track: {
    width: 188, height: 4, borderRadius: 2, overflow: 'hidden',
    backgroundColor: 'rgba(248,250,252,0.18)', marginTop: 2,
  },
  fill: {
    width: '100%', height: '100%', borderRadius: 2,
    backgroundColor: '#FBBF24',
    transformOrigin: 'left',
  },
});

export default LoadingScreen;
