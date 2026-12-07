import React, { memo } from 'react';
import { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { LocalCampaignSite } from '../../data/localCampaignSites';
import { useLanguage, t } from '../../i18n';

/** Campaign chapters fly gold, street warlords red. Both read as "only you see this" by the dashed ring. */
const ACCENT = { campaign: '#C99A2E', warlord: '#B8443B', wild: '#4E9A57' } as const;

/**
 * A home-army target on the World map (data/localCampaignSites.ts): a war camp
 * — tent, banner, dashed ring. Decorative only; WorldMap owns the hit area.
 */
export const LocalSiteMarker = memo(function LocalSiteMarker({ site, x, y, done = false }: {
  site: LocalCampaignSite; x: number; y: number; done?: boolean;
}) {
  const language = useLanguage();
  const accent = done ? (site.kind === 'wild' ? '#D9A93A' : '#6E8C6A') : ACCENT[site.kind];
  const name = t(site.name);
  const plaqueWidth = Math.max(96, Math.min(150, Array.from(name).length * 7 + 22));
  return <G testID={`local-site-${site.id}`} transform={`translate(${x},${y}) scale(.8)`} pointerEvents="none">
    <Circle r={30} fill="none" stroke={accent} strokeWidth={2} strokeDasharray="5 5" opacity={.75} />
    <Ellipse cx={0} cy={14} rx={24} ry={7} fill="#1E2A22" opacity={.22} />
    <Path d="M-20 12L0-14L20 12Z" fill="#E9D9B4" stroke="#5B4A33" strokeWidth={1.6} strokeLinejoin="round" />
    <Path d="M-5 12L0 0L5 12Z" fill="#5B4A33" />
    <Path d="M0-14V-34" stroke="#4A3B2A" strokeWidth={2} strokeLinecap="round" />
    <Path d="M0-34L16-29L0-24Z" fill={accent} stroke="#4A3B2A" strokeWidth={1.2} strokeLinejoin="round" />
    <Rect x={-plaqueWidth / 2} y={22} width={plaqueWidth} height={20} rx={7} fill="#F4E8C6" stroke="#806D4D" strokeWidth={1.4} />
    <Rect x={-plaqueWidth / 2 + 3} y={25} width={5} height={14} rx={2.5} fill={accent} />
    <SvgText x={3} y={36} fill="#303B32" fontSize={9.5} fontWeight="800" fontFamily={language.systemFont ? undefined : 'Nunito_800ExtraBold'} textAnchor="middle">
      {Array.from(name).slice(0, 18).join('')}{Array.from(name).length > 18 ? '…' : ''}
    </SvgText>
  </G>;
});
