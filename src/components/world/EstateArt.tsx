import React, { memo } from 'react';
import { Ellipse, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { EstateArchitecture } from '../../data/worldMap';

const FLOORS = [-37, -28, -19, -10, -1];
export const EstateArt = memo(function EstateArt({ architecture, accent, compact = false }: {
  architecture: EstateArchitecture; accent: string; compact?: boolean;
}) {
  const glass = '#83C6D3', wall = '#F1EBDD', shade = '#B4C6C2';
  return <G>
    <Path d="M-34 13L0 31L35 13L0-5Z" fill="#D3DCC0" />
    <Path d="M-34 13L0 31L35 13V18L0 36L-34 18Z" fill="#8A9A85" />
    <Ellipse cy={18} rx={30} ry={11} fill="#315A54" opacity={0.18} />
    {architecture === 'tower' || architecture === 'campus' ? <>
      <Path d="M-22-50L1-61L24-49L1-37Z" fill={architecture === 'campus' ? '#D8E9DE' : '#E3D39B'} />
      <Path d="M-22-50L1-37V23L-22 11Z" fill={glass} /><Path d="M1-37L24-49V11L1 23Z" fill="#467F98" />
      {(!compact ? FLOORS : [-28, -10]).map(y => <Path key={y} d={`M-17 ${y}L-4 ${y + 7}M6 ${y + 8}L19 ${y + 1}`} stroke="#E3F3E9" strokeWidth={3} />)}
      <Path d="M-28 9L-5 20L-5 30L-28 18Z" fill={wall} /><Path d="M-28 9L-7-1L14 10L-5 20Z" fill={accent} />
      {architecture === 'campus' && <><Ellipse cx={21} cy={8} rx={13} ry={8} fill="#DCEDF1" /><Path d="M8 8A13 13 0 0 1 34 8Z" fill="#6AADBA" /></>}
    </> : architecture === 'resort' ? <>
      <Path d="M-27-17L0-3V23L-27 9Z" fill={wall} /><Path d="M0-3L27-17V9L0 23Z" fill={shade} />
      <Path d="M-32-18L0-34L32-18L0-2Z" fill={accent} /><Path d="M-18-17V-37L0-46L18-37V-17L0-8Z" fill={wall} />
      <Path d="M-22-38L0-50L22-38L0-26Z" fill={accent} />
      <Path d="M-19-10L-13-7V1L-19-2ZM10-7L16-10V-2L10 1Z" fill={glass} />
      <Ellipse cx={-22} cy={19} rx={11} ry={5} fill="#67C2CA" /><Path d="M-4 20V7L0 5L5 8V18Z" fill="#608189" />
    </> : architecture === 'industrial' ? <>
      <Path d="M-30-13L0 3V24L-30 9Z" fill={wall} /><Path d="M0 3L31-13V9L0 24Z" fill={shade} />
      <Path d="M-30-13L-9-25L20-9L0 3Z" fill={accent} /><Path d="M-9-25L3-32L31-13L20-9Z" fill="#5A7F89" />
      <Rect x={-23} y={-46} width={8} height={29} fill="#8FA4A6" /><Rect x={-23} y={-46} width={8} height={7} fill={accent} />
      <Path d="M8 4L21-3V9L8 16Z" fill="#547E89" /><Path d="M-25-5L-7 4" stroke={glass} strokeWidth={4} />
    </> : architecture === 'harbor' ? <>
      <Path d="M-28 11L4 29L33 14L1-4Z" fill="#D7BD89" /><Path d="M-27-22L-3-9V11L-27-2Z" fill={wall} />
      <Path d="M-3-9L16-19V2L-3 11Z" fill={shade} /><Path d="M-30-23L-8-36L20-20L-3-8Z" fill={accent} />
      <Path d="M2 22L28 9L23 21L9 28Z" fill="#F8F1DF" /><Path d="M14 17V-11L27 8Z" fill="#ECCF82" /><Line x1={14} y1={18} x2={14} y2={-16} stroke="#507E8E" strokeWidth={2} />
    </> : architecture === 'orbital' ? <>
      <Path d="M-27 6L0 20L27 6V14L0 28L-27 14Z" fill={shade} /><Ellipse cy={-5} rx={25} ry={15} fill="#F0EDDC" />
      <Path d="M-25-5A25 30 0 0 1 25-5Z" fill="#A8D3D9" /><Ellipse cy={-5} rx={13} ry={8} fill={accent} />
      <Path d="M-30-10L-12-20L-12-11L-30-1ZM13-20L32-10V-1L13-11Z" fill="#437B9E" />
      <Line x1={0} y1={-35} x2={0} y2={-51} stroke="#D9E9E2" strokeWidth={3} />
    </> : <>
      <Path d="M-27-17L0-3V23L-27 9Z" fill={wall} /><Path d="M0-3L28-18V9L0 23Z" fill={shade} />
      <Path d="M-27-17L0-31L28-18L0-3Z" fill={accent} />
      <Path d="M-15-32L0-40L16-31L1-23Z" fill="#E6DBAD" /><Path d="M-15-32L1-23V3L-15-5Z" fill={glass} /><Path d="M1-23L16-31V-5L1 3Z" fill="#568BA0" />
      <Path d="M-10-21L-3-17M-10-12L-3-8M5-17L12-21M5-8L12-12" stroke="#DDF0E9" strokeWidth={3} />
      <Path d="M-21-10L-15-7V0L-21-3ZM-12-5L-6-2V5L-12 2ZM7-2L14-6V2L7 6Z" fill={glass} />
      <Path d="M-4 20V10L1 7L6 10V18Z" fill="#53798B" />
      {!compact && <><Rect x={-29} y={15} width={9} height={4} fill={accent} /><Rect x={21} y={13} width={9} height={4} fill={accent} /></>}
    </>}
    {!compact && <SvgText x={0} y={32} fontSize={5} textAnchor="middle" fill="#405F65" fontWeight="700">EMPIRE HQ</SvgText>}
  </G>;
});
