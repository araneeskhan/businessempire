/**
 * Screen3D — the app canvas.
 *
 * Painting lives in <CanvasBackdrop>; this component only owns layout and the
 * safe-area inset. TabNavigator mounts ONE of these for all tabs, so scenes
 * must not nest another.
 */

import React from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { CanvasBackdrop } from './CanvasBackdrop';
import { useSkinTheme } from '../../theme/skinTheme';

export interface Screen3DProps {
  children: React.ReactNode;
  /** Safe-area edges to inset. Pass [] to go fully edge-to-edge. */
  edges?: readonly Edge[];
  /** Disable the edge vignette (e.g. behind a full-bleed hero image). */
  vignette?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function Screen3D({
  children,
  edges = ['top'],
  vignette = true,
  style,
  contentStyle,
}: Screen3DProps) {
  const { canvas } = useSkinTheme();
  return (
    <View style={[s.root, { backgroundColor: canvas.gradient[1] }, style]}>
      <CanvasBackdrop canvas={canvas} vignette={vignette} />
      <SafeAreaView edges={edges} style={[s.safe, contentStyle]}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
});

export default Screen3D;
