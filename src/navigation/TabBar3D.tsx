/**
 * TabBar3D — the bottom navigation bar in the 3D game skin.
 *
 * ⚠️ NOT RENDERED (Nov 2026). The live navigation is `MonetizedTabBar` (banner)
 * plus `TownReturnDock` (the hub shortcut row) and the town view. A change made
 * here — e.g. an HQ lock on a tab — never reaches a player; make it in
 * `TownReturnDock.tsx`, and gate screens with `withHQGate` (components/HQGate).
 * Kept because the NavigationLocalization / BannerPlacement / adBoosts tests
 * import it; keep-or-delete is decided in the UI phase.
 *
 * Layout note: the active tab's icon lifts ABOVE the bar's top edge, so it must
 * not be clipped. The bar's painted surface and the row of tab items are two
 * sibling layers rather than parent/child — the surface clips its own gloss,
 * the item row doesn't clip anything.
 *
 * ── Icons ──────────────────────────────────────────────────────────────────
 * Icons come from `Icon3D` (vector, material-driven), NOT from `theme/icons`.
 * The PNG path could never be visually consistent here: `createImageGameIcon`
 * fits a bitmap with `resizeMode: contain`, so the on-screen glyph size is a
 * function of each asset's own aspect ratio and transparent margin — and these
 * eight assets ranged from ratio 0.98 to 1.57. See Icon3D.tsx for the fix.
 *
 * ── State, and how it reads ────────────────────────────────────────────────
 * Colour carries selection; every inactive icon shares ONE neutral material,
 * so the resting bar is calm and the active tab is the only saturated thing in
 * it. The active tab additionally lifts and scales, and follows a colored
 * selection rail. There is no opaque cap: a coloured icon on a coloured
 * cap muddies both, and the icon is already an extruded object in its own
 * right — it can simply rise out of the bar.
 */

import { featureUnlockLevel, isFeatureUnlocked, type HQFeature } from '../data/empireHQ';
import { showToastImperative } from '../lib/toastDispatch';
import React, { useCallback, useState, useEffect, useRef } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, type SharedValue,
} from 'react-native-reanimated';
import { Badge3D, T3D, SurfaceProvider, Icon3D, type GlyphName } from '../components/ui3d';
import { NanoTexture } from '../components/ui3d/Surface3D';
import { resolveMaterial, cast, round as R, press as PRESS } from '../theme/skin';
import { useSkinTheme } from '../theme/skinTheme';
import { useTabBadges } from '../hooks/useTabBadges';
import { useGameStore } from '../store/gameStore';
import { haptics } from '../theme/haptics';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useRegisterCoachmark, type CoachmarkKey } from '../context/CoachmarkContext';
import { t, translateLabel, useLanguage } from '../i18n';
import { directionProps } from '../i18n/layoutDirection';

/** Tabs the new-player tour spotlights — maps a route name to its coachmark key. */
const TAB_COACHMARK: Partial<Record<string, CoachmarkKey>> = {
  Empire: 'empire-tab', Portfolio: 'portfolio-tab', HQ: 'hq-tab', Crime: 'crime-tab',
};

const BAR_H = 62;
const BAR_DEPTH = 3;
const CAP = 44;
/** Icon box. One number for every tab — the glyphs are already on a shared grid. */
const ICON = 27;
/** How far the active icon lifts above its resting position. */
const LIFT = 5;
/** How much the active icon grows. Small on purpose — see MOTION below. */
const ACTIVE_SCALE = 1.08;
const INDICATOR_WIDTH = 28;

export const TAB_BAR_TOTAL_H = BAR_H + BAR_DEPTH;
export const TAB_BAR_MIN_BOTTOM_PADDING = 8;

/**
 * A calm settle, used for every transition in the bar.
 *
 * `press.up` (damping 12) is the kit's "pop" — right for a button you just
 * bought something with, wrong for navigation, where it made the whole bar
 * wobble on every tab change. Higher damping keeps the motion crisp and lets
 * it stop, which is what a nav bar should do.
 */
const SETTLE = { damping: 20, stiffness: 300, mass: 0.9 } as const;

/** Neutral material every INACTIVE icon shares, so only the active tab has hue. */
const IDLE_MATERIAL = 'slate';
/** Gated tabs read as unavailable — `dim` is the kit's locked/unaffordable material. */
const LOCKED_MATERIAL = 'dim';

type TabSpec = {
  icon: GlyphName;
  label: string;
  material: 'blue' | 'gold' | 'teal' | 'purple' | 'red' | 'green' | 'orange';
};

const TABS: Record<string, TabSpec> = {
  Dashboard: { icon: 'home',      label: 'Home',      material: 'blue'   },
  Empire:    { icon: 'empire',    label: 'Empire',    material: 'gold'   },
  Portfolio: { icon: 'portfolio', label: 'Portfolio', material: 'teal'   },
  HQ:        { icon: 'hq',        label: 'HQ',        material: 'blue'   },
  Crime:     { icon: 'crime',     label: 'Crime',     material: 'red'    },
  Army:      { icon: 'army',      label: 'Army',      material: 'orange' },
  Legal:     { icon: 'legal',     label: 'Legal',     material: 'purple' },
};

