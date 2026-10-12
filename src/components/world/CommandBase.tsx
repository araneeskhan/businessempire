import React, { memo } from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

export const CommandBase = memo(function CommandBase({ dark }: { dark: boolean }) {
  return <Svg width="100%" height={132} viewBox="0 0 360 190" pointerEvents="none"
    {...(Platform.OS === 'web' ? { 'aria-hidden': true } : { accessibilityElementsHidden: true })}>
    <Path d="M25 109L172 31L335 103L190 176Z" fill={dark ? '#3D6550' : '#AEC7A4'} />
    <Path d="M25 109L190 176L335 103V112L190 184L25 118Z" fill={dark ? '#294636' : '#789780'} />
    <Path d="M57 106L181 45M119 149L278 70M47 103L210 167M109 67L287 142" stroke={dark ? '#647D68' : '#D5DFC1'} strokeWidth={11} />
    <Path d="M58 105L184 42M121 149L277 72" stroke="#E1DEC2" strokeWidth={1.5} strokeDasharray="5 7" />
    <G transform="translate(173 81)"><Path d="M-38-22L0-2V43L-38 23Z" fill="#CEDAD3" /><Path d="M0-2L39-23V22L0 43Z" fill="#93ACAA" />
      <Path d="M-38-22L0-42L39-23L0-2Z" fill="#536F68" /><Path d="M-24-33L0-46L25-32L1-19Z" fill="#E6DDAB" />
      <Path d="M-25-17L-10-9V2L-25-6ZM8-9L25-18V-6L8 3Z" fill="#72A8B8" /><Path d="M-5 39V20L2 16L9 20V35Z" fill="#426A71" />
      <Line x1={1} y1={-35} x2={1} y2={-61} stroke="#DDE8DE" strokeWidth={2} /><Path d="M1-61L21-55L1-48Z" fill="#D6B464" /></G>
    <G transform="translate(90 97)"><Path d="M-25-17L0-3V22L-25 9Z" fill="#D2DCC6" /><Path d="M0-3L27-17V9L0 22Z" fill="#93ACA0" />
      <Path d="M-29-17L0-36L32-18L0 0Z" fill="#5B8260" /><Path d="M7 0L20-7V6L7 13Z" fill="#536B5F" /><Path d="M-19-10L-8-4" stroke="#8DBCCC" strokeWidth={4} /></G>
    <G transform="translate(247 105)"><Path d="M-27-15L0-1V24L-27 10Z" fill="#E0E6DD" /><Path d="M0-1L26-14V11L0 24Z" fill="#A7BDB4" />
      <Path d="M-30-15L0-32L30-16L0 0Z" fill="#A25C64" /><Path d="M-11-17H-5V-22H0V-17H6V-12H0V-7H-5V-12H-11Z" fill="#FFF4E2" /></G>
    <G transform="translate(267 59)"><Path d="M-16 3L0 12L17 3L0-6Z" fill="#B8CAB9" /><Rect x={-4} y={-30} width={8} height={37} fill="#C4D3C7" />
      <Path d="M-19-40Q-5-46 8-26Q-13-20-19-40Z" fill="#86B4BD" /><Line x1={-6} y1={-32} x2={5} y2={-41} stroke="#DDEADD" strokeWidth={2} /></G>
    <G transform="translate(148 141)"><Ellipse cy={3} rx={17} ry={7} fill="#293E32" opacity={0.3} /><Path d="M-17-8L2 2L18-6L-2-16Z" fill="#71947B" />
      <Path d="M-17-8V2L2 12L18 4V-6L2 2Z" fill="#486D56" /><Path d="M-6-15L6-8L16-12L3-20Z" fill="#89A68B" /><Path d="M10-13L23-19" stroke="#A1B19B" strokeWidth={4} />
      <Circle cx={-10} cy={2} r={3} fill="#24392F" /><Circle cx={0} cy={7} r={3} fill="#24392F" /><Circle cx={12} cy={3} r={3} fill="#24392F" /></G>
    {[{ x: 39, y: 116 }, { x: 73, y: 72 }, { x: 204, y: 39 }, { x: 306, y: 117 }].map(p => <G key={p.x} transform={`translate(${p.x},${p.y})`}>
      <Rect x={-2} y={-5} width={4} height={15} fill="#879882" /><Path d="M-10-2L0-24L10-2ZM-8-12L0-31L8-12Z" fill={dark ? '#567E58' : '#608D65'} /></G>)}
  </Svg>;
});
