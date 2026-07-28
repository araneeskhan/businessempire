/**
 * TabBar3D — the bottom navigation bar in the 3D game skin.
 *
 * Layout note: the active tab's icon rides on a raised blue cap that pops ABOVE
 * the bar. That means the cap must not be clipped, so the bar's painted surface
 * and the row of tab items are two sibling layers rather than parent/child —
 * the surface clips its own gloss, the item row doesn't clip anything.
 */

import React, { useCallback, useState, useEffect } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, type SharedValue,
} from 'react-native-reanimated';
import { Surface3D, Badge3D, T3D, SurfaceProvider } from '../components/ui3d';
import { resolveMaterial, cast, round as R, press as PRESS } from '../theme/skin';
import { useSkinTheme } from '../theme/skinTheme';
import { Icons, type IconName } from '../theme/icons';
import { useTabBadges } from '../hooks/useTabBadges';
import { useGameStore } from '../store/gameStore';
import { haptics } from '../theme/haptics';
import { useReducedMotion } from '../hooks/useReducedMotion';

const BAR_H = 62;
const BAR_DEPTH = 5;
const CAP = 44;
/** How far the active cap lifts above the bar's top edge. */
const LIFT = 16;
/** Diameter of the soft colour-wash that follows the active tab across the bar. */
const GLOW = 130;

export const TAB_BAR_TOTAL_H = BAR_H + BAR_DEPTH;

type TabSpec = { icon: IconName; label: string; material: 'blue' | 'gold' | 'teal' | 'purple' | 'red' | 'green' };

const TABS: Record<string, TabSpec> = {
  Dashboard: { icon: 'home',         label: 'Home',      material: 'blue'   },
  Empire:    { icon: 'empire',       label: 'Empire',    material: 'gold'   },
  Portfolio: { icon: 'portfolioTab', label: 'Portfolio', material: 'teal'   },
  HQ:        { icon: 'cpu',          label: 'HQ',        material: 'blue'   },
  Crime:     { icon: 'danger',       label: 'Crime',     material: 'red'    },
  Legal:     { icon: 'landmark',     label: 'Legal',     material: 'purple' },
  UIKit:     { icon: 'sparkles',     label: 'UI Kit',    material: 'green'  },
};

const FALLBACK: TabSpec = TABS.Dashboard;

