/**
 * One SVG drawing per city building (100×100 viewBox, ground ellipse at the
 * bottom), plus the empty plot, the locked plot and scaffolding for work in
 * progress. Static shapes only — no animated SVG props (perf rule).
 * Higher levels add a storey / banner so a levelled building looks bigger.
 */
import React, { memo } from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Polygon, Rect } from 'react-native-svg';
import type { CityStructure } from '../../data/cityBuilder';

const GROUND = '#6F8F4E', GROUND_DARK = '#4F6B37', STONE = '#C9BFA8', STONE_DARK = '#8C826D', ROOF_SHADE = 'rgba(0,0,0,0.18)';

function Base({ dirt }: { dirt?: boolean }) {
  return <>
    <Ellipse cx={50} cy={86} rx={44} ry={12} fill={dirt ? '#8E7552' : GROUND_DARK} />
    <Ellipse cx={50} cy={84} rx={42} ry={11} fill={dirt ? '#A88A60' : GROUND} />
  </>;
}

function Building({ id, level }: { id: CityStructure; level: number }) {
  const tall = Math.min(3, Math.floor(level / 4));   // +1 storey every 4 levels
  const lift = tall * 6;
  switch (id) {
    case 'hq': return <G>
      <Rect x={18} y={48 - lift} width={64} height={36 + lift} rx={3} fill="#E9DDBE" stroke="#8C7444" strokeWidth={1.5} />
      <Rect x={18} y={48 - lift} width={64} height={7} fill="#D4BE8A" />
      {[26, 38, 56, 68].map(x => <Rect key={x} x={x} y={60 - lift / 2} width={7} height={10} rx={1} fill="#5B7A8C" />)}
      <Rect x={44} y={66} width={12} height={18} rx={2} fill="#7A4E2A" />
      <Path d={`M30 ${48 - lift}Q50 ${22 - lift} 70 ${48 - lift}Z`} fill="#E1B44C" stroke="#8C6A2C" strokeWidth={1.5} />
      <Line x1={50} y1={28 - lift} x2={50} y2={12 - lift} stroke="#5A4A2A" strokeWidth={1.6} />
      <Path d={`M50 ${12 - lift}L63 ${16 - lift}L50 ${20 - lift}Z`} fill="#C8423A" />
    </G>;
    case 'barracks': return <G>
      <Rect x={16} y={54 - lift} width={68} height={30 + lift} rx={2} fill="#B9A58A" stroke="#6E5A3E" strokeWidth={1.5} />
      <Polygon points={`12,${56 - lift} 50,${36 - lift} 88,${56 - lift}`} fill="#9E3B32" stroke="#62241E" strokeWidth={1.5} />
      <Rect x={42} y={66} width={16} height={18} fill="#5A3B22" />
      {[24, 66].map(x => <Rect key={x} x={x} y={64 - lift / 2} width={9} height={8} fill="#3E4E58" />)}
      <Line x1={84} y1={58 - lift} x2={84} y2={30 - lift} stroke="#4A3A24" strokeWidth={1.6} />
      <Path d={`M84 ${30 - lift}L96 ${35 - lift}L84 ${40 - lift}Z`} fill="#D9493E" />
    </G>;
    case 'hospital': return <G>
      <Rect x={20} y={46 - lift} width={60} height={38 + lift} rx={3} fill="#F2F0EA" stroke="#8A8F94" strokeWidth={1.5} />
      <Rect x={20} y={46 - lift} width={60} height={6} fill="#C7D2D8" />
      <Rect x={44} y={56 - lift} width={12} height={20} fill="#3FA463" /><Rect x={38} y={62 - lift} width={24} height={8} fill="#3FA463" />
      <Rect x={44} y={72} width={12} height={12} rx={2} fill="#6D8796" />
    </G>;
    case 'lab': return <G>
      <Rect x={22} y={52 - lift} width={40} height={32 + lift} rx={3} fill="#D8DCEB" stroke="#5F6890" strokeWidth={1.5} />
      <Rect x={58} y={34 - lift} width={18} height={50 + lift} rx={3} fill="#C9CEE4" stroke="#5F6890" strokeWidth={1.5} />
      <Path d={`M58 ${34 - lift}Q67 ${20 - lift} 76 ${34 - lift}Z`} fill="#7A62C2" stroke="#4B3A85" strokeWidth={1.4} />
      <Line x1={67} y1={24 - lift} x2={67} y2={12 - lift} stroke="#4B3A85" strokeWidth={1.4} />
      <Circle cx={67} cy={11 - lift} r={2.6} fill="#6EE7F9" />
      {[28, 42].map(x => <Rect key={x} x={x} y={60 - lift / 2} width={8} height={9} rx={1} fill="#6EB5E0" />)}
    </G>;
    case 'fort': return <G>
      <Rect x={26} y={40 - lift} width={48} height={44 + lift} fill={STONE} stroke={STONE_DARK} strokeWidth={1.5} />
      {[26, 38, 50, 62].map(x => <Rect key={x} x={x} y={33 - lift} width={8} height={8} fill={STONE} stroke={STONE_DARK} strokeWidth={1.2} />)}
      <Path d="M42 84V68a8 8 0 0 1 16 0V84Z" fill="#4A3A28" />
      <Rect x={47} y={50 - lift} width={6} height={9} fill="#3A4650" />
    </G>;
    case 'wall': return <G>
      <Rect x={8} y={58 - lift} width={84} height={24 + lift} fill={STONE} stroke={STONE_DARK} strokeWidth={1.5} />
      {[8, 22, 36, 56, 70, 84].map(x => <Rect key={x} x={x} y={52 - lift} width={8} height={7} fill={STONE} stroke={STONE_DARK} strokeWidth={1.1} />)}
      <Path d="M40 82V70a10 10 0 0 1 20 0V82Z" fill="#5A4430" />
      <Line x1={8} y1={70} x2={40} y2={70} stroke={STONE_DARK} strokeWidth={0.8} /><Line x1={60} y1={70} x2={92} y2={70} stroke={STONE_DARK} strokeWidth={0.8} />
    </G>;
    case 'market': return <G>
      <Rect x={22} y={58} width={56} height={26} fill="#C99A5B" stroke="#7A5530" strokeWidth={1.5} />
      <Path d="M16 58L24 40H76L84 58Z" fill="#F2F0EA" stroke="#9A4A2A" strokeWidth={1.4} />
      {[24, 40, 56, 72].map(x => <Path key={x} d={`M${x - 4} 58L${x - 1} 40H${x + 7}L${x + 4} 58Z`} fill="#E0663C" />)}
      {[30, 46, 62].map(x => <Circle key={x} cx={x + 4} cy={70} r={4} fill={x === 46 ? '#F2C14E' : '#7BB661'} />)}
    </G>;
  }
}

