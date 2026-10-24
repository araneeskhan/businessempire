import React, { memo, useId, useMemo } from 'react';
import { Platform } from 'react-native';
import { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop, Text as SvgText, Use, type GProps } from 'react-native-svg';
import type { WorldBounds, WorldEstate } from '../../data/world';
import { WORLD_VENUES, type VenueId, type VenuePosition } from '../../data/worldVenues';
import { ATLAS_RIVERS, atlasRiverPath, atlasRiverX, atlasRoadPath, atlasRoadY, landscapeFeatures, landscapeSectors } from '../../data/worldLandscape';
import { t, useLanguage } from '../../i18n';

export const WorldAtlas = memo(function WorldAtlas({ originX, originY, cell, home, estates, occupiedEstates = estates, venues, occupiedVenues = venues, bounds, dark, routes = true }: {
  originX: number; originY: number; cell: number; home: { x: number; y: number }; estates: WorldEstate[];
  occupiedEstates?: WorldEstate[]; occupiedVenues?: VenuePosition[]; venues: VenuePosition[]; bounds: WorldBounds; dark: boolean; routes?: boolean;
}) {
  const scale = cell / 72;
  const id = `atlas-${useId().replace(/:/g, '')}`;
  const sectors = useMemo(() => landscapeSectors(bounds).map(sector => ({ ...sector, features: landscapeFeatures(sector) })),
    [bounds]);
  // Spatial occupancy avoids scanning thousands of players for every decorative tree.
  const occupied = useMemo(() => {
    const cells = new Map<string, { x: number; y: number;radius:number }[]>();
    for (const point of [...occupiedEstates, ...occupiedVenues]) {
      const key = `${Math.floor(point.x)}:${Math.floor(point.y)}`;
      const bucket = cells.get(key) ?? [];
      bucket.push({...point,radius:'player_code' in point?1.55:1.25}); cells.set(key, bucket);
    }
    return (x: number, y: number) => {
      for (let cy = Math.floor(y - 1.6); cy <= Math.floor(y + 1.6); cy++) {
        for (let cx = Math.floor(x - 1.6); cx <= Math.floor(x + 1.6); cx++) {
          if (cells.get(`${cx}:${cy}`)?.some(point => Math.hypot(point.x - x, point.y - y) < point.radius)) return true;
        }
      }
      return false;
    };
  }, [occupiedEstates, occupiedVenues]);
  const transform = (x: number, y: number) => `translate(${originX + x * cell},${originY + y * cell}) scale(${scale})`;
  const road = dark ? '#A39876' : '#DBD6AE', roadEdge = dark ? '#354C41' : '#78996A';
  const rows = [...new Set(sectors.map(sector => sector.y))];
  return <G pointerEvents="none">
    <Defs>
      <LinearGradient id={`${id}-hill`} x1="0%" y1="0%" x2="85%" y2="100%">
        <Stop offset="0" stopColor={dark ? '#597B62' : '#B8D590'} /><Stop offset="1" stopColor={dark ? '#3F6151' : '#82B06B'} />
      </LinearGradient>
      <LinearGradient id={`${id}-water`} gradientUnits="userSpaceOnUse" x1={-65} y1={0} x2={65} y2={0}>
        <Stop offset="0" stopColor={dark ? '#315F70' : '#3A91A5'} /><Stop offset={.55} stopColor={dark ? '#40848B' : '#66B8BD'} /><Stop offset="1" stopColor={dark ? '#365F70' : '#4298AC'} />
      </LinearGradient>
      <G id={`${id}-pine`}><Ellipse cx={9} cy={12} rx={19} ry={7} fill="#173D36" opacity={.22} />
        <Path d="M-2 12V-19H3V13Z" fill="#766344" /><Path d="M-20 3L0-27L20 3L0 13Z" fill={dark ? '#224E42' : '#306D4D'} />
        <Path d="M-17-9L0-37L17-9L0 0Z" fill={dark ? '#326B54' : '#438860'} /><Path d="M-12-21L0-45L12-21L0-15Z" fill={dark ? '#4C8162' : '#6AA272'} />
        <Path d="M0-45V-15L12-21ZM0-37V0L17-9ZM0-27V13L20 3Z" fill="#153F36" opacity={.23} />
      </G>
      <G id={`${id}-leaf`}><Ellipse cx={11} cy={12} rx={28} ry={9} fill="#173D36" opacity={.2} />
        <Path d="M-3 13V-21H3V13M0-2L-11-13M1-6L12-18" stroke="#776247" strokeWidth={3} />
        <Path d="M-25-7Q-36-24-19-33Q-14-50 2-42Q19-48 25-31Q38-16 23-5Q12 8-1 1Q-18 9-25-7Z" fill={dark ? '#426B4D' : '#5C8E4C'} />
        <Path d="M-27-23Q-23-38-11-33Q-10-48 5-40Q19-43 22-29Q9-19-3-24Q-18-14-27-23Z" fill={dark ? '#63865B' : '#8DB66A'} />
        <Path d="M-19-27Q-15-36-6-32M1-35Q9-39 14-32" stroke={dark ? '#779969' : '#B7CE83'} strokeWidth={3} strokeLinecap="round" fill="none" />
      </G>
      <G id={`${id}-ridge`}><Ellipse cx={9} cy={22} rx={53} ry={13} fill="#214A3F" opacity={.16} />
        <Path d="M-48 20L-29-12L-16-7L3-57L25-24L47 23L7 32Z" fill={dark ? '#71867E' : '#B2BEB0'} />
        <Path d="M3-57L13-7L7 32L47 23L25-24Z" fill={dark ? '#465F59' : '#748F84'} />
        <Path d="M3-57L-12-20L1-24L10-13L16-30Z" fill={dark ? '#A5BCB0' : '#E9ECDD'} />
        <Path d="M-29-12L-19 13L-5 23M17-6L28 16L37 19M-38 15L-30 7" stroke={dark ? '#8C9E8F' : '#C9CFB8'} strokeWidth={2} fill="none" />
        <Path d="M-48 20L-18 22L7 32L-6 30L-29 32Z" fill={dark ? '#3A6150' : '#78A267'} />
      </G>
      <G id={`${id}-hamlet`}><Ellipse cx={9} cy={11} rx={29} ry={10} fill="#214A3F" opacity={.19} />
        <Path d="M-22-12L0-3V20L-22 10Z" fill="#E4DFC6" /><Path d="M0-3L21-14V10L0 20Z" fill="#A9B5A3" />
        <Path d="M-27-13L-8-33L0-3Z" fill="#BA7157" /><Path d="M-8-33L14-43L26-15L0-3Z" fill="#825D4D" />
        <Path d="M-5-27L17-37M-1-18L21-28" stroke="#BA8265" strokeWidth={2} />
        <Path d="M-22-12L0-3V20M0-3L21-14" stroke="#766B51" strokeWidth={2} fill="none" />
        <Path d="M-16-4L-10-1V6L-16 3ZM7 1L13-2V5L7 8Z" fill={dark ? '#F1C774' : '#5B9EA6'} />
        <Path d="M-6 17V6L-1 8V20Z" fill="#77684E" /><Path d="M10-37V-49H16V-39" fill="#9EAB9C" />
      </G>
      <G id={`${id}-mill`}>
        <Ellipse cx={8} cy={15} rx={28} ry={9} fill="#214A3F" opacity={.18}/>
        <Path d="M-16 13L-11-26L12-26L17 13L1 23Z" fill="#DED9B8"/><Path d="M1-25L12-26L17 13L1 23Z" fill="#9DB4A3"/>
        <Path d="M-15-24L0-43L17-24Z" fill="#897667"/><Path d="M-4 17V4Q1-4 6 4V18" fill="#5B786F"/>
        <Path d="M0-20L-20-45L-28-37L-4-17L-24 8L-16 15L4-14L27 8L33-1L7-20L27-45L18-51Z" fill="#D7C896" stroke="#6C806B" strokeWidth={2}/>
        <Circle cy={-19} r={5} fill="#7E8E76"/>
      </G>
      <G id={`${id}-ruins`}><Ellipse cx={4} cy={12} rx={29} ry={9} fill="#214A3F" opacity={.15}/>
        <Path d="M-27 8L-9-1L16 11L1 20Z" fill="#99AC92"/>
        <Path d="M-22 8V-13L-13-18L-7-15V14M9 13V-20L19-25L25-21V5" fill="#BFC5AB" stroke="#758F7C" strokeWidth={1}/>
        <Path d="M-13-18V10M19-25V7" stroke="#E0DEC0" strokeWidth={2}/><Path d="M-22-13L-13-18L-7-15M9-20L19-25L25-21" stroke="#D8D9BB" strokeWidth={3}/>
      </G>
    </Defs>
    {sectors.map(sector => <G key={`land-${sector.x}-${sector.y}`} transform={transform(sector.x, sector.y)}>
      <G transform={`translate(288,288) rotate(${sector.seed % 360}) translate(-288,-288)`}>
        <Path d="M-28 170C-34 42 122-17 257 58C383 7 565 61 581 180C638 300 499 341 519 448C448 577 296 520 175 565C34 527-29 421 45 318C-36 277 1 220-28 170Z"
          fill={`url(#${id}-hill)`} opacity={sector.terrain === 'plains' ? .8 : .4} />
        <Path d="M22 145C89 59 178 82 237 115S412 91 486 167M-2 159C91 71 173 95 237 129S415 102 476 178"
          stroke={dark ? '#769477' : '#D3E2AD'} strokeWidth={1.5} fill="none" opacity={.45} />
      </G>
      {sector.terrain === 'highlands' && <Path d="M68 66L153 18L300 93L371 40L514 140L479 210L314 175L222 231L94 187Z" fill={dark ? '#6F8174' : '#AABDA0'} opacity={.35} />}
      {routes && <><Path d={atlasRoadPath(sector.x, sector.y)} stroke={roadEdge} strokeWidth={22} fill="none" opacity={.45} />
        <Path d={atlasRoadPath(sector.x, sector.y)} stroke={road} strokeWidth={15} fill="none" />
        <Path d={atlasRoadPath(sector.x, sector.y)} stroke={dark ? '#C1B697' : '#F2ECCD'} strokeWidth={2} fill="none" strokeDasharray="2 19" opacity={.8} /></>}
    </G>)}
    {ATLAS_RIVERS.filter(x => x >= bounds.min_x - 2 && x <= bounds.max_x + 2).map(x => {
      const start = rows[0] ?? 0, length = (rows.at(-1) ?? start) + 8 - start;
      const path = atlasRiverPath(x, start, length);
      return <G key={`river-${x}`} transform={transform(x, start)}>
        <Path d={path} fill="none" stroke={dark ? '#314E44' : '#6F9B6A'} strokeWidth={62} opacity={.6} />
        <Path d={path} fill="none" stroke={dark ? '#91917A' : '#C9CCAB'} strokeWidth={49} />
        <Path d={path} fill="none" stroke={`url(#${id}-water)`} strokeWidth={37} />
        <Path d={path} fill="none" stroke={dark ? '#97C1BF' : '#C1E3D9'} opacity={.65} strokeWidth={1.5} strokeDasharray="16 37 4 49" />
        {Array.from({length:Math.ceil(length/4)},(_,index)=>start+index*4+1).map(row=>{
          if(occupied(atlasRiverX(x,row)+.6,row))return null;
          return <G key={`shore-${row}`} transform={`translate(${(atlasRiverX(x,row)-x)*72},${(row-start)*72})`}>
            <Path d="M23 6L44-3L53 2L32 13Z" fill="#BCAA7D" stroke="#6E8B78" strokeWidth={1}/>
            <Path d="M28 5L36 9M34 2L42 6M40-1L48 3M32 13V19M50 4V10" stroke="#806D51" strokeWidth={1.4}/>
            {row%3===0?<><Path d="M-7 7L7 1L9 10L0 16Z" fill="#E8DBB0" stroke="#3F7C82" strokeWidth={1}/><Path d="M0 8V-12L10 3Z" fill="#F3E5B5"/><Line x1={0} y1={10} x2={0} y2={-14} stroke="#65847C" strokeWidth={1.5}/></>:<Path d="M-27-6l-3-11m4 12l4-12M31-8l-2-12m3 13l5-9" fill="none" stroke={dark?'#9AA776':'#649257'} strokeWidth={2}/>}
          </G>;
        })}
        {routes && rows.map(row => {
          let bridgeY = atlasRoadY(x, row);
          for (let i = 0; i < 3; i++) bridgeY = atlasRoadY(atlasRiverX(x, bridgeY), row);
          return <G key={row} transform={`translate(${(atlasRiverX(x, bridgeY) - x) * 72},${(bridgeY - start) * 72})`}>
          <Ellipse cy={12} rx={41} ry={14} fill="#243E39" opacity={.28} />
          <Path d="M-37-7Q0-22 37-7V16Q0 2-37 16Z" fill="#777E70" />
          <Path d="M-37-9Q0-24 37-9V8Q0-7-37 8Z" fill="#D8D7BD" stroke="#738375" strokeWidth={1} />
          {[-28, -16, -4, 8, 20, 32].map(px => <Path key={px} d={`M${px} ${-17 + Math.abs(px) * .2}V${1 + Math.abs(px) * .2}`} stroke="#AEAC91" strokeWidth={1} />)}
          <Path d="M-37-9Q0-24 37-9M-37 8Q0-7 37 8" stroke="#E8E3C8" strokeWidth={4} fill="none" />
          {[-36, 36].map(px => <Rect key={px} x={px - 3} y={-14} width={6} height={29} rx={1} fill="#A7AB93" stroke="#687C6B" strokeWidth={1} />)}
        </G>;
        })}
      </G>;
    })}
    {routes && venues.map(v => <G key={v.id}>
      <Path d={`M${originX + home.x * cell} ${originY + home.y * cell} Q${originX + v.x * cell} ${originY + home.y * cell} ${originX + v.x * cell} ${originY + v.y * cell}`}
        stroke={dark ? '#2E493E' : '#6C9665'} strokeWidth={9 * scale} fill="none" opacity={.32} />
      <Path d={`M${originX + home.x * cell} ${originY + home.y * cell} Q${originX + v.x * cell} ${originY + home.y * cell} ${originX + v.x * cell} ${originY + v.y * cell}`}
        stroke={road} strokeWidth={5 * scale} fill="none" opacity={.9} />
    </G>)}
    {sectors.map(sector => <G key={`features-${sector.x}-${sector.y}`} transform={transform(sector.x, sector.y)}>
      {[...sector.features].sort((a, b) => a.y - b.y).map((point, index) => {
        if (occupied(sector.x + point.x, sector.y + point.y)) return null;
        return <G key={index} transform={`translate(${point.x * 72},${point.y * 72}) scale(${point.size})`}>
          {point.kind === 'pond' ? <G>
            <Path d="M-49-13C-32-40 8-37 28-23C62-16 57 12 30 19C8 40-30 24-45 12C-63 8-62-6-49-13Z" fill={dark ? '#8C967A' : '#CAD4AB'} stroke={dark ? '#314F43' : '#7BA26C'} strokeWidth={4} />
            <Path d="M-42-12C-25-32 8-28 24-18C50-14 48 7 25 12C6 29-24 20-39 8C-51 5-52-4-42-12Z" fill={`url(#${id}-water)`} />
            <Path d="M-27-8Q-13-15 0-10M9 8Q24 2 35 5" stroke="#BFDFD6" opacity={.8} strokeWidth={2} fill="none" />
            <Path d="M-39 14l-3-14m4 14l5-11M27-20l-2-12m3 13l5-8" stroke={dark ? '#8DA268' : '#5C8F53'} strokeWidth={3} fill="none" />
          </G> : point.kind === 'field' ? <G><Path d="M-36-7L3-25L40-7L1 13Z" fill={dark ? '#727A51' : '#B4BD78'} stroke={dark ? '#4D674B' : '#8BA06B'} strokeWidth={2} />
            {[-24, -12, 0, 12, 24].map(px => <Path key={px} d={`M${px} ${-7 - px * .47}l32 15`} stroke={dark ? '#8A9365' : '#D2D293'} strokeWidth={2} />)}
            <Use href={`#${id}-leaf`} x={-36} y={-8} /></G>
            : point.kind === 'ridge' ? <><Use href={`#${id}-ridge`} x={-16} y={-12} /><G transform="translate(28,18) scale(.65)"><Use href={`#${id}-ridge`} /></G><G transform="translate(-42,16) scale(.6)"><Use href={`#${id}-pine`} /></G>{index%5===0&&<G transform="translate(-24,22) scale(.6)"><Use href={`#${id}-ruins`}/></G>}</>
              : point.kind === 'hamlet' ? <><G transform="scale(.52)"><Use href={`#${id}-${index%3===0?'mill':'hamlet'}`} /></G><G transform="translate(24,12) scale(.42)"><Use href={`#${id}-leaf`} /></G></>
                : <><G transform="translate(-19,-12) scale(.85)"><Use href={`#${id}-${index % 3 ? 'pine' : 'leaf'}`} /></G><Use href={`#${id}-${index % 2 ? 'leaf' : 'pine'}`} x={17} y={9} /><G transform="translate(-13,28) scale(.65)"><Use href={`#${id}-pine`} /></G></>}
        </G>;
      })}
    </G>)}
  </G>;
});

