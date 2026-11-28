import React, { memo } from 'react';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { EXPEDITION_SITES, type SilverMine } from '../../data/armyExpedition';
import { useLanguage, t } from '../../i18n';
import { SilverMineArt } from './SilverMineArt';

const accents = { mine: '#55988D', camp: '#B45D4A', ruins: '#8E74A5', convoy: '#B58B48' } as const;

/** A compact sign belongs to the landmark and moves with the map, not the HUD. */
export const ExpeditionMarker = memo(function ExpeditionMarker({ site, x, y, occupied, lootCache = false }: {
  site: SilverMine; x: number; y: number; occupied: boolean; lootCache?: boolean;
}) {
  const language = useLanguage();
  const kind = site.site_type ?? 'mine', accent = accents[kind];
  const name = t(EXPEDITION_SITES[kind].name);
  const plaqueWidth = Math.max(104, Math.min(150, Array.from(name).length * 7 + 22));
  return <G testID={`expedition-marker-${site.id}`} transform={`translate(${x},${y}) scale(.8)`} pointerEvents="none">
    <SilverMineArt occupied={occupied} kind={kind} />
    <Rect x={-plaqueWidth/2+2} y={34} width={plaqueWidth} height={22} rx={8} fill="#273F35" opacity={.25} />
    <Rect x={-plaqueWidth/2} y={31} width={plaqueWidth} height={22} rx={8} fill="#F4E8C6" stroke="#806D4D" strokeWidth={1.5} />
    <Rect x={-plaqueWidth/2+3} y={34} width={6} height={16} rx={3} fill={accent} />
    <SvgText x={3} y={46} fill="#303B32" fontSize={10} fontWeight="800" fontFamily={language.systemFont ? undefined : 'Nunito_800ExtraBold'} textAnchor="middle">
      {Array.from(name).slice(0, 18).join('')}{Array.from(name).length > 18 ? '…' : ''}
    </SvgText>
    <Circle cx={34} cy={-30} r={13} fill="#F5E6BD" stroke="#725E40" strokeWidth={1.5} />
    <Circle cx={34} cy={-30} r={10} fill={accent} />
    <SvgText x={34} y={-26} fill="#FFFFFF" fontSize={11} fontWeight="800" textAnchor="middle">{site.level}</SvgText>
    {lootCache && !occupied && <G transform="translate(-34 -28)">
      <Circle r={11} fill="#704D29" stroke="#F7DE9D" strokeWidth={2} />
      <Path d="M-6-2Q-6-5-3-5H3Q6-5 6-2V5H-6Z" fill="#F1C16B" stroke="#402F23" strokeWidth={1} />
      <Path d="M-6-1H6M0-1V2" stroke="#634529" strokeWidth={1.4} />
    </G>}
    {occupied && <><Circle cx={-34} cy={-28} r={9} fill="#A84C3F" stroke="#F4E8C6" strokeWidth={2}/><Path d="M-38-28H-30" stroke="#FFFFFF" strokeWidth={2.5} strokeLinecap="round" /></>}
  </G>;
});
