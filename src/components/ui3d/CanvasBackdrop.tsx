/**
 * CanvasBackdrop — the painted app background, shared by <Screen3D> and the
 * legacy <GameBackground> wrapper so there is exactly one implementation.
 *
 * Four stacked layers, cheapest first:
 *   1. base       vertical gradient, light at the top → deep at the bottom
 *   2. glow       a genuine RADIAL spotlight high on the screen
 *   3. vignette   top + bottom darkening at the edges
 *   4. floor      an extra deep band behind the tab bar
 *
 * Layer 2 is the one that matters. A linear gradient alone reads as a flat
 * painted wall; an off-centre radial makes the screen feel lit from somewhere,
 * which is what gives panels something to sit *in* rather than *on*. SVG is
 * used because expo-linear-gradient has no radial mode — it's one static node,
 * so there is no per-frame cost.
 */

import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Stop, Rect } from 'react-native-svg';
import type { CanvasSpec } from '../../theme/skin';

export function CanvasBackdrop({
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

      {/* Radial key light. `preserveAspectRatio="none"` lets the 100×100
          viewBox stretch to any screen, turning the circle into the wide
          ellipse the look wants. */}
      <Svg
        style={StyleSheet.absoluteFill}
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        pointerEvents="none"
      >
        <Defs>
          <RadialGradient id="keyLight" cx="50%" cy="16%" rx="72%" ry="46%">
            <Stop offset="0%" stopColor={canvas.glow} stopOpacity={canvas.glowOpacity} />
            <Stop offset="100%" stopColor={canvas.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100" height="100" fill="url(#keyLight)" />
      </Svg>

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
    </>
  );
}

export default CanvasBackdrop;
