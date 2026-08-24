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
import { SurfaceProvider } from './SurfaceContext';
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
  const theme = useSkinTheme();
  const { canvas } = theme;
  return (
    <View style={[s.root, { backgroundColor: canvas.gradient[1] }, style]}>
      <CanvasBackdrop canvas={canvas} vignette={vignette} />
      {/* ⚠️ The canvas has to PUBLISH a surface, or bare text sitting on it is
          unreadable in the shipping theme.

          `SurfaceContext`'s default is the constant `steel`, written back when
          dark was the shipping theme ("i.e. the dark canvas"). Light ships now,
          so anything rendered outside a Panel/Well/Btn — a group heading, a
          sub-caption, an empty-state line — resolved DARK-surface inks against
          a light background. Measured on EmpireScreen: the group sub-captions
          came out `inkOnDark.muted` #8AA3C4 on a ~#C3D2EE canvas, 1.7:1, while
          the heading directly above them was white and survived only because
          its stroke ring is dark. `Header3D` had already worked around this
          locally with the same one-line provider; doing it here fixes the whole
          class in one place, for every screen, at one provider per screen —
          rather than a `useSkinTheme` subscription inside every `T3D`.

          `panel` is the nearest material whose TONE matches the canvas in both
          themes, which is all `T3D` reads. */}
      <SurfaceProvider material={theme.panel}>
        <SafeAreaView edges={edges} style={[s.safe, contentStyle]}>
          {children}
        </SafeAreaView>
      </SurfaceProvider>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
});

export default Screen3D;
