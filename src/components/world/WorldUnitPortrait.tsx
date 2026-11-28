import React, { memo } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { TroopPortrait } from '../ui3d';
import { WORLD_UNIT_RULES, type WorldUnit } from '../../data/world';
import { useCommandPalette } from './CommandUI';
import { t, useLanguage } from '../../i18n';

export const WorldUnitPortrait = memo(function WorldUnitPortrait({ unit, size = 48 }: { unit: WorldUnit; size?: number }) {
  useLanguage();
  const palette = useCommandPalette();
  if (unit === 'infantry' || unit === 'spy' || unit === 'raider' || unit === 'warden') return <TroopPortrait troop={unit} size={size}
    material={unit === 'spy' ? 'gold' : unit === 'raider' ? 'red' : unit === 'warden' ? 'blue' : 'teal'} />;
  return <Svg width={size} height={size} viewBox="0 0 64 64" accessibilityLabel={t(WORLD_UNIT_RULES[unit].name)}>
    <Circle cx="32" cy="32" r="30" fill={palette.inset} stroke={palette.border} />
    <Ellipse cx="32" cy="51" rx="23" ry="5" fill={palette.primary} opacity="0.12" />
    <G stroke="#375448" strokeWidth="1.5" strokeLinejoin="round">
      {unit === 'armor' ? <><Rect x="10" y="38" width="44" height="12" rx="5" fill="#3E594B" /><Path d="M13 38 L21 29 H44 L52 38 Z" fill="#8BAC8D" />
        <Path d="M23 29V22L32 17L44 23V30Z" fill="#AAC59D" /><Path d="M41 24 H59 V28 H41 Z" fill="#718D71" />
        <Path d="M20 33H44" stroke="#D5DFBE" /><Circle cx="32" cy="24" r="3" fill="#617E66" />
        {[18, 27, 36, 45].map(x => <Circle key={x} cx={x} cy="44" r="3" fill="#ACB6A4" stroke="#263F33" />)}</>
        : <><Path d="M17 38 L36 29 L43 35 L24 45 Z" fill="#BEBC97" /><Path d="M33 29 L50 12 L56 18 L39 35 Z" fill="#90A59C" />
          <Path d="M27 44 L49 51 M29 43 L12 51" fill="none" strokeWidth="4" stroke="#687D70" /><Circle cx="26" cy="43" r="9" fill="#425E52" />
          <Circle cx="26" cy="43" r="4" fill="#B8C6B4" /><Path d="M46 17L52 22" stroke="#D3DCD0" strokeWidth="3" /></>}
    </G>
  </Svg>;
});