/**
 * Tabs gated by the Empire HQ spine (data/empireHQ.ts). A locked tab names the
 * HQ level that opens it, and tapping it explains instead of navigating.
 * `hqLegacyAccess` keeps every tab a pre-HQ save already used open.
 */
const TAB_FEATURE: Partial<Record<string, HQFeature>> = { Army: 'army', Crime: 'crime', Legal: 'legal' };

const FALLBACK: TabSpec = TABS.Dashboard;

export function TabBar3D({ state, navigation }: BottomTabBarProps) {
  const language = useLanguage();
  const insets = useSafeAreaInsets();
  const badges = useTabBadges();
  const hqLevel = useGameStore(s => s.hqLevel);
  const hqLegacy = useGameStore(s => s.hqLegacyAccess);
  const reduced = useReducedMotion();

  // The selection rail moves on the UI thread without changing item layout.
  const [barWidth, setBarWidth] = useState(0);
  const indicatorX = useSharedValue(0);
  const count = state.routes.length;
  const activeSpec = TABS[state.routes[state.index].name] ?? FALLBACK;
  const activeColor = resolveMaterial(activeSpec.material).face[0];

  useEffect(() => {
    if (!barWidth) return;
    const visualIndex = language.rtl ? count - 1 - state.index : state.index;
    const target = ((visualIndex + 0.5) / count) * barWidth - INDICATOR_WIDTH / 2;
    // Same SETTLE as the icon lift, so the wash arrives WITH the icon instead
    // of overshooting past it and swinging back.
    indicatorX.value = reduced ? target : withSpring(target, SETTLE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index, barWidth, count, reduced, language.rtl]);

  const handleTabPress = useCallback((routeKey: string, routeName: string, isFocused: boolean) => {
    const feature = TAB_FEATURE[routeName];
    if (feature && !isFeatureUnlocked(hqLevel, feature, hqLegacy)) {
      haptics.tap();
      showToastImperative({ variant: 'info', title: translateLabel('Locked'),
        subtitle: t('Upgrade your HQ to level {{v1}} to open this', { v1: featureUnlockLevel(feature) }) });
      return;
    }
    const event = navigation.emit({
      type: 'tabPress', target: routeKey, canPreventDefault: true,
    });
    if (!isFocused && !event.defaultPrevented) {
      haptics.tap();
      navigation.navigate(routeName);
    }
  }, [navigation, hqLevel, hqLegacy]);

  return (
    <View style={[s.outer, { paddingBottom: Math.max(insets.bottom, TAB_BAR_MIN_BOTTOM_PADDING) }]} pointerEvents="box-none">
      <View
        style={s.barBox}
        pointerEvents="box-none"
        onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* Layer 1 — the painted bar, grain, and selection rail. */}
        <BarSurface indicatorX={indicatorX} activeColor={activeColor} />

        {/* Layer 2 — tab items. No clipping, so active caps can overhang. */}
        <View style={s.row} pointerEvents="box-none">
          {state.routes.map((route, idx) => {
            const spec = TABS[route.name] ?? FALLBACK;
            const feature = TAB_FEATURE[route.name];
            const unlockLevel = feature ? featureUnlockLevel(feature) : undefined;
            const locked = !!feature && !isFeatureUnlocked(hqLevel, feature, hqLegacy);

            return (
              <TabItem
                key={route.key}
                routeKey={route.key}
                routeName={route.name}
                spec={spec}
                focused={state.index === idx}
                locked={locked}
                lockLabel={unlockLevel !== undefined ? `HQ ${unlockLevel}` : undefined}
                badge={badges[route.name as keyof typeof badges] ?? 0}
                coachmarkKey={TAB_COACHMARK[route.name]}
                onSelect={handleTabPress}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

function TabIndicator({ x, color }: { x: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View testID="active-tab-indicator" pointerEvents="none" style={[s.indicator, { backgroundColor: color }, style]} />
  );
}

/** The bar's own 3D surface — steel face, hard extrusion, lit top rim. */
const BarSurface = React.memo(function BarSurface({ indicatorX, activeColor }: { indicatorX: SharedValue<number>; activeColor: string }) {
  const m = resolveMaterial(useSkinTheme().bar);
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        s.barSocket,
        { backgroundColor: m.edge, borderColor: m.stroke },
        cast.md,
      ]}
    >
      <View {...directionProps('ltr', s.barFace)}>
        <LinearGradient
          colors={m.face}
          start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <NanoTexture opacity={m.tone === 'light' ? 0.10 : 0.15} />
        <LinearGradient
          colors={[`rgba(255,255,255,${m.gloss})`, 'rgba(255,255,255,0)']}
          start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}
          style={[StyleSheet.absoluteFill, { bottom: '55%' }]}
        />
        <View style={[StyleSheet.absoluteFill, s.barRim, { borderTopColor: m.rim }]} />
        <TabIndicator x={indicatorX} color={activeColor} />
      </View>
    </View>
  );
});

const TabItem = React.memo(function TabItem({
  spec, focused, locked, lockLabel, badge, coachmarkKey, routeKey, routeName, onSelect,
}: {
  spec: TabSpec; focused: boolean; locked: boolean; lockLabel?: string; badge: number;
  coachmarkKey?: CoachmarkKey;
  routeKey: string;
  routeName: string;
  onSelect: (key: string, name: string, focused: boolean) => void;
}) {
  useLanguage();
  const label = locked ? (lockLabel ?? 'LOCKED') : translateLabel(spec.label);
  const reduced = useReducedMotion();
  const bar = resolveMaterial(useSkinTheme().bar);

  const onPress = useCallback(() => {
    onSelect(routeKey, routeName, focused);
  }, [onSelect, routeKey, routeName, focused]);

  // Colour IS the selected state. One neutral material for every idle tab keeps
  // the resting bar quiet; the active tab is then the only saturated thing in
  // it and needs no extra chrome to be found.
  const iconMaterial = locked ? LOCKED_MATERIAL : focused ? spec.material : IDLE_MATERIAL;

  // The new-player tour spotlights this whole tappable item when it's one of
  // the tour's tab stops (see TAB_COACHMARK above).
  const itemRef = useRef<View>(null);
  useRegisterCoachmark(coachmarkKey, itemRef);

  // One driver for the whole active transition — lift and scale can't desync.
  const active = useSharedValue(focused ? 1 : 0);
  React.useEffect(() => {
    active.value = reduced ? (focused ? 1 : 0) : withSpring(focused ? 1 : 0, SETTLE);
  }, [focused, reduced, active]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -LIFT * active.value },
      { scale: 1 + (ACTIVE_SCALE - 1) * active.value },
    ],
  }));

  const press = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ translateY: press.value }] }));

  const onIn = useCallback(() => {
    press.value = reduced ? 2.5 : withSpring(2.5, PRESS.down);
  }, [reduced, press]);
  const onOut = useCallback(() => {
    // SETTLE, not PRESS.up — a nav item that boings on release reads as a toy.
    press.value = reduced ? 0 : withSpring(0, SETTLE);
  }, [reduced, press]);

  return (
    <Pressable
      ref={itemRef}
      onPress={onPress}
      onPressIn={onIn}
      onPressOut={onOut}
      style={s.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={locked ? `${translateLabel(spec.label)}, ${translateLabel('Locked')}` : translateLabel(spec.label)}
    >
      <Animated.View style={[s.itemInner, pressStyle]}>
        {/* Fixed-height wrapper: the icon lifts and scales INSIDE it, so the
            row never reflows and the labels stay on one baseline. */}
        <View style={s.capWrap}>
          {/* No `cast.*` shadow here: a React Native shadow is cast by the
              VIEW's rectangle, not by the artwork inside it, so on a
              transparent icon container it paints a square halo behind the
              glyph. The icon carries its own depth via its extrusion. */}
          <Animated.View style={iconStyle}>
            <Icon3D name={locked ? 'locked' : spec.icon} size={ICON} material={iconMaterial} />
          </Animated.View>

          {badge > 0 && !locked && (
            <View style={s.badge} pointerEvents="none">
              <Badge3D value={badge} max={9} size={18} />
            </View>
          )}
        </View>

        {/* Labels live on the bar itself, so they ink against `steel`. */}
        <SurfaceProvider material={bar}>
          {/* Compact long labels on web too, where native text fitting is inert. */}
          <T3D
            localize
            variant="label"
            size={label.length > 7 ? 8 : 9.5}
            ink={focused && !locked ? 'primary' : 'soft'}
            stroke={0}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={label.length > 7 ? 0.95 : 0.8}
            style={s.label}
          >
            {label}
          </T3D>
        </SurfaceProvider>
      </Animated.View>
    </Pressable>
  );
});

const s = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 8, right: 8, bottom: 0,
  },
  barBox: {
    height: BAR_H + BAR_DEPTH,
    // Caps overhang the top edge — nothing here may clip.
    overflow: 'visible',
  },
  barSocket: {
    borderRadius: R.panelLg,
    borderWidth: 1.5,
    paddingBottom: BAR_DEPTH,
  },
  barFace: {
    flex: 1,
    // The rail uses physical X coordinates; only the tab row mirrors in RTL.
    borderRadius: R.panelLg - 1.5,
    overflow: 'hidden',
  },
  barRim: { borderRadius: R.panelLg - 1.5, borderTopWidth: 1 },
  indicator: { position: 'absolute', left: 0, bottom: 0, width: INDICATOR_WIDTH, height: 3, borderRadius: 2 },

  row: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: BAR_DEPTH,
  },
  item: { flex: 1, height: BAR_H, justifyContent: 'flex-end' },
  itemInner: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 7, gap: 3 },

  capWrap: { alignItems: 'center', justifyContent: 'center', height: CAP },

  badge: { position: 'absolute', top: 0, right: 4 },
  label: { textAlign: 'center' },
});

export default TabBar3D;
