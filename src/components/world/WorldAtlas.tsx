import React, { memo } from 'react';
import { Platform } from 'react-native';
import { Circle, Ellipse, G, Line, Path, Rect, Text as SvgText, type GProps } from 'react-native-svg';
import type { WorldBounds, WorldEstate } from '../../data/world';
import { WORLD_VENUES, type VenueId, type VenuePosition } from '../../data/worldVenues';

const SHORE = 'M-250-35C-278-125-182-155-108-140C-48-186 54-151 91-124C177-147 267-67 229 4C271 83 155 152 70 126C-8 169-98 147-120 110C-213 112-287 51-250-35Z';
const ISLANDS = [{ x: 0, y: 0, scale: 1, name: 'MERIDIAN ISLAND', biome: 'city' },
  { x: -5, y: -5, scale: 0.75, name: 'CEDAR HIGHLANDS', biome: 'forest' },
  { x: 5, y: -5, scale: 0.9, name: 'FROST REACH', biome: 'snow' },
  { x: -5, y: 5, scale: 0.7, name: 'CORAL GARDENS', biome: 'coast' },
  { x: 5, y: 5, scale: 0.8, name: 'SUNWARD KEYS', biome: 'coast' }];
const COLORS = { city: '#79B779', forest: '#639865', snow: '#DFEEE9', coast: '#A3BF69' };

export const WorldAtlas = memo(function WorldAtlas({ originX, originY, cell, home, estates, venues, bounds, dark, routes = true }: {
  originX: number; originY: number; cell: number; home: { x: number; y: number }; estates: WorldEstate[];
  venues: VenuePosition[]; bounds: WorldBounds; dark: boolean; routes?: boolean;
}) {
  const scale = cell / 72;
  const inView = (x: number, y: number, padding = 5) => x >= bounds.min_x - padding && x <= bounds.max_x + padding && y >= bounds.min_y - padding && y <= bounds.max_y + padding;
  return <G>
    {ISLANDS.filter(i => inView(home.x + i.x, home.y + i.y)).map(island => <G key={island.name}
      transform={`translate(${originX + (home.x + island.x) * cell},${originY + (home.y + island.y) * cell}) scale(${scale * island.scale})`}>
      <Path d={SHORE} fill="none" stroke={dark ? '#398697' : '#82D5D5'} strokeWidth={28} opacity={0.55} />
      <Path d={SHORE} transform="translate(0 12)" fill="#776449" />
      <Path d={SHORE} fill="#E0C784" stroke="#F1DBA0" strokeWidth={3} />
      <Path d={SHORE} transform="scale(.94 .89)" fill={COLORS[island.biome as keyof typeof COLORS]} />
      <Path d="M-202-11C-98-67-43 18 14-22S113-90 188-19" fill="none" stroke={island.biome === 'snow' ? '#A9CDCD' : '#DBDD9F'} strokeWidth={13} strokeLinecap="round" />
      <Path d="M-185 30C-113 49-79 89-32 68S77 63 156 27" fill="none" stroke="#D8E4B3" strokeWidth={7} strokeLinecap="round" />
      {island.biome !== 'city' && <G><Mountain x={-80} y={-65} snow={island.biome === 'snow'} /><Mountain x={-27} y={-82} snow={island.biome === 'snow'} /><Mountain x={45} y={-70} snow={island.biome === 'snow'} /></G>}
      {[-185, -145, -108, 93, 140, 183].map((x, i) => <Tree key={x} x={x} y={i % 2 ? 68 : -58} snow={island.biome === 'snow'} />)}
      {island.biome !== 'city' && [-125, -40, 38, 122].map((x, i) => <Cottage key={x} x={x} y={25 + (i % 2) * 28} color={i % 2 ? '#CC775F' : '#E1B352'} />)}
      <SvgText x={0} y={184} textAnchor="middle" fill={dark ? '#DEF0E9' : '#FFFFFF'} fontSize={12} fontWeight="700">{island.name}</SvgText>
    </G>)}
    {estates.filter(e => !e.mine && inView(e.x, e.y, 1)).map(e => <G key={e.player_code} transform={`translate(${originX + e.x * cell},${originY + e.y * cell})`}>
      <Ellipse cy={10 * scale} rx={38 * scale} ry={24 * scale} fill={dark ? '#3C919E' : '#8FD5D3'} />
      <Ellipse cy={14 * scale} rx={30 * scale} ry={18 * scale} fill="#86674D" />
      <Ellipse cy={9 * scale} rx={30 * scale} ry={18 * scale} fill="#B7CD89" />
    </G>)}
    {routes && venues.map(v => <Path key={v.id} d={`M${originX + home.x * cell} ${originY + home.y * cell} Q${originX + v.x * cell} ${originY + home.y * cell} ${originX + v.x * cell} ${originY + v.y * cell}`}
      stroke="#FCF5D7" strokeWidth={3 * scale} strokeDasharray={`${8 * scale} ${7 * scale}`} fill="none" opacity={0.7} />)}
  </G>;
});

