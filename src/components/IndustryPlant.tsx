import React, { memo } from 'react';
import { Platform } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
export const IndustryPlant = memo(function IndustryPlant() {
  return <Svg width="100%" height={105} viewBox="0 0 260 150" pointerEvents="none"
    {...(Platform.OS === 'web' ? { 'aria-hidden': true } : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const })}>
    <Path d="M15 87L125 26L246 84L133 144Z" fill="#AFBFAC" /><Path d="M15 87V95L133 150L246 92V84L133 144Z" fill="#698878" />
    <Path d="M24 92L137 36M65 114L188 54" stroke="#D4DCDA" strokeWidth={13} />
    <G transform="translate(134 74)"><Path d="M-42-13L0 10V48L-42 25Z" fill="#B7C6C9" /><Path d="M0 10L53-18V18L0 48Z" fill="#788D9C" />
      <Path d="M-42-13L11-41L53-18L0 10Z" fill="#547487" /><Path d="M-28-12L10-33L21-27L-17-6Z" fill="#92B8C2" />
      <Path d="M-30 4L-10 15V25L-30 14Z" fill="#5B8095" /><Path d="M12 19L27 11V32L12 40Z" fill="#3D5B6F" />
      <Path d="M32 10L46 3V14L32 22Z" fill="#AACDD0" /></G>
    <G fill="#C5CCCB" stroke="#788D91" strokeWidth={1.5}><Path d="M77 60V16L85 12L93 16V67L85 72Z" /><Path d="M96 51V9L104 5L112 9V57L104 62Z" /></G>
    <Path d="M76 15L85 11L94 15L85 20ZM95 8L104 4L113 8L104 13Z" fill="#AE6B60" />
    <G transform="translate(53 99)"><Path d="M-17-7L0 2L22-10L5-19Z" fill="#D8B762" /><Path d="M-17-7V5L0 14L22 2V-10L0 2Z" fill="#A4814A" />
      <Path d="M-10-3V7M-4 0V10M7-2V9M15-6V4" stroke="#EAD6A5" strokeWidth={1.5} /></G>
    <G transform="translate(207 101)"><Path d="M-22-10L-9-3L13-15L0-22Z" fill="#CDE2D9" /><Path d="M-22-10V4L-9 11L13-1V-15L-9-3Z" fill="#6B9898" />
      <Path d="M13-15L23-9V5L13-1Z" fill="#608CA1" /><Path d="M16-11L21-8V-2L16-5Z" fill="#C0DCE0" />
      <Rect x={-16} y={7} width={5} height={6} rx={2} fill="#35545B" /><Rect x={15} y={2} width={5} height={6} rx={2} fill="#35545B" /></G>
  </Svg>;
});
