/**
 * Tabs3D — the inner tab bar used inside a screen (Portfolio, HQ, Crime,
 * Legal, Finance all have one).
 *
 * A recessed track with the active segment raised out of it. That inversion is
 * the whole trick: inactive tabs sit *in* the groove, the active one sits *on
 * top*, so selection reads instantly without needing an underline or a colour
 * change to carry the whole message.
 *
 * Set `scrollable` when there are more than ~4 tabs; segments then size to
 * their content instead of splitting the width evenly.
 */

import React, { useCallback } from 'react';
import { View, Pressable, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Surface3D, Well } from './Surface3D';
import { SurfaceProvider } from './SurfaceContext';
import { Badge3D } from './Badge3D';
import { T3D } from './T3D';
import { press as PRESS, PRESS_DELAY_MS, resolveMaterial, type Material, type MaterialName } from '../../theme/skin';
import { useSkinTheme } from '../../theme/skinTheme';
import { haptics } from '../../theme/haptics';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export interface Tab3DItem {
  key: string;
  label: string;
  /** Red count bubble on the tab. */
  badge?: number;
  icon?: React.ReactNode;
}

export interface Tabs3DProps {
  tabs: Tab3DItem[];
  active: string;
  onChange: (key: string) => void;
  /** Material for the raised active segment. */
  material?: MaterialName | Material;
  scrollable?: boolean;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function Tabs3D({
  tabs,
  active,
  onChange,
  material = 'blue',
  scrollable = false,
  height = 40,
  style,
}: Tabs3DProps) {
  const theme = useSkinTheme();
  const track = resolveMaterial(theme.well);

  const segments = tabs.map(tab => (
    <Segment
      key={tab.key}
      tab={tab}
      active={tab.key === active}
      material={material}
      trackMaterial={track}
      height={height - 8}
      grow={!scrollable}
      onPress={() => {
        if (tab.key === active) return;
        haptics.tap();
        onChange(tab.key);
      }}
    />
  ));

  return (
    <Well style={[{ borderRadius: height / 2 }, style]} contentStyle={[s.track, { minHeight: height }]}>
      {scrollable ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={s.scrollContent}
        >
          {segments}
        </ScrollView>
      ) : (
        segments
      )}
    </Well>
  );
}

function Segment({
  tab, active, material, trackMaterial, height, grow, onPress,
}: {
  tab: Tab3DItem;
  active: boolean;
  material: MaterialName | Material;
  trackMaterial: Material;
  height: number;
  grow: boolean;
  onPress: () => void;
}) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  const onIn = useCallback(() => {
    y.value = reduced ? 3 : withSpring(3, PRESS.down);
  }, [reduced, y]);
  const onOut = useCallback(() => {
    y.value = reduced ? 0 : withSpring(0, PRESS.up);
  }, [reduced, y]);

  const content = (
    <View style={[s.segContent, { height }]}>
      {tab.icon}
      <T3D
        variant="buttonSm"
        size={12}
        ink={active ? 'primary' : 'soft'}
        stroke={active ? undefined : 0}
        numberOfLines={1}
      >
        {tab.label}
      </T3D>
      {!!tab.badge && tab.badge > 0 && <Badge3D value={tab.badge} max={9} size={16} />}
    </View>
  );

  return (
    <Pressable
      onPress={onPress}
      onPressIn={active ? undefined : onIn}
      onPressOut={active ? undefined : onOut}
      unstable_pressDelay={PRESS_DELAY_MS}
      style={grow ? s.segGrow : s.segAuto}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={tab.label}
    >
      {active ? (
        <Surface3D
          material={material}
          radius={height / 2}
          depth={3}
          stroke={1.5}
          contentStyle={s.segInner}
        >
          {content}
        </Surface3D>
      ) : (
        // Inactive segments stay flat in the groove and ink against the track.
        <SurfaceProvider material={trackMaterial}>{content}</SurfaceProvider>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    gap: 4,
  },
  scrollContent: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  segGrow: { flex: 1 },
  segAuto: { alignSelf: 'stretch' },
  segInner: { alignItems: 'center', justifyContent: 'center' },
  segContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
});

export default Tabs3D;
