import React, { memo, useId, useMemo } from 'react';
import { Platform } from 'react-native';
import { Circle, Defs, Ellipse, G, Line, LinearGradient, RadialGradient, Path, Rect, Stop, Text as SvgText, Use, type GProps } from 'react-native-svg';
import type { WorldBounds, WorldEstate } from '../../data/world';
import { WORLD_VENUES, type VenueId, type VenuePosition } from '../../data/worldVenues';
import { ATLAS_REGIONS, ATLAS_RIVERS, ATLAS_SECTOR_SIZE, atlasBiome, atlasRiverPath, atlasRiverX, atlasRoadPath, atlasRoadY, landscapeFeatures, landscapeSectors } from '../../data/worldLandscape';
import { t, useLanguage } from '../../i18n';

interface AtlasProps {
  originX: number; originY: number; cell: number; home: { x: number; y: number }; estates: WorldEstate[];
  occupiedEstates?: WorldEstate[]; occupiedVenues?: VenuePosition[]; venues: VenuePosition[]; bounds: WorldBounds;
  dark: boolean; routes?: boolean; detailed?: boolean; occupiedSites?: readonly { x: number; y: number }[];
}

export const WorldAtlas = memo(function WorldAtlas({ originX, originY, cell, bounds, estates, occupiedEstates = estates,
  venues, occupiedVenues = venues, detailed = true, ...styleProps }: AtlasProps) {
  const minX = Math.floor(bounds.min_x / ATLAS_SECTOR_SIZE), minY = Math.floor(bounds.min_y / ATLAS_SECTOR_SIZE);
  const maxX = Math.floor(bounds.max_x / ATLAS_SECTOR_SIZE), maxY = Math.floor(bounds.max_y / ATLAS_SECTOR_SIZE);
  const sectors = useMemo(() => ({
    min_x: minX * ATLAS_SECTOR_SIZE, min_y: minY * ATLAS_SECTOR_SIZE,
    max_x: (maxX + 1) * ATLAS_SECTOR_SIZE - 1, max_y: (maxY + 1) * ATLAS_SECTOR_SIZE - 1,
  }), [minX, minY, maxX, maxY]);
  return <G pointerEvents="none" transform={`translate(${originX},${originY}) scale(${cell / 72})`}>
    <AtlasScenery {...styleProps} bounds={sectors} venues={venues} occupiedEstates={occupiedEstates} occupiedVenues={occupiedVenues} detailed={detailed} />
  </G>;
});

