import React from 'react';
import { View, StyleSheet, type ViewStyle, type StyleProp } from 'react-native';
import { CanvasBackdrop } from '../ui3d/CanvasBackdrop';
import { useSkinTheme } from '../../theme/skinTheme';
import { SurfaceProvider } from '../ui3d/SurfaceContext';

interface GameBackgroundProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Disable the edge vignette (e.g. behind a full-bleed hero image). */
  vignette?: boolean;
}

/**
 * GameBackground — the app canvas, for screens not yet migrated to ui3d.
 *
 * Kept as the shared entry point because every unmigrated screen already wraps
 * itself in it; pointing this one file at <CanvasBackdrop> gives the whole app
 * the right background without touching each screen. Drop the wrapper as each
 * screen converts — migrated screens sit inside TabNavigator's <Screen3D>.
 */
export function GameBackground({ children, style, vignette = true }: GameBackgroundProps) {
  const theme = useSkinTheme();
  const { canvas } = theme;
  return (
    <View style={[styles.container, { backgroundColor: canvas.gradient[1] }, style]}>
      <CanvasBackdrop canvas={canvas} vignette={vignette} />
      <SurfaceProvider material={theme.panel}>{children}</SurfaceProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
