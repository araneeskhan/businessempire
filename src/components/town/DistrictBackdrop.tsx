/**
 * The header scenery behind every DistrictScreen: a static, painted skyline.
 *
 * It replaced a live <TownScene>, which created a NEW WebGL context and built the
 * WHOLE town model with soft shadows on every screen focus — Settings, Profile,
 * the language picker and Comms included — only to show one building behind two
 * gradients in a 240px strip. That cost was paid on every page switch, on the JS
 * thread. This is a handful of SVG paths, memoised on (district, size, theme).
 *
 * Deterministic: shapes come from a hash of the district name, never Math.random,
 * so a screen never redraws a different skyline on re-render.
 */
import React, { memo, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
function rng(seed: number) {
  let t = seed;
  return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

/** Building silhouettes along one baseline: flat roofs, pitched roofs, one tower. */
export function skylinePath(seed: string, width: number, base: number, maxH: number, minW: number): string {
  const r = rng(hash(seed));
  let x = -r() * minW, d = `M0 ${base}`;
  while (x < width) {
    const w = minW + r() * minW * 1.6, h = maxH * (0.35 + r() * 0.65), top = base - h;
    const kind = r();
    d += ` L${x.toFixed(1)} ${base} L${x.toFixed(1)} ${top.toFixed(1)}`;
    if (kind < 0.25) d += ` L${(x + w / 2).toFixed(1)} ${(top - w * 0.35).toFixed(1)}`;           // pitched roof
    else if (kind < 0.35) d += ` L${(x + w / 2).toFixed(1)} ${(top - h * 0.45).toFixed(1)}`;      // spire
    d += ` L${(x + w).toFixed(1)} ${top.toFixed(1)} L${(x + w).toFixed(1)} ${base}`;
    x += w + r() * minW * 0.4;
  }
  return `${d} L${width} ${base} Z`;
}

export const DistrictBackdrop = memo(function DistrictBackdrop({ district, width, height, color, accent, dark }: {
  district: string; width: number; height: number; color: string; accent: string; dark: boolean;
}) {
  const far = useMemo(() => skylinePath(`${district}:far`, width, height * 0.72, height * 0.42, 22), [district, width, height]);
  const near = useMemo(() => skylinePath(`${district}:near`, width, height * 0.9, height * 0.32, 30), [district, width, height]);
  if (width <= 0) return null;
  const hill = `M0 ${height * 0.8} C${width * 0.25} ${height * 0.7} ${width * 0.55} ${height * 0.86} ${width} ${height * 0.74} L${width} ${height} L0 ${height} Z`;
  return <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
    <Defs>
      <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={accent} stopOpacity={dark ? 0.35 : 0.22} />
        <Stop offset="1" stopColor={color} stopOpacity={0} />
      </LinearGradient>
    </Defs>
    <Rect x={0} y={0} width={width} height={height} fill="url(#sky)" />
    <Path d={far} fill={accent} opacity={dark ? 0.18 : 0.12} />
    <Path d={hill} fill={accent} opacity={dark ? 0.16 : 0.1} />
    <Path d={near} fill={accent} opacity={dark ? 0.28 : 0.18} />
  </Svg>;
});
