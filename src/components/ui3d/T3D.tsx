/**
 * T3D — outlined game text.
 *
 * React Native has no text-stroke. `textShadow` only gives ONE directional
 * shadow, which reads as a smear, not an outline. The reliable way to get the
 * reference look is to paint the same glyphs 8× in the stroke colour behind the
 * fill, offset around a circle.
 *
 * Layout: the flow copy defines the box; the 8 stroke copies are absolutely
 * positioned with matching `left`/`right` so they wrap identically. The stroke
 * bleeds a couple of px outside the box — that's intended, and harmless unless
 * an ancestor clips with `overflow: 'hidden'` and the text is flush to the edge.
 *
 * Cost: 9 Text nodes instead of 1. Fine for titles, values, and button labels.
 * Do NOT use a stroke on long body copy or on rows inside a long list — pass
 * `stroke={0}`, or use the `Body`/`Caption` presets which are unstroked.
 *
 * ── Colour ────────────────────────────────────────────────────────────────
 * Colour comes from SurfaceContext, NOT from the call site. Say what the text
 * MEANS (`ink="good"`, `ink="muted"`) and the right value for the surface is
 * chosen for you. `color` remains as an escape hatch for one-offs.
 */

import React, { useMemo } from 'react';
import { Text, View, StyleSheet, type TextProps, type TextStyle, type StyleProp, type ViewStyle } from 'react-native';
import { inkShadow, splitType, inkFor, type TypeName, type InkRole } from '../../theme/skin';
import { useSurface } from './SurfaceContext';
import { localizedFont, translateLabel, useLanguage } from '../../i18n';

type Ring = ReadonlyArray<readonly [number, number]>;

const D = Math.SQRT1_2; // 0.7071

/** 8 points around a circle — a continuous outline, at 8× the text nodes. */
const RING_8: Ring = [
  [0, -1], [D, -D], [1, 0], [D, D],
  [0, 1], [-D, D], [-1, 0], [-D, -D],
];

/**
 * 4 diagonal points — half the nodes. Diagonals (not cardinals) because each
 * one covers ~0.7 on BOTH axes, so the gaps never exceed a fraction of a pixel
 * at the stroke widths we use. Indistinguishable from RING_8 on small text,
 * and small text is where the node count actually hurts (list rows).
 */
const RING_4: Ring = [[D, -D], [D, D], [-D, D], [-D, -D]];

/** Above this font size the outline is thick enough that gaps would show. */
const FULL_RING_MIN_SIZE = 20;

export interface T3DProps extends TextProps {
  children: React.ReactNode;
  /** Only UI copy opts in; player names, chat and numeric values stay literal. */
  localize?: boolean;
  /** Type ramp entry from `skin.type3d`. Sets size/family/letterSpacing/stroke. */
  variant?: TypeName;
  /** What the text means. Resolved against the surface's ink palette. */
  ink?: InkRole;
  /** Explicit fill colour. Escape hatch — prefer `ink`. */
  color?: string;
  /** Outline width in px. Overrides the variant's default. 0 disables. */
  stroke?: number;
  /** Outline colour. Defaults to whatever reads on the current surface. */
  strokeColor?: string;
  /** Drop shadow beneath the glyphs. */
  shadow?: boolean;
  /** Convenience overrides so callers rarely need a `style` prop. */
  size?: number;
  align?: TextStyle['textAlign'];
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
}

