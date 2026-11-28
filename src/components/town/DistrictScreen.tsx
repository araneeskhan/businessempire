import React, { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { TownScene } from './TownScene';
import { Header3D } from '../ui3d/Header3D';
import { SurfaceProvider } from '../ui3d/SurfaceContext';
import { T3D } from '../ui3d/T3D';
import { useSurface } from '../ui3d/SurfaceContext';
import { useSkinTheme } from '../../theme/skinTheme';
import type { TownDestination } from '../../data/town';
import { resolveMaterial, type InkRole, type MaterialName } from '../../theme/skin';
import { DISTRICT_COLORS } from '../../data/townDistricts';
const noop = () => {};
const DISTRICT_ACCENTS: Partial<Record<TownDestination, MaterialName>> = {
  Empire: 'teal', HQ: 'blue', Portfolio: 'gold', Army: 'teal', Legal: 'green', Crime: 'purple',
  Transport: 'blue', Industry: 'orange', Markets: 'gold',
};
const transparent=(hex:string)=>`${hex}00`;
export function DistrictScreen({district,title,eyebrow,onBack,actions,children,style,compact=false,hideHeader=false,fullBleed=false}:{
  district:TownDestination;title:string;eyebrow?:string;onBack?:()=>void;actions?:React.ReactNode;
  children:React.ReactNode;style?:StyleProp<ViewStyle>;compact?:boolean;hideHeader?:boolean;fullBleed?:boolean;
}){
  const theme=useSkinTheme(),focused=useIsFocused(),dark=theme.name==='dark';
  const window=useWindowDimensions(),short=window.height<600;
  const [width,setWidth]=useState(0),[failed,setFailed]=useState(false);
  const fail=useCallback(()=>setFailed(true),[]);
  const color = DISTRICT_COLORS[district][dark ? 1 : 0];
  const accent = resolveMaterial(DISTRICT_ACCENTS[district] ?? 'teal');
  const accentInk = dark ? accent.face[0] : accent.edge;
  const artHeight = compact || short ? 180 : 240;
  return <View testID={`district-screen-${district}`} style={[s.root,{backgroundColor:color}]} onLayout={e=>setWidth(Math.round(e.nativeEvent.layout.width))}>
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={[s.scenery,{height:artHeight}]}>
      {!fullBleed && <LinearGradient pointerEvents="none" colors={[accentInk, transparent(color)]} style={[StyleSheet.absoluteFill, s.districtTint]} />}
      {focused&&width>0&&!failed&&!fullBleed&&<TownScene width={width} height={artHeight} district={district} dark={dark} reduced onSelect={noop} onMarkers={noop} onFailure={fail} />}
      <LinearGradient pointerEvents="none" colors={[color,`${color}D9`,transparent(color)]} locations={[0,.35,1]} start={{x:0,y:0}} end={{x:1,y:0}} style={StyleSheet.absoluteFill} />
      <LinearGradient pointerEvents="none" colors={[transparent(color),`${color}35`,color]} locations={[0,.38,1]} style={StyleSheet.absoluteFill} />
    </View>
    <SurfaceProvider material={theme.panel}>
      <SafeAreaView edges={fullBleed?[]:['top']} style={[s.content,fullBleed&&{maxWidth:'100%'},style]}>
        {!hideHeader&&<Header3D scenic title={title} eyebrow={eyebrow} onBack={onBack} actions={actions} accent={accentInk} style={compact||short?s.compact:undefined} />}
        {children}
      </SafeAreaView>
    </SurfaceProvider>
  </View>;
}
export interface DistrictStat {label:string;value:string;ink?:InkRole}
export function DistrictStats({items}:{items:readonly DistrictStat[]}){
  const { width, fontScale } = useWindowDimensions();
  const light = useSurface().tone === 'light';
  const narrow = (width < 560 && items.length > 3) || (items.length >= 3 && (width < 350 || fontScale > 1.25));
  return <View testID="district-stats" style={s.stats}>{items.map((item,index)=><View key={`${item.label}-${index}`} style={[s.stat, narrow && s.statPair, { backgroundColor: light ? '#FFFDF280' : '#CFE8CE0D',
    borderColor: light ? '#758B6829' : '#A7C6AC36' }]}>
    <T3D localize variant="valueSm" stroke={0} ink={item.ink??'primary'} size={18} style={s.value} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={.85}>{item.value}</T3D>
    <T3D localize variant="caption" stroke={0} ink="soft" size={12} style={s.label} numberOfLines={2}>{item.label}</T3D>
  </View>)}</View>;
}
const s=StyleSheet.create({
  root:{flex:1,minHeight:0,overflow:'hidden'},scenery:{position:'absolute',top:0,left:0,right:0},
  districtTint: { opacity: 0.25 },
  content:{flex:1,width:'100%',maxWidth:960,alignSelf:'center',minHeight:0},compact:{minHeight:68,paddingTop:8,paddingBottom:10},
  stats:{flexDirection:'row',flexWrap:'wrap',columnGap:8,rowGap:8,paddingHorizontal:0,paddingVertical:8},
  stat:{flex:1,minWidth:0,gap:3,paddingHorizontal:9,paddingVertical:8,borderWidth:StyleSheet.hairlineWidth,borderRadius:10},value:{fontFamily:'Nunito_800ExtraBold',fontVariant:['tabular-nums'],lineHeight:24},
  statPair:{flexBasis:'40%'},
  label:{fontFamily:'Nunito_600SemiBold',lineHeight:16},
});