function Tree({ x, y, snow }: { x: number; y: number; snow: boolean }) {
  return <G transform={`translate(${x},${y})`}><Ellipse cy={9} rx={13} ry={5} fill="#37654E" opacity={0.2} />
    <Rect x={-2} y={-3} width={4} height={13} fill="#725C49" /><Path d="M-13 1L0-25L13 1Z" fill={snow ? '#6DA28A' : '#376F51'} />
    <Path d="M-11-8L0-32L11-8Z" fill={snow ? '#DAEBE2' : '#4B8C5F'} /><Path d="M0-32L11-8H0Z" fill={snow ? '#BEDAD1' : '#427D55'} /></G>;
}
function Mountain({ x, y, snow }: { x: number; y: number; snow: boolean }) {
  return <G transform={`translate(${x},${y})`}><Path d="M-39 20L0-45L42 20Z" fill="#8EAAA1" /><Path d="M0-45L42 20H0Z" fill="#6C8E87" />
    <Path d={snow ? 'M-27-1L0-45L29-1L12-6L1 1L-10-9Z' : 'M-12-25L0-45L13-25L4-28L-2-23Z'} fill="#F1F5EE" /></G>;
}
function Cottage({ x, y, color }: { x: number; y: number; color: string }) {
  return <G transform={`translate(${x},${y})`}><Rect x={-10} y={-13} width={20} height={22} rx={1} fill="#F2ECD5" />
    <Path d="M-14-12L0-23L14-12Z" fill={color} /><Rect x={-2} y={0} width={5} height={9} fill="#769BA0" />
    <Rect x={-7} y={-7} width={4} height={5} fill="#71ACBC" /><Rect x={4} y={-7} width={4} height={5} fill="#71ACBC" /></G>;
}

export const VenueMarker = memo(function VenueMarker({ venue, x, y, zoom, level, active, hosting, selected, dark, onSelect }: {
  venue: VenuePosition; x: number; y: number; zoom: number; level: number; active: boolean; hosting?: boolean; selected: boolean; dark: boolean; onSelect: (id: VenueId) => void;
}) {
  const rule = WORLD_VENUES.find(v => v.id === venue.id)!;
  const touch: Pick<GProps, 'onPress' | 'accessibilityLabel'> & { accessibilityRole?: 'button' } = Platform.OS === 'web' ? {} : {
    onPress: () => onSelect(venue.id), accessibilityLabel: rule.name, accessibilityRole: 'button' };
  return <G transform={`translate(${x},${y})`} {...touch}>
    <G transform={`scale(${Math.min(1.15, zoom)})`}>
      <Ellipse cy={13} rx={49} ry={25} fill="#DFC587" />
      <Ellipse cy={10} rx={44} ry={21} fill={venue.id === 'harbor' ? '#A6BF83' : '#8AB875'} />
      <Ellipse cy={22} rx={47} ry={19} fill="#244F54" opacity={0.2} />
      {selected && <Ellipse cy={6} rx={51} ry={33} fill="none" stroke={rule.color} strokeWidth={3} />}
      <VenueArt id={venue.id} />
      {hosting && <><Path d="M-40,-20 L-40,-51 L-20,-46 L-40,-39" fill="#F0BF44" stroke="#634D29" strokeWidth={1.5} />
        <Ellipse cy={7} rx={48} ry={30} fill="none" stroke="#F0BF44" strokeWidth={2} strokeDasharray="5 6" /></>}
      <Circle cx={37} cy={-32} r={9} fill={active ? '#D9AD40' : rule.color} stroke="#FFFFFF" strokeWidth={2} />
      <SvgText x={37} y={-29} textAnchor="middle" fontSize={9} fill="#FFFFFF" fontWeight="700">{active ? '...' : level || '+'}</SvgText>
    </G>
    <Rect x={-58} y={35} width={116} height={22} rx={5} fill={dark ? '#203C43' : '#FFFFFF'} opacity={0.96} />
    <SvgText x={0} y={49} textAnchor="middle" fill={dark ? '#E8F2EE' : '#244248'} fontSize={10} fontWeight="700">{rule.name}</SvgText>
  </G>;
});