const AtlasScenery = memo(function AtlasScenery({ home, occupiedEstates, venues, occupiedVenues, occupiedSites, bounds, dark,
  routes = true, detailed }: Omit<AtlasProps, 'originX' | 'originY' | 'cell' | 'estates'> & {
    occupiedEstates: WorldEstate[]; occupiedVenues: VenuePosition[]; detailed: boolean;
  }) {
  const originX = 0, originY = 0, cell = 72;
  const scale = cell / 72;
  const id = `atlas-${useId().replace(/:/g, '')}`;
  const minX = Math.floor(bounds.min_x / ATLAS_SECTOR_SIZE), minY = Math.floor(bounds.min_y / ATLAS_SECTOR_SIZE);
  const maxX = Math.floor(bounds.max_x / ATLAS_SECTOR_SIZE), maxY = Math.floor(bounds.max_y / ATLAS_SECTOR_SIZE);
  const sectors = useMemo(() => landscapeSectors({ min_x: minX * ATLAS_SECTOR_SIZE, min_y: minY * ATLAS_SECTOR_SIZE, max_x: maxX * ATLAS_SECTOR_SIZE, max_y: maxY * ATLAS_SECTOR_SIZE })
    .map(sector => ({ ...sector, roadPath: atlasRoadPath(sector.x, sector.y),
      features: landscapeFeatures(sector).sort((a, b) => a.y - b.y) })),
    [minX, minY, maxX, maxY]);
  // Spatial occupancy avoids scanning thousands of players for every decorative tree.
  const occupied = useMemo(() => {
    const cells = new Map<string, { x: number; y: number;radius:number }[]>();
    for (const point of [...occupiedEstates, ...occupiedVenues, ...(occupiedSites??[])]) {
      const key = `${Math.floor(point.x)}:${Math.floor(point.y)}`;
      const bucket = cells.get(key) ?? [];
      bucket.push({...point,radius:'player_code' in point?1.55:1.25}); cells.set(key, bucket);
    }
    return (x: number, y: number) => {
      for (let cy = Math.floor(y - 1.6); cy <= Math.floor(y + 1.6); cy++) {
        for (let cx = Math.floor(x - 1.6); cx <= Math.floor(x + 1.6); cx++) {
          if (cells.get(`${cx}:${cy}`)?.some(point => (point.x - x) ** 2 + (point.y - y) ** 2 < point.radius ** 2)) return true;
        }
      }
      return false;
    };
  }, [occupiedEstates, occupiedVenues, occupiedSites]);
  const transform = (x: number, y: number) => `translate(${originX + x * cell},${originY + y * cell}) scale(${scale})`;
  const paper = dark ? '#D7CFAD' : '#F5EAD0', wood = dark ? '#40594D' : '#657054';
  const forest = dark ? '#3C6C61' : '#48785A', sage = dark ? '#6E937B' : '#86A96A';
  const shadow = dark ? '#152F32' : '#487353';
  const road = dark ? '#7C8073' : '#878E77', roadEdge = dark ? '#484E42' : '#BBAC88';
  const rows = [...new Set(sectors.map(sector => sector.y))];
  return <G pointerEvents="none">
    <Defs>
      <LinearGradient id={`${id}-hill`} x1="0%" y1="0%" x2="85%" y2="100%">
        <Stop offset="0" stopColor={dark ? '#708979' : '#CBD6A5'} /><Stop offset="1" stopColor={dark ? '#365951' : '#91AD79'} />
      </LinearGradient>
      <LinearGradient id={`${id}-water`} gradientUnits="userSpaceOnUse" x1={-65} y1={0} x2={65} y2={0}>
        <Stop offset="0" stopColor={dark ? '#315F70' : '#377B88'} /><Stop offset={.55} stopColor={dark ? '#40848B' : '#60AFAB'} /><Stop offset="1" stopColor={dark ? '#365F70' : '#438C97'} />
      </LinearGradient>
      <RadialGradient id={`${id}-desert`}><Stop offset="0" stopColor={dark ? '#AC8854' : '#DDC080'} stopOpacity={.94}/><Stop offset={0.62} stopColor={dark ? '#AC8854' : '#DDC080'} stopOpacity={.68}/><Stop offset="1" stopColor={dark ? '#AC8854' : '#DDC080'} stopOpacity={0}/></RadialGradient>
      <RadialGradient id={`${id}-lake-country`}><Stop offset="0" stopColor={dark ? '#548A7B' : '#9AC6A3'} stopOpacity={.72}/><Stop offset={0.65} stopColor={dark ? '#548A7B' : '#9AC6A3'} stopOpacity={.46}/><Stop offset="1" stopColor={dark ? '#548A7B' : '#9AC6A3'} stopOpacity={0}/></RadialGradient>
      <G id={`${id}-pine`}>
        <Path d="M-24 11Q2 4 29 10L37 16L11 22L-22 16Z" fill={shadow} opacity={.22}/>
        <Path d="M0 12V-6M-15 12V2M13 10V-3" stroke={wood} strokeWidth={2.5}/>
        <Path d="M-24 4L-15-18L-6 4ZM4 0L13-23L23 0Z" fill={sage} stroke={forest} strokeWidth={1.4}/>
        <Path d="M-15 0L0-37L16 0L2 6Z" fill={forest}/>
        <Path d="M0-37L0 4L-15 0Z" fill={sage}/>
        <Path d="M-12-8L0-6L11-11M-7-17L0-15L8-18" fill="none" stroke={paper} strokeWidth={1.4} opacity={.46}/>
      </G>
      <G id={`${id}-leaf`}>
        <Path d="M-27 13Q-7 5 34 10Q28 20-12 21Z" fill={shadow} opacity={.23}/>
        <Path d="M-8 14V-14M8 13V-7" stroke={wood} strokeWidth={3}/>
        <Path d="M-25-4Q-32-15-23-23Q-24-34-11-34Q-3-44 7-32Q18-23 10-12Q6 1-9 2Q-18 2-25-4Z" fill={sage} stroke={forest} strokeWidth={1.5}/>
        <Path d="M0-3Q-9-17 4-23Q7-32 16-26Q30-25 27-13Q32-2 17 3Q5 6 0-3Z" fill={forest}/>
        <Path d="M-22-19q2-9 9-8m-5 14q2-6 7-7M7-16q5-5 9-4" fill="none" stroke={paper} opacity={.66} strokeWidth={2} strokeLinecap="round"/>
      </G>
      <G id={`${id}-ridge`}>
        <Path d="M-53 17L-34-10L-22-4L0-43L16-26L22-30L50 15L13 29L-29 26Z" fill={dark?'#879385':'#C5BA99'} stroke={wood} strokeWidth={1.6}/>
        <Path d="M0-43L-4-17L4-10L-3 8L13 29L50 15L22-30L16-26Z" fill={dark?'#576F67':'#9AAB96'}/>
        <Path d="M-44 15l11-12m-3 14 12-13m-2 16 10-13M7-19l9 16m-11-5 12 20m4-26 9 15m-1-4 9 13" fill="none" stroke={wood} strokeWidth={1.3} opacity={.82}/>
        <Path d="M-15-18L0-43L16-26L6-27L0-21L-2-29Z" fill={paper}/>
      </G>
      <G id={`${id}-hamlet`}>
        <Path d="M-29 9L-4-5L29 9L4 23Z" fill={shadow} opacity={.27}/>
        <Path d="M-24-12L-6-3V14L-24 6Z" fill={paper}/><Path d="M-6-3L13-13V4L-6 14Z" fill="#B6AB90"/>
        <Path d="M-26-13L-8-23L15-13L-6-2Z" fill="#B77661" stroke={wood} strokeWidth={1.4}/>
        <Path d="M-19-5l8 4m8 0l10-5" stroke="#648986" strokeWidth={3}/>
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
    {ATLAS_REGIONS.filter(region => region.x + region.rx >= bounds.min_x && region.x - region.rx <= bounds.max_x
      && region.y + region.ry >= bounds.min_y && region.y - region.ry <= bounds.max_y).map(region =>
      <Ellipse key={region.id} testID={`atlas-region-${region.id}`} cx={originX + region.x * cell} cy={originY + region.y * cell}
        rx={region.rx * cell} ry={region.ry * cell} fill={`url(#${id}-${region.kind === 'desert' ? 'desert' : 'lake-country'})`} />)}
    {sectors.map(sector => <G key={`land-${sector.x}-${sector.y}`} transform={transform(sector.x, sector.y)}>
      {atlasBiome(sector.x + 4, sector.y + 4) !== 'desert' && <Path d="M52 475C126 430 148 340 228 318S356 244 382 164S461 82 517 96"
        stroke={dark ? '#B2AD86' : '#EFE2B8'} strokeWidth={5} strokeLinecap="round" strokeDasharray="7 13" fill="none" opacity={.55} />}
      <G transform={`translate(288,288) rotate(${sector.seed % 360}) translate(-288,-288)`}>
        <Path d="M-28 170C-34 42 122-17 257 58C383 7 565 61 581 180C638 300 499 341 519 448C448 577 296 520 175 565C34 527-29 421 45 318C-36 277 1 220-28 170Z"
          fill={`url(#${id}-hill)`} opacity={atlasBiome(sector.x + 4, sector.y + 4) === 'desert' ? .11 : sector.terrain === 'plains' ? .48 : .32} />
        {detailed && <Path d="M25 226C4 137 101 58 184 78S285 160 354 136S476 151 516 234
          M54 226C35 157 110 83 183 102S283 181 355 158S451 160 490 230
          M85 223C72 164 129 113 183 131S268 199 331 186
          M121 219C111 182 150 144 184 159S238 201 261 207"
          stroke={wood} strokeWidth={1.25} fill="none" opacity={dark ? .32 : .24}/>}
      </G>
      {sector.terrain === 'highlands' && <Path d="M68 66L153 18L300 93L371 40L514 140L479 210L314 175L222 231L94 187Z" fill={dark ? '#6F8174' : '#AABDA0'} opacity={.35} />}
      <Path d={sector.roadPath} stroke={roadEdge} strokeWidth={18} fill="none" />
      <Path d={atlasRoadPath(sector.x, sector.y)} stroke={road} strokeWidth={12} fill="none" />
      <Path d={atlasRoadPath(sector.x, sector.y)} stroke={paper} strokeWidth={1.2} fill="none" strokeDasharray="8 13" opacity={.9} />
    </G>)}
    {ATLAS_RIVERS.filter(x => x >= bounds.min_x - 2 && x <= bounds.max_x + 2).map(x => {
      const start = rows[0] ?? 0, length = (rows.at(-1) ?? start) + 8 - start;
      const path = atlasRiverPath(x, start, length);
      return <G key={`river-${x}`} transform={transform(x, start)}>
        <Path d={path} fill="none" stroke={dark ? '#314E44' : '#80A278'} strokeWidth={75} opacity={.7} />
        <Path d={path} fill="none" stroke={dark ? '#91917A' : '#D2C6A1'} strokeWidth={62} />
        <Path d={path} fill="none" stroke={dark ? '#4F817A' : '#78BAB2'} strokeWidth={51} />
        <Path d={path} fill="none" stroke={`url(#${id}-water)`} strokeWidth={42} />
        <Path d={path} fill="none" stroke={dark ? '#97C1BF' : '#C1E3D9'} opacity={.65} strokeWidth={1.5} strokeDasharray="16 37 4 49" />
        {detailed && Array.from({length:Math.ceil(length/4)},(_,index)=>start+index*4+1).map(row=>{
          if(occupied(atlasRiverX(x,row)+.6,row))return null;
          return <G key={`shore-${row}`} transform={`translate(${(atlasRiverX(x,row)-x)*72},${(row-start)*72})`}>
            <Path d="M23 6L44-3L53 2L32 13Z" fill="#BCAA7D" stroke="#6E8B78" strokeWidth={1}/>
            <Path d="M28 5L36 9M34 2L42 6M40-1L48 3M32 13V19M50 4V10" stroke="#806D51" strokeWidth={1.4}/>
            {row%3===0?<><Path d="M-7 7L7 1L9 10L0 16Z" fill="#E8DBB0" stroke="#3F7C82" strokeWidth={1}/><Path d="M0 8V-12L10 3Z" fill="#F3E5B5"/><Line x1={0} y1={10} x2={0} y2={-14} stroke="#65847C" strokeWidth={1.5}/></>:<Path d="M-27-6l-3-11m4 12l4-12M31-8l-2-12m3 13l5-9" fill="none" stroke={dark?'#9AA776':'#649257'} strokeWidth={2}/>}
          </G>;
        })}
        {rows.map(row => {
          let bridgeY = atlasRoadY(x, row);
          for (let i = 0; i < 3; i++) bridgeY = atlasRoadY(atlasRiverX(x, bridgeY), row);
          const bridgeX = atlasRiverX(x, bridgeY), slope = (atlasRoadY(bridgeX + .02, row) - atlasRoadY(bridgeX - .02, row)) / .04;
          return <G key={row} transform={`translate(${(bridgeX - x) * 72},${(bridgeY - start) * 72}) rotate(${Math.atan(slope) * 180 / Math.PI})`}>
          <Path d="M-45 3H45V11H-45Z" fill={shadow} opacity={.36}/>
          <Path d="M-45-6H45V6H-45Z" fill={road} stroke={wood} strokeWidth={1.6}/>
          <Path d="M-41 2Q-28-1-21-23Q0-1 21-23Q28-1 41 2" fill="none" stroke={dark?'#D2A584':'#A56451'} strokeWidth={2.4}/>
          <Path d="M-21 8V-25M21 8V-25M-12-13V0M-5-10V0M5-10V0M12-13V0" fill="none" stroke={wood} strokeWidth={1.75}/>
          <Path d="M-24-25H-18M18-25H24M-40 5H40" stroke={paper} strokeWidth={2}/>
        </G>;
        })}
      </G>;
    })}
    {routes && venues.map(v => <G key={v.id}>
      <Path d={`M${originX + home.x * cell} ${originY + home.y * cell} Q${originX + v.x * cell} ${originY + home.y * cell} ${originX + v.x * cell} ${originY + v.y * cell}`}
        stroke={dark ? '#2E493E' : '#6C9665'} strokeWidth={9 * scale} fill="none" opacity={.32} />
      <Path d={`M${originX + home.x * cell} ${originY + home.y * cell} Q${originX + v.x * cell} ${originY + home.y * cell} ${originX + v.x * cell} ${originY + v.y * cell}`}
        stroke={paper} strokeWidth={3 * scale} strokeDasharray={`${9*scale} ${6*scale}`} fill="none" opacity={.95} />
    </G>)}
    {sectors.map(sector => <G key={`features-${sector.x}-${sector.y}`} transform={transform(sector.x, sector.y)}>
      <AtlasSectorFeatures sector={sector} occupied={occupied} dark={dark} id={id} detailed={detailed} />
    </G>)}
  </G>;
});