export const CityBuildingArt = memo(function CityBuildingArt({ id, level = 1, size }: { id: CityStructure; level?: number; size: number }) {
  return <Svg width={size} height={size} viewBox="0 0 100 100">
    <Base />
    <Building id={id} level={level} />
    <Ellipse cx={50} cy={84} rx={34} ry={3} fill={ROOF_SHADE} />
  </Svg>;
});

export const EmptyPlotArt = memo(function EmptyPlotArt({ size, locked }: { size: number; locked?: boolean }) {
  return <Svg width={size} height={size} viewBox="0 0 100 100">
    <Base dirt={!locked} />
    {locked ? <G>
      {[18, 32, 46, 60, 74].map(x => <Rect key={x} x={x} y={68} width={4} height={16} fill="#7A5A3A" />)}
      <Rect x={16} y={72} width={64} height={3} fill="#8E6B46" /><Rect x={16} y={79} width={64} height={3} fill="#8E6B46" />
    </G> : <G>
      <Ellipse cx={50} cy={82} rx={30} ry={8} fill="none" stroke="#F6E7C1" strokeWidth={2} strokeDasharray="5 4" />
      <Circle cx={50} cy={64} r={13} fill="#2F8F5B" stroke="#E8F7EC" strokeWidth={2.4} />
      <Rect x={48.2} y={56} width={3.6} height={16} rx={1.6} fill="#FFFFFF" /><Rect x={42} y={62.2} width={16} height={3.6} rx={1.6} fill="#FFFFFF" />
    </G>}
  </Svg>;
});