export function VenueArt({ id }: { id: VenueId }) {
  if (id === 'stadium') return <G>
    <Ellipse cy={5} rx={44} ry={27} fill="#758DA0" /><Ellipse rx={44} ry={27} fill="#E7E7D8" />
    <Ellipse rx={36} ry={21} fill="#C96B74" /><Ellipse rx={29} ry={16} fill="#75AE62" />
    <Ellipse rx={25} ry={13} fill="none" stroke="#FFFFFF" strokeWidth={1} /><Line x1={0} y1={-14} x2={0} y2={14} stroke="#FFFFFF" />
    <Ellipse rx={7} ry={4} fill="none" stroke="#FFFFFF" /><Rect x={-28} y={-5} width={8} height={10} fill="none" stroke="#FFFFFF" /><Rect x={20} y={-5} width={8} height={10} fill="none" stroke="#FFFFFF" />
    <Rect x={-20} y={-38} width={40} height={15} rx={2} fill="#355969" /><Rect x={-13} y={-33} width={26} height={5} rx={1} fill="#D4E896" />
    {[-36, 36].map(x => <G key={x}><Line x1={x} y1={-19} x2={x} y2={-47} stroke="#D9E3D8" strokeWidth={3} /><Rect x={x - 8} y={-49} width={16} height={5} rx={1} fill="#FFF3BA" /></G>)}
  </G>;
  if (id === 'harbor') return <G><Path d="M-45 16L-14 31L44 2L14-13Z" fill="#D6B680" />
    <Path d="M-36 17L28-15M-17 27L46-5" stroke="#B39467" strokeWidth={4} /><Rect x={-23} y={-26} width={37} height={30} fill="#DADEC8" />
    <Path d="M-29-27L-4-40L19-27Z" fill="#477E95" /><Rect x={-12} y={-12} width={14} height={16} fill="#547588" />
    <Path d="M13 13L43-2L39 11L24 18Z" fill="#EFF1DE" /><Path d="M27 7V-20L40-1Z" fill="#F7DF9A" /><Line x1={27} y1={7} x2={27} y2={-23} stroke="#557779" strokeWidth={2} /></G>;
  if (id === 'laboratory') return <G><Path d="M-39 16L-5 33L40 9L7-8Z" fill="#CDD7BF" />
    <Rect x={-29} y={-16} width={31} height={29} fill="#C2CFD4" /><Path d="M-29-16L-13-25L18-10L2-1Z" fill="#EBF2E5" />
    <Rect x={2} y={-1} width={16} height={24} fill="#8DA4AE" /><Ellipse cx={15} cy={-14} rx={22} ry={13} fill="#977BB7" />
    <Path d="M-7-14A22 20 0 0 1 37-14Z" fill="#DFEBE8" /><Ellipse cx={15} cy={-14} rx={9} ry={5} fill="#68A6BF" />
    <Path d="M-25-7H-7M-25-1H-7M-25 5H-7" stroke="#76A7BA" strokeWidth={3} /></G>;
  return <G><Path d="M-36 19L0 37L38 17L1-2Z" fill="#AFBDB2" />
    <Path d="M-24-35L0-47L26-34L2-21Z" fill="#E8D697" /><Path d="M-24-35L2-21V25L-24 11Z" fill="#78A6AE" /><Path d="M2-21L26-34V13L2 25Z" fill="#477F8B" />
    {[-22, -12, -2, 8].map(y => <Path key={y} d={`M-19 ${y}L-3 ${y + 8}M8 ${y + 10}L21 ${y + 3}`} stroke="#C4E1DA" strokeWidth={3} />)}
    <Path d="M-31 12L0 28L33 11V18L0 35L-31 19Z" fill="#E8D697" /></G>;
}
