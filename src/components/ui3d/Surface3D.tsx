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
import { Image, View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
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

// One tiny, shared bitmap keeps the grain static and independent of surface size.
const NANO_GRAIN_SOURCE = {
  uri: 'data:image/png;base64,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',
  width: 32,
  height: 32,
};

export const NanoTexture = React.memo(function NanoTexture({ opacity = 0.12 }: { opacity?: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image
        source={NANO_GRAIN_SOURCE}
        resizeMode="repeat"
        fadeDuration={0}
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity }]}
      />
    </View>
  );
});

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
  /** Static micro-grain for larger surfaces; small controls stay lightweight. */
  texture?: boolean;
  /** Reserve corner hardware for genuinely framed tools and dialogs. */
  ornament?: boolean;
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
  texture = false,
  ornament = false,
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

        {texture && <NanoTexture opacity={m.tone === 'light' ? 0.035 : 0.055} />}
        {ornament && m.finish && <View pointerEvents="none" style={[s.inlay, {
          borderColor: m.finish === 'vellum' ? 'rgba(125,118,79,0.26)' : 'rgba(215,193,123,0.25)',
        }]} />}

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
              {
                borderRadius: radius,
                borderTopWidth: 1,
                borderTopColor: m.rim,
                borderLeftWidth: StyleSheet.hairlineWidth,
                borderLeftColor: m.tone === 'light' ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.05)',
                borderRightWidth:1,borderRightColor:m.tone==='light'?'rgba(67,88,59,0.08)':'rgba(0,0,0,0.16)',
                borderBottomWidth:1,borderBottomColor:m.tone==='light'?'rgba(67,88,59,0.16)':'rgba(0,0,0,0.25)',
              },
            ]}
          />
        )}

        <View collapsable={true} style={[{ flexGrow: grow ? 1 : 0, flexShrink: 1, flexBasis: 'auto' }, contentStyle]}>
          <SurfaceProvider material={m}>{children}</SurfaceProvider>
        </View>
        {ornament && m.finish && <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {(['tl', 'tr', 'bl', 'br'] as const).map(corner => <View key={corner} style={[s.stud, s[corner], {
            backgroundColor: m.tone === 'light' ? '#C4AC6B' : '#B5A06B', borderColor: m.tone === 'light' ? '#8C845D' : '#594F32',
          }]} />)}
        </View>}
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
  stroke = 1,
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
        colors={[m.tone === 'light' ? 'rgba(30,52,66,0.07)' : 'rgba(0,0,0,0.18)', 'rgba(0,0,0,0)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={[StyleSheet.absoluteFill, { bottom: '78%' }]}
        pointerEvents="none"
      />
      <View collapsable={true} style={contentStyle}>
        <SurfaceProvider material={m}>{children}</SurfaceProvider>
      </View>
    </View>
  );
}

export const Well = React.memo(WellBase);

const s = StyleSheet.create({
  inlay: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 1, borderRadius: 4 },
  stud: { position: 'absolute', width: 4, height: 4, borderWidth: 1, borderRadius: 2 },
  tl: { top: 5, left: 5 }, tr: { top: 5, right: 5 }, bl: { bottom: 5, left: 5 }, br: { bottom: 5, right: 5 },
});

/** Memoised — pure given its props, and instantiated many times per screen. */
export const Surface3D = React.memo(Surface3DBase);
Surface3D.displayName = 'Surface3D';

export default Surface3D;
