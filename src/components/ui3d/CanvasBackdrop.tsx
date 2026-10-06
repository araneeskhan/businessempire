/**
 * CanvasBackdrop — the painted app background, shared by <Screen3D> and the
 * legacy <GameBackground> wrapper so there is exactly one implementation.
 *
 * A satin base, directional light, and one shared static grain tile.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { CanvasSpec } from '../../theme/skin';
import { NanoTexture } from './Surface3D';

export const CanvasBackdrop = React.memo(function CanvasBackdrop({
  canvas,
  vignette = true,
}: {
  canvas: CanvasSpec;
  vignette?: boolean;
}) {
  return (
    <>
      <LinearGradient
        colors={canvas.gradient}
        locations={canvas.locations}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <LinearGradient
        colors={[canvas.glow, 'rgba(255,255,255,0)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 0.7 }}
        style={[StyleSheet.absoluteFill, { opacity: canvas.glowOpacity }]}
        pointerEvents="none"
      />

      {vignette && (
        <>
          <LinearGradient
            colors={[canvas.vignette, 'rgba(0,0,0,0)']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[StyleSheet.absoluteFill, { bottom: '80%' }]}
            pointerEvents="none"
          />
          {/* Deep floor — sinks the area behind the tab bar so the bar's own
              extrusion has something darker to read against. */}
          <LinearGradient
            colors={['rgba(0,0,0,0)', canvas.vignette]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[StyleSheet.absoluteFill, { top: '58%' }]}
            pointerEvents="none"
          />
        </>
      )}
      <NanoTexture opacity={canvas.textureOpacity} />
    </>
  );
});

export default CanvasBackdrop;
