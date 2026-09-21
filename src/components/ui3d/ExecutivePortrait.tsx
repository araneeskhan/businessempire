import React from 'react';
import { View } from 'react-native';
import Svg, { Ellipse, Path, Circle, Rect, G, Defs, ClipPath } from 'react-native-svg';
import { resolveMaterial, type MaterialName, type Material } from '../../theme/skin';

const VB = 64;
const R_WELL = 25;

export const EXEC_PORTRAITS = {
  fin: (sil: string, det: string, hi: string) => (
    <>
      <Path d="M22.4 24 Q22 14 32 14 Q42 14 41.6 24 Z" fill={det} />
      <Ellipse cx={32} cy={26.4} rx={9.2} ry={10.4} fill={sil} />
      <Path d="M23 41.8 L32 50 L41 41.8 Z" fill={hi} />
    </>
  ),
  leg: (sil: string, det: string, hi: string) => (
    <>
      <Path d="M22.4 24 Q22 14 32 14 Q42 14 41.6 24 Z" fill={sil} />
      <Ellipse cx={32} cy={26.4} rx={9.2} ry={10.4} fill={det} />
      <Path d="M23 41.8 L32 50 L41 41.8 Z" fill={sil} />
    </>
  ),
  ops: (sil: string, det: string, hi: string) => (
    <>
      <Path d="M22.4 24 Q22 14 32 14 Q42 14 41.6 24 Z" fill={sil} />
      <Ellipse cx={32} cy={26.4} rx={9.2} ry={10.4} fill={sil} />
      <Path d="M23 41.8 L32 50 L41 41.8 Z" fill={det} />
    </>
  ),
  pr: (sil: string, det: string, hi: string) => (
    <>
      <Path d="M22.4 24 Q22 14 32 14 Q42 14 41.6 24 Z" fill={det} />
      <Ellipse cx={32} cy={26.4} rx={9.2} ry={10.4} fill={sil} />
      <Path d="M23 41.8 L32 50 L41 41.8 Z" fill={det} />
    </>
  ),
};

export function ExecutivePortrait({
  portrait, size = 46, material = 'slate',
}: { portrait: keyof typeof EXEC_PORTRAITS; size?: number; material?: MaterialName | Material }) {
  const m = resolveMaterial(material);
  const bust = EXEC_PORTRAITS[portrait];

  const sil = m.stroke;
  const det = m.edge;
  const hi = m.face[0];

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Circle cx={32} cy={32} r={R_WELL} fill={m.face[1]} stroke={m.edge} strokeWidth={1} />
        <G clipPath={`url(#well_clip_${portrait})`}>
          <Defs>
            <ClipPath id={`well_clip_${portrait}`}>
              <Circle cx={32} cy={32} r={R_WELL} />
            </ClipPath>
          </Defs>
          {bust(sil, det, hi)}
        </G>
      </Svg>
    </View>
  );
}
