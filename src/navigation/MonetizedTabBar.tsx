import React, { useEffect, useState } from 'react';
import { AppState, Keyboard, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TabBar3D, TAB_BAR_TOTAL_H, TAB_BAR_MIN_BOTTOM_PADDING } from './TabBar3D';
import { MediatedAdBanner } from '../components/MediatedAdBanner';
import { useBannerState } from '../hooks/useBannerPlacement';
import { bannerFitsScreen, bannerForRoute, bannersBlockedForRoute, BANNER_DOCK_HEIGHT } from '../lib/bannerPlacement';
import { loadAdsSdk } from '../lib/adsSdk';
import { levelPlayConfig } from '../lib/levelPlayConfig';
import { useAdPresentation } from '../hooks/useAdPresentation';
import { useGameStore } from '../store/gameStore';
import { TUTORIAL_DONE } from '../components/ui/CoachmarkOverlay';
import { useSkinTheme } from '../theme/skinTheme';

export function MonetizedTabBar(props: BottomTabBarProps) {
  const insets = useSafeAreaInsets(), { width, height } = useWindowDimensions();
  const snapshot = useBannerState(), phase = useAdPresentation();
  const tutorial = useGameStore(s => s.tutorialStep);
  const theme = useSkinTheme();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [keyboard, setKeyboard] = useState(false);
  useEffect(() => {
    const app = AppState.addEventListener('change', state => setForeground(state === 'active'));
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { app.remove(); show.remove(); hide.remove(); };
  }, []);
  const routeKey = props.state.routes[props.state.index].key;
  const placement = bannerForRoute(snapshot, routeKey);
  const config = levelPlayConfig();
  const reserve = !!placement && Platform.OS === 'android' && bannerFitsScreen(width, height)
    && !!config.appKey && !!config.banner && !!loadAdsSdk()
    && (tutorial === 0 || tutorial >= TUTORIAL_DONE);
  const visible = reserve && !bannersBlockedForRoute(snapshot, routeKey) && phase === 'idle' && foreground && !keyboard;
  const navigationHeight = TAB_BAR_TOTAL_H + Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_PADDING) + 6;
  return <View style={{ height: navigationHeight + (reserve ? BANNER_DOCK_HEIGHT : 0) }}>
    {reserve && <View style={[styles.dock, { backgroundColor: theme.canvas.gradient[2] }]} testID="game-banner-dock">
      <MediatedAdBanner visible={visible} compact />
    </View>}
    <TabBar3D {...props} />
  </View>;
}
const styles = StyleSheet.create({
  dock: { height: BANNER_DOCK_HEIGHT, paddingHorizontal: 12, overflow: 'hidden' },
});