export const ScaffoldArt = memo(function ScaffoldArt({ id, size }: { id: CityStructure; size: number }) {
  return <Svg width={size} height={size} viewBox="0 0 100 100">
    <Base dirt />
    <G opacity={0.55}><Building id={id} level={1} /></G>
    {[24, 42, 60, 76].map(x => <Line key={x} x1={x} y1={84} x2={x} y2={36} stroke="#B07A3A" strokeWidth={2} />)}
    {[48, 62, 76].map(y => <Line key={y} x1={22} y1={y} x2={78} y2={y} stroke="#B07A3A" strokeWidth={2} />)}
    <Line x1={84} y1={84} x2={84} y2={18} stroke="#E0A93A" strokeWidth={2.4} />
    <Line x1={84} y1={20} x2={56} y2={20} stroke="#E0A93A" strokeWidth={2.4} />
    <Line x1={60} y1={20} x2={60} y2={32} stroke="#5A4A2A" strokeWidth={1} /><Rect x={56} y={32} width={8} height={6} fill="#8C6A3A" />
  </Svg>;
});

// ─── Landmarks (round 50: the business side lives in the same city) ───────────

export type CityLandmarkArt = 'business' | 'port' | 'factory' | 'underworld';

/** The four fixed landmarks on the city's edge. Not buildable, not levelled. */
export const LandmarkArt = memo(function LandmarkArt({ kind, size }: { kind: CityLandmarkArt; size: number }) {
  return <Svg width={size} height={size} viewBox="0 0 100 100">
    <Ellipse cx={50} cy={86} rx={44} ry={12} fill="#4F6B37" />
    <Ellipse cx={50} cy={84} rx={42} ry={11} fill="#8A9A6E" />
    {kind === 'business' && <G>
      <Rect x={22} y={34} width={26} height={50} rx={2} fill="#9FC3D9" stroke="#3E6378" strokeWidth={1.5} />
      <Rect x={50} y={18} width={28} height={66} rx={2} fill="#BBD7E8" stroke="#3E6378" strokeWidth={1.5} />
      {[24, 32, 40, 48, 56, 64, 72].map(y => <Rect key={y} x={54} y={y} width={20} height={3} fill="#5B88A3" />)}
      {[40, 50, 60, 70].map(y => <Rect key={y} x={26} y={y} width={18} height={3} fill="#5B88A3" />)}
      <Rect x={60} y={10} width={8} height={8} fill="#E1B44C" stroke="#8C6A2C" strokeWidth={1.2} />
    </G>}
    {kind === 'port' && <G>
      <Rect x={10} y={70} width={80} height={14} fill="#4C7EA8" />
      <Rect x={14} y={60} width={44} height={12} rx={2} fill="#C8423A" stroke="#6E2420" strokeWidth={1.4} />
      <Rect x={20} y={50} width={12} height={10} fill="#E9DDBE" stroke="#6E5A3E" strokeWidth={1.2} />
      <Rect x={34} y={52} width={10} height={8} fill="#3FA463" />
      <Line x1={70} y1={84} x2={70} y2={22} stroke="#5A4A2A" strokeWidth={3} />
      <Line x1={70} y1={24} x2={90} y2={34} stroke="#5A4A2A" strokeWidth={2.4} />
      <Line x1={86} y1={32} x2={86} y2={48} stroke="#5A4A2A" strokeWidth={1.2} />
      <Rect x={82} y={48} width={8} height={6} fill="#E1B44C" />
    </G>}
    {kind === 'factory' && <G>
      <Path d="M14 84V52l18 10V52l18 10V52l18 10V40h18v44Z" fill="#B9A58A" stroke="#6E5A3E" strokeWidth={1.5} />
      <Rect x={70} y={20} width={9} height={22} fill="#8C826D" stroke="#5E5546" strokeWidth={1.2} />
      <Circle cx={76} cy={14} r={5} fill="#D8D8D8" opacity={0.8} />
      <Circle cx={84} cy={9} r={4} fill="#E8E8E8" opacity={0.7} />
      {[22, 40, 58].map(x => <Rect key={x} x={x} y={68} width={8} height={7} fill="#F2C14E" />)}
    </G>}
    {kind === 'underworld' && <G>
      <Rect x={20} y={44} width={60} height={40} rx={2} fill="#4A3F5C" stroke="#241D30" strokeWidth={1.5} />
      <Polygon points="16,46 50,28 84,46" fill="#2E2640" stroke="#16111F" strokeWidth={1.5} />
      <Rect x={42} y={62} width={16} height={22} fill="#1C1626" />
      <Rect x={26} y={54} width={10} height={8} fill="#C9A7F2" />
      <Rect x={64} y={54} width={10} height={8} fill="#C9A7F2" opacity={0.6} />
      <Rect x={38} y={48} width={24} height={8} rx={2} fill="#7E3F9E" />
    </G>}
  </Svg>;
});
