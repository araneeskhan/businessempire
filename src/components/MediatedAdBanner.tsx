import React, { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
import type { LevelPlayBannerAdViewMethods } from 'unity-levelplay-mediation';
import { initializeAdsSdk, loadAdsSdk } from '../lib/adsSdk';
import { levelPlayConfig } from '../lib/levelPlayConfig';
import { Caption } from './ui3d';

function BannerSlot({ onFailed }: { onFailed: () => void }) {
  const ref = useRef<LevelPlayBannerAdViewMethods>(null);
  const loaded = useRef(false);
  const api = loadAdsSdk()!;
  const Banner = api.LevelPlayBannerAdView;
  useEffect(() => {
    const view = ref.current;
    return () => view?.destroy();
  }, []);
  return <Banner ref={ref} adUnitId={levelPlayConfig().banner} adSize={api.LevelPlayAdSize.BANNER}
    placementName={null} style={s.banner}
    onLayout={() => {
      if (!loaded.current && ref.current) { loaded.current = true; ref.current.loadAd(); }
    }} listener={{ onAdLoaded: () => {}, onAdLoadFailed: onFailed, onAdDisplayFailed: onFailed }} />;
}

/** Shop-only inventory; unmounting destroys the banner and its refresh cycle. */
export function MediatedAdBanner({ visible }: { visible: boolean }) {
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const config = levelPlayConfig();
  const eligible = visible && foreground && Platform.OS === 'android' && width >= 320 && !!config.banner;
  useEffect(() => {
    const listener = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => listener.remove();
  }, []);
  useEffect(() => {
    setReady(false);
    if (!eligible || !loadAdsSdk()) return;
    let active = true;
    setFailed(false);
    initializeAdsSdk().then(() => { if (active) setReady(true); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [eligible, config.appKey]);
  if (!visible || !foreground || Platform.OS !== 'android' || !config.banner || !loadAdsSdk()) return null;
  return <View onLayout={event => setWidth(event.nativeEvent.layout.width)} style={s.container}>
    {eligible && !failed && <View style={s.slot}>
      <Caption size={9}>ADVERTISEMENT</Caption>
      {ready && <BannerSlot onFailed={() => setFailed(true)} />}
    </View>}
  </View>;
}
const s = StyleSheet.create({
  container: { alignSelf: 'stretch' },
  slot: { minHeight: 80, paddingTop: 16, alignItems: 'center', gap: 6 },
  banner: { width: 320, height: 50 },
});
