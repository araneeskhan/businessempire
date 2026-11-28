import React from 'react';
import { G, Path, Ellipse, Rect, Circle } from 'react-native-svg';
import type { ExpeditionKind } from '../../data/armyExpedition';

/** Original low-cost atlas landmark; the map's native press target owns input. */
export function SilverMineArt({ occupied = false,kind='mine' }: { occupied?: boolean;kind?:ExpeditionKind }) {
  if(kind!=='mine')return <G pointerEvents="none">
    <Ellipse cx={3} cy={24} rx={43} ry={14} fill="#183C32" opacity={.22}/>
    <Path d="M-45 20L-23-4L27-8L47 19L19 36L-21 33Z" fill={kind==='ruins'?'#B4B69A':'#7E9A64'} stroke="#667C55"/>
    {kind==='camp'?<>
      <Path d="M-31 18L-7-29L20 18Z" fill="#B27954" stroke="#71573A" strokeWidth={2}/><Path d="M-7-29L37-12L38 17L20 18Z" fill="#8A543E"/>
      <Path d="M-14 18L-5-8L4 18Z" fill="#3A3A30"/><Path d="M-39 15V-5M-34 18V-2M31 23V3M37 20V0" stroke="#6D5234" strokeWidth={4}/>
      <Circle cx={-24} cy={26} r={9} fill="#746E50"/><Path d="M-29 27Q-31 19-24 15Q-24 22-19 22L-17 27Z" fill="#F5BD67"/>
    </>:kind==='ruins'?<>
      <Path d="M-31 22V-18L-21-23V16M-26-22L-16-20V18M8 27V-31L20-35V22M20-35L29-29V19" fill="#CAC9B0" stroke="#7E8D7D" strokeWidth={2}/>
      <Path d="M-30-22L20-38L32-32L-18-15Z" fill="#DEDDC2"/><Path d="M-9 20L7 14L18 23L2 31Z" fill="#A78F62"/>
      <Path d="M-4 19L4 15L11 20L3 25Z" fill="#80BEC2"/><Path d="M-37 26L-30 17L-19 28M22 31L31 18L40 26" fill="#8B9F72"/>
    </>:<>
      <Path d="M-33 12L-9 1L22 16L-1 28Z" fill="#BD9361" stroke="#725C40"/><Path d="M-33 12V-3L-1 12V28M-1 12L22 1V16" fill="#92714E" stroke="#725C40"/>
      <Path d="M-34-3Q-31-29-13-20L21-4L22 1L-1 12Z" fill="#E0CAA0" stroke="#A78B61"/>
      <Circle cx={-22} cy={23} r={7} fill="#594D3B" stroke="#C6A977" strokeWidth={3}/><Circle cx={12} cy={26} r={7} fill="#594D3B" stroke="#C6A977" strokeWidth={3}/>
      <Path d="M22 13L33 8L41 14L30 20Z" fill="#DDB878"/><Path d="M22 13V24L30 30V20L41 14V25L30 30" fill="#9D794E" stroke="#6E573A"/>
    </>}
    <Circle cx={35} cy={-8} r={4} fill={occupied?'#DD9D68':'#D8DFA8'}/>
  </G>;
  return <G pointerEvents="none">
    <Ellipse cx={8} cy={20} rx={46} ry={16} fill="#173D36" opacity={.2} />
    <Path d="M-43 14L-31-19L-13-32L-2-19L18-40L37-20L45 12L16 30Z" fill="#8F9C95" stroke="#566F66" strokeWidth={1.2} />
    <Path d="M18-40L15-10L29 1L37-20L45 12L16 30L5 12L-2-19Z" fill="#617C73" />
    <Path d="M-31-19L-13-32L-18-9L-33 1M18-40L24-29L15-22" fill="#C3CBC0" />
    <Path d="M-21 19V-8Q-6-26 10-8V24Z" fill="#223B36" stroke="#A68A60" strokeWidth={6} />
    <Path d="M-23-9L-23 21M12-10L12 26M-27-13L15-13" stroke="#D5B988" strokeWidth={3} />
    <Path d="M-17 10L7 19L21 39M-8 6L16 15L30 35M-13 18L17 29M-4 25L24 34" fill="none" stroke="#768C87" strokeWidth={2} />
    <Path d="M2 13L20 6L32 14L13 23Z" fill="#E0E7E0" /><Path d="M2 13L13 23V33L3 24ZM13 23L32 14L28 27L13 33Z" fill="#91A7A1" stroke="#526F66" />
    <Path d="M8 12L12 2L20 7L24-1L30 12L19 16Z" fill="#DAEDF0" stroke="#A5C4C6" />
    <Circle cx={9} cy={30} r={3} fill="#354E47" /><Circle cx={25} cy={27} r={3} fill="#354E47" />
    <Rect x={-25} y={-5} width={5} height={8} rx={1} fill={occupied?'#DDA776':'#F1D17D'} />
  </G>;
}
