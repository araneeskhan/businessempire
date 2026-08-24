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
 */
import React from 'react';
import { View, Text, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

/** === `surface.bg0`, === the splash `backgroundColor` in app.config.ts. */
export const LAUNCH_BG = '#2D3A5C';

export function LoadingScreen({ message = 'Loading your empire' }: { message?: string }) {
  return (
    <View style={s.root}>
      {/* Painted first and behind everything, so a slow decode shows the launch
          navy — the splash colour — rather than white. */}
      <Image source={require('../../assets/key-art.jpg')} style={s.art} resizeMode="cover" />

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
        <Text style={s.wordmark}>BUSINESS EMPIRE</Text>
        <View style={s.rule} />
        <View style={s.row}>
          <ActivityIndicator size="small" color="#FBBF24" />
          <Text style={s.caption}>{message}…</Text>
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
});

export default LoadingScreen;
