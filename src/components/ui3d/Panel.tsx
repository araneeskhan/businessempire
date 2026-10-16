/**
 * Panel — the nested container.
 *
 * The reference art is built almost entirely from one recursive shape:
 *
 *   Panel (steel)
 *     ├ header band  (blue / gold, edge-to-edge, rounded top corners)
 *     ├ body         (padded)
 *     └ Well         (recessed, holds lists / stats / progress)
 *
 * `tone="paper"` switches the whole thing to the light modal treatment.
 */

import React from 'react';
import { View, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Surface3D, Well, NanoTexture } from './Surface3D';
import { SurfaceProvider, useSurface } from './SurfaceContext';
import { T3D } from './T3D';
import {
  resolveMaterial, round as R, depth as DEPTH, strokeWidth as SW, cast,
  type Material, type MaterialName,
} from '../../theme/skin';
import { useSkinTheme } from '../../theme/skinTheme';

export interface PanelProps {
  children?: React.ReactNode;
  /** Body material. 'steel' on the dark canvas, 'paper' for modals. */
  tone?: MaterialName | Material;
  /** Header band title. Omit for a headerless panel. */
  title?: string;
  /** Element before the title — icon, emoji, avatar. */
  titleIcon?: React.ReactNode;
  /** Element pinned to the right of the header — a close button, a count. */
  titleRight?: React.ReactNode;
  /** Header band material. Defaults to 'blue' (or 'gold' when tone is gold). */
  headerTone?: MaterialName | Material;
  radius?: number;
  depth?: number;
  stroke?: number;
  /** Body padding. */
  padding?: number;
  /** Drop the body padding entirely — for edge-to-edge lists. */
  flush?: boolean;
  elevation?: keyof typeof cast;
  style?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
}

function PanelBase({
  children,
  tone,
  title,
  titleIcon,
  titleRight,
  headerTone,
  radius = R.panel,
  depth = DEPTH.md,
  stroke = SW.lg,
  padding = 14,
  flush = false,
  elevation = 'md',
  style,
  bodyStyle,
}: PanelProps) {
  const theme = useSkinTheme();
  const body = resolveMaterial(tone ?? theme.panel);
  const isPaper = body.tone === 'light';
  const header = resolveMaterial(headerTone ?? 'blue');
  const hasHeader = !!title || !!titleIcon || !!titleRight;

  return (
    <Surface3D
      material={body}
      radius={radius}
      depth={depth}
      stroke={stroke}
      style={[cast[elevation], style]}
      // The header band supplies its own gloss; a second one on the body reads
      // as a seam right under the header.
      gloss={hasHeader ? 0 : undefined}
      rim={!hasHeader}
      hardwareTexture={true}
      texture
      contentStyle={s.face}
    >
      {hasHeader && (
        <View style={[s.header, { borderBottomColor: isPaper ? 'rgba(0,0,0,0.10)' : 'rgba(0,0,0,0.28)' }]}>
          <LinearGradient
            colors={header.face}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <NanoTexture opacity={0.08} />
          <LinearGradient
            colors={[`rgba(255,255,255,${header.gloss})`, 'rgba(255,255,255,0)']}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[StyleSheet.absoluteFill, { bottom: '45%' }]}
            pointerEvents="none"
          />
          <View pointerEvents="none" style={[s.headerRim, { borderTopColor: header.rim }]} />

          {/* The band is a different material from the body, so it publishes
              its own surface — a title on a gold header inks differently from
              the body text below it. */}
          <SurfaceProvider material={header}>
            {titleIcon}
            {!!title && (
              <T3D localize variant="title" size={16} numberOfLines={2} containerStyle={s.titleFlex} style={s.titleText}>
                {title}
              </T3D>
            )}
            <View style={s.headerRight}>{titleRight}</View>
          </SurfaceProvider>
        </View>
      )}

      <View collapsable={true} style={[!flush && { padding }, bodyStyle]}>{children}</View>
    </Surface3D>
  );
}

/**
 * Panel.Row — a divider-separated row for list content inside a flush Panel.
 */
function PanelRow({
  children,
  first,
  style,
}: {
  children: React.ReactNode;
  first?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  // The divider reads against whatever the row is sitting on.
  const surface = useSurface();
  return (
    <View
      style={[
        s.row,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth * 2,
          borderTopColor: surface.tone === 'light' ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.10)',
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  face: { overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  headerRim: {
    ...StyleSheet.absoluteFillObject,
    borderTopWidth: 1,
  },
  titleFlex: { flex: 1, minWidth: 0 },
  titleText: { flexShrink: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { paddingHorizontal: 14, paddingVertical: 11 },
});


/**
 * Memoised — pure given its props, and instantiated many times per screen.
 *
 * The `.Well` / `.Row` statics are attached AFTER the memo exists; assigning
 * them to `Panel` before this line would hit the const's temporal dead zone.
 */
export const Panel = Object.assign(React.memo(PanelBase), {
  displayName: 'Panel',
  /** Recessed sub-area inside a Panel. Re-exported for convenience. */
  Well,
  Row: PanelRow,
});

export default Panel;
