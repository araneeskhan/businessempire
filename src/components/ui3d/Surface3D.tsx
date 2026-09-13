/**
 * Surface3D — the 5-layer sandwich every raised element in this UI is made of.
 *
 *   socket   bg = material.edge, 2px material.stroke border, radius R+strokeW
 *     └ face   gradient, radius R, sits at the TOP of the socket
 *         ├ gloss  white sweep over the top ~50%
 *         ├ rim    1.5px lit hairline hugging the top curve
 *         └ children
 *
 * The socket is `depth` px taller than the face. That exposed strip along the
 * bottom IS the extrusion — a hard-edged band of the material's own darker hue,
 * not a blurred shadow. Pressing translates the face down by `depth`, so the
 * dark strip migrates to the top and the control reads as pushed-in. Total
 * height never changes, so nothing reflows.
 *
 * Used by Btn3D, IconBtn3D, Panel, Chip3D, Badge3D.
 */

import React from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { SurfaceProvider, useSurface } from './SurfaceContext';
import { useSkinTheme } from '../../theme/skinTheme';
import {
  resolveMaterial,
  round as R,
  depth as DEPTH,
  strokeWidth as SW,
  type Material,
  type MaterialName,
} from '../../theme/skin';

export interface Surface3DProps {
  material: MaterialName | Material;
  /** Face corner radius. The socket uses radius + stroke so the curves nest. */
  radius?: number;
  /** Extrusion height in px. 0 renders a flat (unextruded) surface. */
  depth?: number;
  /** Outline width. */
  stroke?: number;
  /** Animated style applied to the face — Btn3D passes the press translation. */
  faceStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
  /** Applied to the socket (margins, width, alignSelf, cast shadow…). */
  style?: StyleProp<ViewStyle>;
  /** Applied to the face's content box (padding, flexDirection, gap…). */
  contentStyle?: StyleProp<ViewStyle>;
  /** Override the gloss strength for this instance. */
  gloss?: number;
  /** Hide the lit top hairline. */
  rim?: boolean;
  /**
   * Let the face grow to fill leftover space in a bounded ancestor (a Panel
   * forwarding `style={{flex:1}}` for a full-screen hero card). Defaults to
   * `true` to match every existing caller's behavior.
   *
   * Pass `false` for anything that must always hug its own content — buttons,
   * chips, badges, icon buttons, tab segments. Inside a ScrollView, a
   * `flexGrow` Animated.View with no further-bounded descendant resolves its
   * own ambiguous auto/grow sizing against the scroll viewport instead of its
   * content, which is what turned buttons and chips into full-height bars.
   */
  grow?: boolean;
  /** On Android, caches this surface to an offscreen GPU hardware texture. */
  hardwareTexture?: boolean;
  children?: React.ReactNode;
}

function Surface3DBase({
  material,
  radius = R.btn,
  depth = DEPTH.md,
  stroke = SW.md,
  faceStyle,
  style,
  contentStyle,
  gloss,
  rim = true,
  grow = true,
  hardwareTexture = false,
  children,
}: Surface3DProps) {
  const m = resolveMaterial(material);
  const glossStrength = gloss ?? m.gloss;

  return (
    <View
      renderToHardwareTextureAndroid={hardwareTexture}
      style={[
        {
          backgroundColor: m.edge,
          borderRadius: radius + stroke,
          borderWidth: stroke,
          borderColor: m.stroke,
          paddingBottom: depth,
        },
        style,
      ]}
    >
      {/*
        Growable, but NOT via the `flex: 1` shorthand — in React Native that
        maps to flexBasis:'0%', which throws content sizing away entirely
        whenever there's no bounded ancestor to grow into (true for the vast
        majority of callers here: buttons, tags, chips, badges). flexBasis
        'auto' + grow/shrink hugs content by default and only stretches when
        the socket above is actually given a real height (Panel forwarding
        `style={{flex:1}}` for a full-screen hero card) — without it, that
        stretched socket's face just hugs its content and sits at the top,
        leaving the socket's flat `edge` colour exposed as empty space below,
        which is what made a fully-populated Panel read as "blank". */}
      <Animated.View
        style={[
          { flexGrow: grow ? 1 : 0, flexShrink: 1, flexBasis: 'auto', borderRadius: radius, overflow: 'hidden' },
          faceStyle,
        ]}
      >
        <LinearGradient
          colors={m.face}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {glossStrength > 0 && (
          <LinearGradient
            colors={[`rgba(255,255,255,${glossStrength})`, 'rgba(255,255,255,0)']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[StyleSheet.absoluteFill, { bottom: '48%' }]}
            pointerEvents="none"
          />
        )}

        {rim && (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { borderRadius: radius, borderTopWidth: 1.5, borderTopColor: m.rim },
            ]}
          />
        )}

        <View collapsable={true} style={[{ flexGrow: grow ? 1 : 0, flexShrink: 1, flexBasis: 'auto' }, contentStyle]}>
          <SurfaceProvider material={m}>{children}</SurfaceProvider>
        </View>
      </Animated.View>
    </View>
  );
}

/**
 * Well — a recessed area carved into a panel. The inverse of Surface3D: the
 * gradient runs dark-at-top so the top edge reads as an overhang, and a soft
 * inner shadow sells the depth.
 */
export interface WellProps {
  /** Defaults to the active theme's well material. */
  material?: MaterialName | Material;
  radius?: number;
  stroke?: number;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

function WellBase({
  material,
  radius = R.well,
  stroke = 1.5,
  style,
  contentStyle,
  children,
}: WellProps) {
  const theme = useSkinTheme();
  const ambient = useSurface();
  // A well carved into a LIGHT panel must itself be light, regardless of the
  // global theme — otherwise a dark groove appears inside a pale card and the
  // panel's own dark text lands on it. Nesting resolves this automatically.
  const m = resolveMaterial(material ?? (ambient.tone === 'light' ? 'paperWell' : theme.well));

  return (
    <View
      style={[
        {
          borderRadius: radius,
          borderWidth: stroke,
          borderColor: m.stroke,
          borderBottomColor: m.edge,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      <LinearGradient
        colors={m.face}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Inner shadow cast by the top lip. Much lighter on pale materials —
          a 30% black wash on a near-white well just looks dirty. */}
      <LinearGradient
        colors={[m.tone === 'light' ? 'rgba(30,52,86,0.13)' : 'rgba(0,0,0,0.30)', 'rgba(0,0,0,0)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[StyleSheet.absoluteFill, { bottom: '70%' }]}
        pointerEvents="none"
      />
      <View collapsable={true} style={contentStyle}>
        <SurfaceProvider material={m}>{children}</SurfaceProvider>
      </View>
    </View>
  );
}

export const Well = React.memo(WellBase);


/** Memoised — pure given its props, and instantiated many times per screen. */
export const Surface3D = React.memo(Surface3DBase);
Surface3D.displayName = 'Surface3D';

export default Surface3D;