export function TabBar3D({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const badges = useTabBadges();
  const xp = useGameStore(s => s.xp);
  const crimeUnlocked = Math.floor(xp / 500) + 1 >= 10;
  const reduced = useReducedMotion();

  // The glow follows the active tab across the bar, so the bar reads as LIT
  // rather than a flat painted strip. Width comes from onLayout (a real
  // re-render), the chase itself runs on a shared value so it springs
  // alongside the cap lift instead of snapping.
  const [barWidth, setBarWidth] = useState(0);
  const glowX = useSharedValue(0);
  const count = state.routes.length;
  const activeSpec = TABS[state.routes[state.index].name] ?? FALLBACK;
  const glowColor = resolveMaterial(activeSpec.material).face[0];

  useEffect(() => {
    if (!barWidth) return;
    const target = ((state.index + 0.5) / count) * barWidth - GLOW / 2;
    glowX.value = reduced ? target : withSpring(target, PRESS.up);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.index, barWidth, count, reduced]);

  return (
    <View style={[s.outer, { paddingBottom: Math.max(insets.bottom, 8) }]} pointerEvents="box-none">
      <View
        style={s.barBox}
        pointerEvents="box-none"
        onLayout={e => setBarWidth(e.nativeEvent.layout.width)}
      >
        {/* Layer 1 — the painted bar. Clips its own gloss, glow and rim. */}
        <BarSurface glowX={glowX} glowColor={glowColor} />

        {/* Layer 2 — tab items. No clipping, so active caps can overhang. */}
        <View style={s.row} pointerEvents="box-none">
          {state.routes.map((route, idx) => {
            const spec = TABS[route.name] ?? FALLBACK;
            const locked = route.name === 'Crime' && !crimeUnlocked;

            return (
              <TabItem
                key={route.key}
                spec={spec}
                focused={state.index === idx}
                locked={locked}
                badge={badges[route.name as keyof typeof badges] ?? 0}
                onPress={() => {
                  const event = navigation.emit({
                    type: 'tabPress', target: route.key, canPreventDefault: true,
                  });
                  if (state.index !== idx && !event.defaultPrevented) {
                    haptics.tap();
                    navigation.navigate(route.name);
                  }
                }}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

/** The soft colour-wash that chases the active tab, tinted to its material. */
function TabGlow({ x, color }: { x: SharedValue<number>; color: string }) {
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View pointerEvents="none" style={[s.glowWrap, style]}>
      <View style={[s.glowRing, { width: GLOW, height: GLOW, borderRadius: GLOW / 2, backgroundColor: color, opacity: 0.16 }]} />
      <View style={[s.glowRing, { width: GLOW * 0.66, height: GLOW * 0.66, borderRadius: GLOW * 0.33, top: GLOW * 0.17, left: GLOW * 0.17, backgroundColor: color, opacity: 0.24 }]} />
      <View style={[s.glowRing, { width: GLOW * 0.36, height: GLOW * 0.36, borderRadius: GLOW * 0.18, top: GLOW * 0.32, left: GLOW * 0.32, backgroundColor: color, opacity: 0.34 }]} />
    </Animated.View>
  );
}

/** The bar's own 3D surface — steel face, hard extrusion, lit top rim. */
function BarSurface({ glowX, glowColor }: { glowX: SharedValue<number>; glowColor: string }) {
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
      <View style={s.barFace}>
        <LinearGradient
          colors={m.face}
          start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <TabGlow x={glowX} color={glowColor} />
        <LinearGradient
          colors={[`rgba(255,255,255,${Math.min(m.gloss + 0.10, 0.5)})`, 'rgba(255,255,255,0)']}
          start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }}
          style={[StyleSheet.absoluteFill, { bottom: '55%' }]}
        />
        <View style={[StyleSheet.absoluteFill, s.barRim, { borderTopColor: m.rim }]} />
      </View>
    </View>
  );
}

const TabItem = React.memo(function TabItem({
  spec, focused, locked, badge, onPress,
}: {
  spec: TabSpec; focused: boolean; locked: boolean; badge: number; onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const bar = resolveMaterial(useSkinTheme().bar);
  const onLightBar = bar.tone === 'light';
  const Icon = Icons[locked ? 'locked' : spec.icon] ?? Icons.home;

  // The cap rises when the tab becomes active.
  const lift = useSharedValue(focused ? 1 : 0);
  React.useEffect(() => {
    lift.value = reduced ? (focused ? 1 : 0) : withSpring(focused ? 1 : 0, PRESS.up);
  }, [focused, reduced, lift]);

  const capStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -LIFT * lift.value }],
  }));

  const press = useSharedValue(0);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ translateY: press.value }] }));

  const onIn = useCallback(() => {
    press.value = reduced ? 3 : withSpring(3, PRESS.down);
  }, [reduced, press]);
  const onOut = useCallback(() => {
    press.value = reduced ? 0 : withSpring(0, PRESS.up);
  }, [reduced, press]);

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onIn}
      onPressOut={onOut}
      style={s.item}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={locked ? `${spec.label}, locked` : spec.label}
    >
      <Animated.View style={[s.itemInner, pressStyle]}>
        <Animated.View style={[s.capWrap, capStyle]}>
          {focused && !locked ? (
            <Surface3D
              material={locked ? 'dim' : spec.material}
              radius={R.btnSm}
              depth={4}
              stroke={2}
              style={cast.sm}
              contentStyle={s.capContent}
            >
              <Icon size={24} color="#FFFFFF" scaleMultiplier={1.3} />
            </Surface3D>
          ) : (
            <View style={s.flatIcon}>
              <Icon size={24} color={locked ? (onLightBar ? '#9FB2C8' : '#7288A8') : (onLightBar ? '#4A6488' : '#C3D6EF')} scaleMultiplier={1.3} />
            </View>
          )}

          {badge > 0 && !locked && (
            <View style={s.badge} pointerEvents="none">
              <Badge3D value={badge} max={9} size={18} />
            </View>
          )}
        </Animated.View>

        {/* Labels live on the bar itself, so they ink against `steel`. */}
        <SurfaceProvider material={bar}>
          <T3D
            variant="label"
            size={9.5}
            ink={focused && !locked ? 'primary' : 'soft'}
            stroke={focused ? 1 : 0}
            numberOfLines={1}
            style={s.label}
          >
            {locked ? 'LV 10' : spec.label}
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
    borderWidth: 2.5,
    paddingBottom: BAR_DEPTH,
  },
  barFace: {
    flex: 1,
    borderRadius: R.panelLg - 2.5,
    overflow: 'hidden',
  },
  barRim: { borderRadius: R.panelLg - 2.5, borderTopWidth: 1.5 },

  glowWrap: { position: 'absolute', top: -GLOW * 0.58, width: GLOW, height: GLOW },
  glowRing: { position: 'absolute' },

  row: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: BAR_DEPTH,
  },
  item: { flex: 1, height: BAR_H, justifyContent: 'flex-end' },
  itemInner: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 7, gap: 3 },

  capWrap: { alignItems: 'center', justifyContent: 'center', height: CAP },
  capContent: { width: CAP, height: CAP - 4, alignItems: 'center', justifyContent: 'center' },
  flatIcon: { width: CAP, height: CAP - 4, alignItems: 'center', justifyContent: 'center' },

  badge: { position: 'absolute', top: -2, right: 2 },
  label: { textAlign: 'center' },
});

export default TabBar3D;