export const VenueMarker = memo(function VenueMarker({ venue, x, y, zoom, level, active, hosting, selected, dark, onSelect }: {
  venue: VenuePosition; x: number; y: number; zoom: number; level: number; active: boolean; hosting?: boolean; selected: boolean; dark: boolean; onSelect: (id: VenueId) => void;
}) {
  useLanguage();
  const rule = WORLD_VENUES.find(v => v.id === venue.id)!;
  const touch: Pick<GProps, 'onPress' | 'accessibilityLabel'> & { accessibilityRole?: 'button' } = Platform.OS === 'web' ? {} : {
    onPress: () => onSelect(venue.id), accessibilityLabel: t(rule.name), accessibilityRole: 'button' };
  return <G transform={`translate(${x},${y})`} {...touch}>
    <G transform={`scale(${Math.min(1.15, zoom)})`}>
      <Ellipse cx={9} cy={23} rx={48} ry={21} fill="#163C36" opacity={0.24} />
      <Path d="M-49 7L0-18L49 7V18L0 43L-49 18Z" fill="#859B87" />
      <Path d="M0 32L49 7V18L0 43Z" fill="#637F73" />
      <Path d="M-49 7L0-18L49 7L0 32Z" fill={venue.id === 'harbor' ? '#A8C28C' : '#A6BB94'} stroke="#D6DEC0" strokeWidth={2} />
      <Path d="M-38 8L0 27L39 7M-15 19L19 1" fill="none" stroke="#DDE0C9" strokeWidth={2} opacity={.6} />
      {selected && <Ellipse cy={6} rx={51} ry={33} fill="none" stroke={rule.color} strokeWidth={3} />}
      <VenueArt id={venue.id} />
      {hosting && <><Path d="M-40,-20 L-40,-51 L-20,-46 L-40,-39" fill="#F0BF44" stroke="#634D29" strokeWidth={1.5} />
        <Ellipse cy={7} rx={48} ry={30} fill="none" stroke="#F0BF44" strokeWidth={2} strokeDasharray="5 6" /></>}
      <Circle cx={37} cy={-32} r={9} fill={active ? '#D9AD40' : rule.color} stroke="#FFFFFF" strokeWidth={2} />
      <SvgText x={37} y={-29} textAnchor="middle" fontSize={9} fill="#FFFFFF" fontWeight="700">{active ? '...' : level || '+'}</SvgText>
    </G>
    <Rect x={-59} y={39} width={118} height={24} rx={5} fill="#163C36" opacity={.2} />
    <Rect x={-59} y={36} width={118} height={24} rx={5} fill={dark ? '#203C43' : '#FFFFFF'} opacity={0.97} stroke={selected ? rule.color : '#79977E'} strokeWidth={selected ? 2 : .6} />
    <SvgText x={0} y={52} textAnchor="middle" fill={dark ? '#E8F2EE' : '#244248'} fontFamily="Nunito_800ExtraBold" fontSize={Math.max(8, Math.min(10, 176 / Math.max(1, t(rule.name).length)))} fontWeight="800">{t(rule.name)}</SvgText>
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
