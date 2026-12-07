/**
 * What Home shows while the 3D town is being built (docs/UI_BRIEF.md rule 6).
 *
 * The town mounts after the first frame, so the HUD paints at once; until the
 * scene's first frame lands, this painted stand-in sits behind it instead of a
 * flat green rectangle. It is a handful of SVG nodes, deterministic (seeded, never
 * Math.random) and memoised on size and theme, so it costs nothing to keep.
 */
import React, { memo, useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

function rng(seed: number) {
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

/** Tree clumps placed off the river and road, from a fixed seed. */
export function backdropTrees(width: number, height: number, count = 34) {
  const r = rng(0x5eed + Math.round(width) * 31 + Math.round(height));
  const out: { x: number; y: number; size: number }[] = [];
  for (let i = 0; i < count * 3 && out.length < count; i++) {
    const x = r() * width, y = height * (0.18 + r() * 0.74);
    const riverX = width * (0.78 - (y / height) * 0.22);
    if (Math.abs(x - riverX) < width * 0.12) continue;          // keep the river clear
    if (Math.abs(y - height * 0.56) < height * 0.035) continue; // and the main road
    out.push({ x, y, size: 7 + r() * 9 });
  }
  return out;
}

export const TownBackdrop = memo(function TownBackdrop({ width, height, dark }: { width: number; height: number; dark: boolean }) {
  const trees = useMemo(() => backdropTrees(width, height), [width, height]);
  if (width <= 0 || height <= 0) return null;
  const grass = dark ? ['#3A5A45', '#24392E'] : ['#B3C68C', '#8DA66C'];
  const tree = dark ? '#1E3528' : '#5E8150', treeLight = dark ? '#2E4C38' : '#7A9C62';
  const water = dark ? '#3E6F79' : '#86C0CF', road = dark ? '#5D6A55' : '#E2D6AE';
  const river = `M${width * 0.86} 0 C${width * 0.7} ${height * 0.3} ${width * 0.82} ${height * 0.55} ${width * 0.6} ${height}`
    + ` L${width * 0.74} ${height} C${width * 0.94} ${height * 0.55} ${width * 0.8} ${height * 0.3} ${width * 0.98} 0 Z`;
  const mainRoad = `M0 ${height * 0.6} C${width * 0.3} ${height * 0.52} ${width * 0.55} ${height * 0.6} ${width * 0.72} ${height * 0.55}`;
  const sideRoad = `M${width * 0.32} ${height * 0.25} C${width * 0.38} ${height * 0.42} ${width * 0.28} ${height * 0.6} ${width * 0.4} ${height * 0.92}`;
  return <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none" testID="town-backdrop">
    <Defs>
      <LinearGradient id="tb-grass" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={grass[0]} /><Stop offset="1" stopColor={grass[1]} />
      </LinearGradient>
      <RadialGradient id="tb-light" cx="40%" cy="38%" r="65%">
        <Stop offset="0" stopColor="#FFF6D8" stopOpacity={dark ? 0.08 : 0.28} />
        <Stop offset="1" stopColor="#FFF6D8" stopOpacity={0} />
      </RadialGradient>
    </Defs>
    <Rect width={width} height={height} fill="url(#tb-grass)" />
    <Path d={river} fill={water} opacity={0.9} />
    <Path d={mainRoad} stroke={road} strokeWidth={14} fill="none" strokeLinecap="round" opacity={0.85} />
    <Path d={sideRoad} stroke={road} strokeWidth={10} fill="none" strokeLinecap="round" opacity={0.75} />
    <Ellipse cx={width * 0.42} cy={height * 0.56} rx={width * 0.09} ry={width * 0.05} fill={road} opacity={0.9} />
    {trees.map((t, i) => <Circle key={i} cx={t.x} cy={t.y} r={t.size} fill={i % 3 ? tree : treeLight} />)}
    <Rect width={width} height={height} fill="url(#tb-light)" />
  </Svg>;
});
