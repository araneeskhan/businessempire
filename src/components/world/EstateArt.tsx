import React, { memo } from 'react';
import { Circle, Ellipse, G, Path } from 'react-native-svg';
import type { EstateArchitecture } from '../../data/worldMap';

const ivory = '#F4E5C4', sand = '#CCB899', teal = '#437D80', glass = '#92BDC0', brass = '#D6A95F', ink = '#374F52';

/** Isometric masonry courses projected around the front corner, shared by map and player portraits. */
function Course({ x=0, y=0, left, right=left, height, face, side, cap }: {
  x?: number; y?: number; left:number; right?:number; height:number; face:string; side:string; cap:string;
}) {
  const a=left*.46, b=right*.46;
  return <G transform={`translate(${x},${y})`}>
    <Path d={`M0 0L${-left} ${-a}v${-height}L0 ${-height}Z`} fill={face}/>
    <Path d={`M0 0L${right} ${-b}v${-height}L0 ${-height}Z`} fill={side}/>
    <Path d={`M0 ${-height}l${-left} ${-a} ${right} ${-b} ${left} ${a}Z`} fill={cap}/>
  </G>;
}

export const EstateArt = memo(function EstateArt({architecture,accent,compact=false,mapLandmark=false}:{
  architecture:EstateArchitecture; accent:string; compact?:boolean; mapLandmark?:boolean;
}) {
  return <G>
    <Ellipse cx={5} cy={19} rx={34} ry={12} fill="#244441" opacity={.2}/>
    <Course y={27} left={34} height={5} face="#AE9978" side="#897D69" cap="#E4D8B7"/>
    {mapLandmark && <>
      <Path d="M-32 6L0 22L32 6M-29 10L0 24L29 10" fill="none" stroke="#F4E7C6" strokeWidth={1.5}/>
      <Path d="M-30 7L-21 2L-14 6L-23 10Z M16 8L23 4L31 8L24 13Z" fill="#779865" />
      <Path d="M-27 9L-27 2M25 10V3" stroke="#6D5C40" strokeWidth={1.3}/>
      <Circle cx={-27} cy={0} r={4} fill="#557D58"/><Circle cx={25} cy={2} r={4} fill="#557D58"/>
    </>}
    {!compact && <Path d="M-27 9L0 22L27 9M-27 6L0 19L27 6" fill="none" stroke="#BFAE8A" strokeWidth={1}/>}
    {architecture==='headquarters' && <>
      <Course y={18} left={26} height={19} face={ivory} side={sand} cap={teal}/>
      <Course y={-1} left={16} height={27} face={ivory} side="#B2AE95" cap={brass}/>
      <Course y={-28} left={9} height={13} face={teal} side={ink} cap={ivory}/>
      <Circle cx={-4} cy={-36} r={3} fill={brass}/><Path d="M0-49V-61" stroke={ink} strokeWidth={2}/>
      <Path d="M-9-28V-9M-5-25V-6M5-24V-6" stroke="#BB9457" strokeWidth={2}/>
      {mapLandmark && <>
        <Path d="M-23-9L-17-6V3L-23 0Z M-14-5L-9-2V7L-14 4Z M11-1L18-4V4L11 8Z" fill={teal} />
        <Path d="M-14 0L-3 5L8 0L2-5L-9-6Z" fill={brass} />
        <Path d="M-11 1V11L-3 15V5Z M-3 5L5 2V12L-3 15Z" fill={ivory} stroke={sand} strokeWidth={.65} />
        <Path d="M-8 6L-6 8V12L-8 11Z" fill={ink} />
        <Path d="M-8-39L0-46L10-39L0-34Z" fill={ivory} />
      </>}
    </>}
    {architecture==='tower' && <>
      <Course y={19} left={25} height={13} face={ivory} side={sand} cap={brass}/>
      <Course y={5} left={17} height={42} face={glass} side={teal} cap={ivory}/>
      <Course y={-37} left={10} height={10} face={teal} side={ink} cap={brass}/>
      <Path d="M-13-40V-2M-7-38V1M6-38V1M12-42V-2" stroke={ivory} strokeWidth={1.7}/>
      <Path d="M0-56V-63" stroke={brass} strokeWidth={2}/>
    </>}
    {architecture==='resort' && <>
      <Course x={-6} y={14} left={22} right={17} height={37} face="#CD836D" side="#9F6055" cap={ivory}/>
      {[-15,-4,7].map(y=><Course key={y} x={-6} y={y} left={24} right={18} height={3} face={ivory} side={sand} cap="#F5DCBC"/>)}
      <Course x={14} y={15} left={10} right={13} height={19} face={ivory} side={sand} cap={teal}/>
      <Ellipse cx={12} cy={15} rx={9} ry={4} fill={glass}/>
    </>}
    {architecture==='industrial' && <>
      <Course y={19} left={24} right={27} height={19} face="#BD7661" side="#995C4F" cap={teal}/>
      <Path d="M-24-13L-19-23L-11-7L-6-17L2-1L8-11L15-5L0 2Z" fill={ivory}/>
      <Path d="M11-9V-38H18V-12M22-15V-29H27V-17" fill="#B87759"/>
      <Path d="M11-34H18M22-25H27" stroke={ivory} strokeWidth={4}/>
      <Path d="M-20-5L-4 3M6 6L21-1" stroke={ink} strokeWidth={4}/>
    </>}
    {architecture==='campus' && <>
      <Course x={-8} y={11} left={20} right={16} height={20} face={ivory} side={sand} cap={teal}/>
      <Course x={9} y={18} left={13} height={30} face={glass} side={teal} cap={ivory}/>
      <Path d="M-5-20A14 15 0 0 1 23-20Q10-10-5-20Z" fill="#8CA7A3" stroke={ink} strokeWidth={1.5}/>
      <Path d="M0-38L13-25M9-26L21-41" stroke={brass} strokeWidth={3}/>
    </>}
    {architecture==='harbor' && <>
      <Course x={-7} y={15} left={19} height={17} face={ivory} side={sand} cap={teal}/>
      <Path d="M8 10V-37H14V7ZM8-37L-17-48L-20-44L9-28Z" fill={brass} stroke="#826C4A" strokeWidth={1.4}/>
      <Path d="M-17-45V-24" stroke={ink} strokeWidth={1.5}/>
      <Course x={-17} y={-17} left={7} height={6} face="#CA7A61" side="#A6614E" cap="#D7A580"/>
      <Path d="M8 18L30 7L26 16L13 23Z" fill={teal}/>
    </>}
    {architecture==='orbital' && <>
      <Course y={18} left={24} height={13} face={ivory} side={sand} cap={teal}/>
      <Path d="M-17-8A19 22 0 0 1 21-8Q1 4-17-8Z" fill={glass} stroke={teal} strokeWidth={2}/>
      <Path d="M-11-35Q10-22 24-51Q23-25 6-22Z" fill={ivory} stroke={ink} strokeWidth={2}/>
      <Path d="M7-24L15-46M7-22L3-12" stroke={brass} strokeWidth={3}/>
    </>}
    <Path d="M-14 10L-3 15V20L-14 15Z" fill={accent}/>
  </G>;
});
