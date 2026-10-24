import React, { memo } from 'react';
import { Ellipse, G, Line, Path, Rect } from 'react-native-svg';
import type { EstateArchitecture } from '../../data/worldMap';

const FLOORS = [-37, -28, -19, -10, -1];
export const EstateArt = memo(function EstateArt({ architecture, accent, compact = false }: {
  architecture: EstateArchitecture; accent: string; compact?: boolean;
}) {
  const glass = '#83C6D3', wall = '#F1EBDD', shade = '#B4C6C2';
  return <G>
    <Ellipse cx={10} cy={24} rx={39} ry={15} fill="#173B35" opacity={.22} />
    <Path d="M-34 13L0 31L35 13L0-5Z" fill="#D3DCC0" />
    <Path d="M-34 13L0 31L35 13V18L0 36L-34 18Z" fill="#8A9A85" />
    <Ellipse cy={18} rx={30} ry={11} fill="#315A54" opacity={0.18} />
    {!compact && <><Path d="M-29 12L0 27L30 12M-20 8L7 23M-9 2L18 17" stroke="#EEF0D8" strokeWidth={1} opacity={.7} fill="none" />
      <Path d="M-31 2L-23-2L-16 2L-23 6ZM21 2L29-2L35 1L28 5Z" fill="#709967" /></>}
    {!compact && <><Path d="M-37 5L0-15L38 5V13L0-6L-37 13Z" fill="#AFB8A2" stroke="#637868" strokeWidth={1} />
      <Path d="M-35 4V-6H-28V0M29 1V-7H36V5" fill="none" stroke="#DBDFC6" strokeWidth={6} /></>}
    {architecture === 'tower' || architecture === 'campus' ? <>
      <Path d="M-22-50L1-61L24-49L1-37Z" fill={architecture === 'campus' ? '#D8E9DE' : '#E3D39B'} />
      <Path d="M-22-50L1-37V23L-22 11Z" fill={glass} /><Path d="M1-37L24-49V11L1 23Z" fill="#467F98" />
      <Path d="M-19-47L-14-44V11L-19 8ZM5-37L8-39V18L5 20Z" fill="#D0F0EB" opacity={.35} />
      {!compact && <Path d="M-15-51L1-58L17-50L1-42Z" fill="#76959A" stroke="#F4EDCE" strokeWidth={1.5} />}
      {(!compact ? FLOORS : [-28, -10]).map(y => <Path key={y} d={`M-17 ${y}L-4 ${y + 7}M6 ${y + 8}L19 ${y + 1}`} stroke="#E3F3E9" strokeWidth={3} />)}
      <Path d="M-28 9L-5 20L-5 30L-28 18Z" fill={wall} /><Path d="M-28 9L-7-1L14 10L-5 20Z" fill={accent} />
      {architecture === 'campus' && <><Ellipse cx={21} cy={8} rx={13} ry={8} fill="#DCEDF1" /><Path d="M8 8A13 13 0 0 1 34 8Z" fill="#6AADBA" /></>}
    </> : architecture === 'resort' ? <>
      <Path d="M-27-17L0-3V23L-27 9Z" fill={wall} /><Path d="M0-3L27-17V9L0 23Z" fill={shade} />
      <Path d="M-32-18L0-34L32-18L0-2Z" fill={accent} /><Path d="M-18-17V-37L0-46L18-37V-17L0-8Z" fill={wall} />
      <Path d="M0-34L32-18L0-2Z" fill="#183E3A" opacity={.24} />
      <Path d="M-22-38L0-50L22-38L0-26Z" fill={accent} />
      <Path d="M-19-10L-13-7V1L-19-2ZM10-7L16-10V-2L10 1Z" fill={glass} />
      <Ellipse cx={-22} cy={19} rx={11} ry={5} fill="#67C2CA" /><Path d="M-4 20V7L0 5L5 8V18Z" fill="#608189" />
    </> : architecture === 'industrial' ? <>
      <Path d="M-30-13L0 3V24L-30 9Z" fill={wall} /><Path d="M0 3L31-13V9L0 24Z" fill={shade} />
      <Path d="M-30-13L-9-25L20-9L0 3Z" fill={accent} /><Path d="M-9-25L3-32L31-13L20-9Z" fill="#5A7F89" />
      <Path d="M-23-13L-9-20L11-10M-17-9L-4-15L17-6" stroke="#C9DFD3" strokeWidth={1} opacity={.65} fill="none" />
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
      <Path d="M0-31L28-18L0-3Z" fill="#173E37" opacity={.23} />
      <Path d="M-15-32L0-40L16-31L1-23Z" fill="#E6DBAD" /><Path d="M-15-32L1-23V3L-15-5Z" fill={glass} /><Path d="M1-23L16-31V-5L1 3Z" fill="#568BA0" />
      <Path d="M-10-21L-3-17M-10-12L-3-8M5-17L12-21M5-8L12-12" stroke="#DDF0E9" strokeWidth={3} />
      <Path d="M-21-10L-15-7V0L-21-3ZM-12-5L-6-2V5L-12 2ZM7-2L14-6V2L7 6Z" fill={glass} />
      <Path d="M-4 20V10L1 7L6 10V18Z" fill="#53798B" />
      {!compact && <><Rect x={-29} y={15} width={9} height={4} fill={accent} /><Rect x={21} y={13} width={9} height={4} fill={accent} /></>}
    </>}
    {!compact && <><Path d="M-37 13L0 31L38 13V24L0 43L-37 24Z" fill="#B9C5AD" stroke="#657D6C" strokeWidth={1} />
      <Path d="M0 31L38 13V24L0 43Z" fill="#8EA58E" />
      <Path d="M-35 19L-1 36M7 34L34 20M-26 18V23M-14 24V29M13 33V38M26 26V31" stroke="#6B8676" strokeWidth={.8} opacity={.65} fill="none" />
      <Path d="M-34 13V6H-28V16M-21 19V12H-15V22M16 23V16H22V20M30 16V9H36V13" stroke="#E5E6CD" strokeWidth={4} fill="none" />
      <Path d="M-5 40V31Q0 23 6 31V40" fill="#46675D" /><Path d="M-5 44L1 47L8 43L1 40Z" fill="#E8D69F" /></>}
  </G>;
});