const AtlasSectorFeatures = memo(function AtlasSectorFeatures({ sector, occupied, dark, id, detailed }: {
  sector: { x: number; y: number; features: ReturnType<typeof landscapeFeatures> };
  occupied: (x: number, y: number) => boolean; dark: boolean; id: string; detailed: boolean;
}) {
  return <G>{sector.features.map((point, index) => {
        if (!detailed && index % 2 === 1 && (point.kind === 'grove' || point.kind === 'field')) return null;
        if (occupied(sector.x + point.x, sector.y + point.y)) return null;
        return <G key={index} transform={`translate(${point.x * 72},${point.y * 72}) scale(${point.size})`}>
          {point.kind === 'dunes' ? <G>
            <Path d="M-47 12Q-30-9-10-3Q6-25 34-9Q45-5 49 8Q24 20-5 16Q-28 22-47 12Z" fill={dark?'#B29161':'#E8CC90'} opacity={.92}/>
            <Path d="M-39 9Q-21-2-5 2M-4 5Q12-12 33-5M-30 15Q-12 20 7 14" fill="none" stroke={dark?'#D0AF79':'#F5E1B1'} strokeWidth={2} strokeLinecap="round"/>
            <Path d="M26 16l3-7m-1 7l5-5" stroke={dark?'#697B59':'#9B9D68'} strokeWidth={2} fill="none"/>
          </G> : point.kind === 'desert_rocks' ? <G>
            <Ellipse cx={5} cy={13} rx={38} ry={9} fill="#6D5940" opacity={.18}/>
            <Path d="M-35 8L-23-12L-8-14L0 0L13-17L27-13L38 8L15 18L-7 13L-22 17Z" fill={dark?'#8E7960':'#B99B70'} stroke={dark?'#716A55':'#967E59'} strokeWidth={2}/>
            <Path d="M-23-12L-14 2L-8-14M13-17L20 1L27-13" fill="none" stroke={dark?'#B9A078':'#D9C094'} strokeWidth={2}/>
          </G> : point.kind === 'pond' ? <G>
            <Path d="M-49-13C-32-40 8-37 28-23C62-16 57 12 30 19C8 40-30 24-45 12C-63 8-62-6-49-13Z" fill={dark ? '#8C967A' : '#CAD4AB'} stroke={dark ? '#314F43' : '#7BA26C'} strokeWidth={4} />
            <Path d="M-42-12C-25-32 8-28 24-18C50-14 48 7 25 12C6 29-24 20-39 8C-51 5-52-4-42-12Z" fill={`url(#${id}-water)`} />
            <Path d="M-27-8Q-13-15 0-10M9 8Q24 2 35 5" stroke="#BFDFD6" opacity={.8} strokeWidth={2} fill="none" />
            <Path d="M-39 14l-3-14m4 14l5-11M27-20l-2-12m3 13l5-8" stroke={dark ? '#8DA268' : '#5C8F53'} strokeWidth={3} fill="none" />
          </G> : point.kind === 'field' ? <G><Path d="M-36-7L3-25L40-7L1 13Z" fill={dark ? '#727A51' : '#B4BD78'} stroke={dark ? '#4D674B' : '#8BA06B'} strokeWidth={2} />
            {[-24, -12, 0, 12, 24].map(px => <Path key={px} d={`M${px} ${-7 - px * .47}l32 15`} stroke={dark ? '#8A9365' : '#D2D293'} strokeWidth={2} />)}
            <Use href={`#${id}-leaf`} x={-36} y={-8} /></G>
            : point.kind === 'ridge' ? <><Use href={`#${id}-ridge`} x={-16} y={-12} /><G transform="translate(28,18) scale(.65)"><Use href={`#${id}-ridge`} /></G><G transform="translate(-42,16) scale(.6)"><Use href={`#${id}-pine`} /></G>{index%5===0&&<G transform="translate(-24,22) scale(.6)"><Use href={`#${id}-ruins`}/></G>}</>
              : point.kind === 'hamlet' ? <><G transform="scale(.52)"><Use href={`#${id}-${index%3===0?'mill':'hamlet'}`} /></G><G transform="translate(24,12) scale(.42)"><Use href={`#${id}-leaf`} /></G></>
                : !detailed ? <Use href={`#${id}-${index % 2 ? 'leaf' : 'pine'}`} />
                : <><G transform="translate(-19,-12) scale(.85)"><Use href={`#${id}-${index % 3 ? 'pine' : 'leaf'}`} /></G><Use href={`#${id}-${index % 2 ? 'leaf' : 'pine'}`} x={17} y={9} /><G transform="translate(-13,28) scale(.65)"><Use href={`#${id}-pine`} /></G></>}
        </G>;
      })}</G>;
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