function T3DBase({
  children,
  localize = false,
  variant = 'body',
  ink = 'primary',
  color,
  stroke,
  strokeColor,
  shadow,
  size,
  align,
  style,
  containerStyle,
  ...rest
}: T3DProps) {
  const surface = useSurface();
  const language = useLanguage();
  const content = !localize ? children : typeof children === 'string' ? translateLabel(children)
    : React.Children.map(children, child => typeof child === 'string' ? translateLabel(child) : child);
  const palette = inkFor(surface.tone);
  const preset = splitType(variant);

  // Stroke width scales to 0 on light surfaces — a dark outline around dark
  // text on a pale panel reads as mud, not as chunky.
  const strokeW = stroke ?? preset.stroke * (surface.inkStrokeScale ?? palette.strokeScale);
  const resolvedSize = StyleSheet.flatten(style)?.fontSize ?? size ?? (preset.style.fontSize as number | undefined) ?? 14;
  const ring = resolvedSize >= FULL_RING_MIN_SIZE ? RING_8 : RING_4;
  // `primary` defers to the material's own ink, which is more specific than the
  // tone palette — a `well` wants slightly cooled text, a `dim` button wants
  // greyed text, and both are still tone 'dark'.
  const fill = color ?? (ink === 'primary' ? surface.ink : palette[ink]);
  const outline = strokeColor ?? surface.inkStroke;
  const wantShadow = shadow ?? (strokeW > 0 && surface.tone === 'dark');

  const base = useMemo<StyleProp<TextStyle>>(
    () => [
      preset.style,
      size !== undefined && { fontSize: size },
      align !== undefined && { textAlign: align },
      { color: fill },
      {lineHeight:Math.round(resolvedSize*(variant==='body'||variant==='bodyBold'||variant==='caption'?1.4:1.25))},
      style,
      localizedFont(language.code,StyleSheet.flatten([preset.style,style])),
      language.rtl && { writingDirection: 'auto', textAlign: align ?? StyleSheet.flatten(style)?.textAlign ?? 'right' },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [variant, size, resolvedSize, align, fill, style, language.code],
  );

  // Fast path — no outline, no extra nodes.
  if (strokeW <= 0) {
    const text = (
      <Text {...rest} style={[base, wantShadow && inkShadow]}>
        {content}
      </Text>
    );
    return containerStyle
      ? <View style={[s.wrap, align !== undefined && s.stretch, containerStyle]}>{text}</View>
      : text;
  }

  // The stroke copies are pure decoration, so they must not carry the caller's
  // identity: 9 nodes sharing one `testID`/`nativeID` makes every test query
  // ambiguous and the ids non-unique. Only the fill copy below keeps them.
  const { testID: _testID, nativeID: _nativeID, accessibilityLabel: _a11yLabel, ...ghostRest } = rest;

  return (
    // A shrink-wrapped container would make textAlign a no-op, so stretch when
    // the caller asked for alignment.
    <View style={[s.wrap, align !== undefined && s.stretch, containerStyle]}>
      {ring.map(([dx, dy], i) => (
        <Text
          key={i}
          {...ghostRest}
          accessible={false}
          // `aria-hidden` is the only one of these that lands on all three
          // platforms: RN maps it to `accessibilityElementsHidden` on iOS and
          // `importantForAccessibility` on Android, and react-native-web emits
          // the real DOM attribute. `importantForAccessibility` alone is
          // Android-only, so VoiceOver and every browser screen reader used to
          // announce the label 9 times — once per stroke copy, then the fill.
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            base,
            s.ghost,
            {
              left: dx * strokeW,
              right: -dx * strokeW,
              top: dy * strokeW,
              color: outline,
            },
          ]}
        >
          {content}
        </Text>
      ))}
      <Text {...rest} style={[base, wantShadow && inkShadow]}>
        {content}
      </Text>
    </View>
  );
}

/**
 * Memoised: a stroked T3D mounts up to 9 Text nodes, and screens re-render
 * often. Children are usually a primitive string here, so referential equality
 * holds and the memo actually bites.
 */
export const T3D = React.memo(T3DBase);
T3D.displayName = 'T3D';

const s = StyleSheet.create({
  wrap: { position: 'relative' },
  stretch: { alignSelf: 'stretch' },
  ghost: {
    position: 'absolute',
    // Kill any inherited drop shadow on the stroke copies — it would muddy
    // the outline into a blur.
    textShadowColor: 'rgba(0,0,0,0)',
    textShadowRadius: 0,
  },
});

// ─────────────────────────────────────────────────────────────────────────────
// PRESETS — the 90% cases. None of them hard-code a colour; they inherit the
// surface. Pass `ink` to change meaning, `color` only for true one-offs.
// ─────────────────────────────────────────────────────────────────────────────
type PresetProps = Omit<T3DProps, 'variant'>;

const preset = (variant: TypeName, defaults?: Partial<T3DProps>) => {
  const C = (p: PresetProps) => <T3D variant={variant} {...defaults} {...p} />;
  C.displayName = `T3D.${variant}`;
  return C;
};

/** "ALLIANCE" — screen titles. */
export const Display = preset('display');
/** Panel + modal titles. */
export const Title = preset('title');
/** Section headers inside a panel. */
export const Heading = preset('heading');
/** Big money / counters. */
export const Hero = preset('hero');
/** Inline numeric values. */
export const Value = preset('value');
export const ValueSm = preset('valueSm');
/** Unstroked body copy. */
export const Body = preset('body');
export const BodyBold = preset('bodyBold');
export const Caption = preset('caption', { ink: 'muted' });
/** All-caps micro label. */
export const Label = preset('label', { ink: 'muted' });
/** Money — always the surface's money colour unless overridden. */
export const Money = preset('value', { ink: 'money' });

export default T3D;
