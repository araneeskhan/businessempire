import React, { memo, useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { RotateCcw } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T3D, Badge3D, IconBtn3D, Btn3D } from '../ui3d';
import { IllustratedEmblem } from '../ui3d/IllustratedEmblem';
import { useGameStore } from '../../store/gameStore';
import { useTabBadges } from '../../hooks/useTabBadges';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useRegisterCoachmark } from '../../context/CoachmarkContext';
import { TOWN_BUILDINGS, TOWN_PURPOSES, type TownBuilding, type TownDestination } from '../../data/town';
import { HubPlaces } from '../districts/HubPlaces';
import { SceneCameraTools } from '../districts/SceneCameraTools';
import { SceneGestureOverlay, SceneLabel } from '../districts/SceneGestureOverlay';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';
import { useSkinTheme } from '../../theme/skinTheme';
import { haptics } from '../../theme/haptics';
import { fmt } from '../../theme/tokens';
import { CloudConflictPanel } from '../CloudConflictPanel';
import { TownScene } from '../town/TownScene';
import type { TownMarker, TownSceneHandle } from '../town/townEngine';

const TownBalances=memo(function TownBalances(){
  const money=useGameStore(s=>s.money.toNumber()),income=useGameStore(s=>s.incomePerSecond().toNumber()),worth=useGameStore(s=>s.netWorth());
  return <View pointerEvents="none" style={s.balanceBand}><View style={s.balances}>
    <View style={s.balance}><T3D localize variant="caption" size={11} color="#CBDBC3" stroke={0} style={s.balanceLabel}>Cash on hand</T3D><T3D variant="valueSm" size={18} color="#F5D28A" stroke={0} style={s.balanceValue}>{fmt(money)}</T3D></View>
    <View style={[s.balance,s.balanceDivider]}><T3D localize variant="caption" size={11} color="#CBDBC3" stroke={0} style={s.balanceLabel}>Income / second</T3D><T3D variant="valueSm" size={18} color={income<0?'#F1A78E':'#A9E0A8'} stroke={0} style={s.balanceValue}>{fmt(income)}</T3D></View>
    <View style={[s.balance,s.balanceDivider]}><T3D localize variant="caption" size={11} color="#CBDBC3" stroke={0} style={s.balanceLabel}>Net worth</T3D><T3D variant="valueSm" size={18} color="#F4F1DE" stroke={0} style={s.balanceValue}>{fmt(worth)}</T3D></View>
  </View></View>;
});
function BuildingSign({building,marker,width,height,badge,focused,onOpen,onHighlight}:{
  building:TownBuilding;marker:TownMarker;width:number;height:number;badge:number;focused:boolean;
  onOpen:(destination:TownDestination)=>void;onHighlight:(destination:TownDestination|null)=>void;
}){
  const ref=useRef<View>(null),theme=useSkinTheme(),language=useLanguage(),[hovered,setHovered]=useState(false);
  useRegisterCoachmark(focused?building.coachmark:null,ref);
  const signWidth=Math.min(104,Math.max(78,width*.24));
  const left=Math.max(4,Math.min(width-signWidth-4,marker.x-signWidth/2)),top=Math.max(4,Math.min(height-80,marker.y));
  const dark=theme.name==='dark';
  return <SceneLabel ref={ref} testID={'town-building-'+building.destination} accessibilityRole="button"
    accessibilityLabel={t(building.label)} accessibilityHint={t(building.detail)}
    onHoverIn={()=>{setHovered(true);onHighlight(building.destination);}} onHoverOut={()=>{setHovered(false);onHighlight(null);}}
    onFocus={()=>{setHovered(true);onHighlight(building.destination);}} onBlur={()=>{setHovered(false);onHighlight(null);}}
    onPress={()=>onOpen(building.destination)} style={({pressed})=>[s.sign,{left,top,width:signWidth},pressed&&{transform:[{translateY:2}]}]}>
    <View pointerEvents="none" style={[s.signFace,{backgroundColor:dark?'#344638':'#F1E6C5',borderColor:hovered?'#E6B559':'#6A6F4F'}]}>
      <View style={[s.nail,{left:4}]} /><View style={[s.nail,{right:4}]} />
      <T3D localize variant="buttonSm" stroke={0} size={14} style={[s.signText,{lineHeight:language.systemFont?22:18}]} color={dark?'#FFF0CB':'#2D402D'} align="center" numberOfLines={2}>{building.label}</T3D>
      <T3D localize variant="caption" stroke={0} shadow={false} size={10} color={dark?'#D6E7C9':'#435D46'} align="center" numberOfLines={2}>{TOWN_PURPOSES[building.destination]}</T3D>
      {badge>0&&<View style={s.badge}><Badge3D value={badge} max={9} size={18} /></View>}
    </View>
  </SceneLabel>;
}
export const TownHub=memo(function TownHub({onOpen,onWorld,header}:{onOpen:(destination:TownDestination)=>void;onWorld:()=>void;header?:React.ReactNode}){
  useLanguage();const theme=useSkinTheme(),focused=useIsFocused(),reduced=useReducedMotion(),badges=useTabBadges();
  const scene=useRef<TownSceneHandle>(null);
  const [size,setSize]=useState({width:0,height:0}),[markers,setMarkers]=useState<TownMarker[]>([]),[failed,setFailed]=useState(false),[revision,setRevision]=useState(0);
  const [headerHeight,setHeaderHeight]=useState(140);
  const insets=useSafeAreaInsets(),[dockHeight,setDockHeight]=useState(82);
  const open=useCallback((destination:TownDestination)=>{haptics.tap();onOpen(destination);},[onOpen]);
  const highlight=useCallback((destination:TownDestination|null)=>scene.current?.highlight(destination),[]);
  const fail=useCallback(()=>setFailed(true),[]);
  return <View style={s.root} testID="town-hub">
    <View {...directionProps('ltr',s.stage)} testID="town-scene" onLayout={event=>setSize({width:Math.round(event.nativeEvent.layout.width),height:Math.round(event.nativeEvent.layout.height)})}>
      {size.width>0&&size.height>0&&!failed&&<TownScene key={revision} ref={scene} width={size.width} height={size.height}
        topInset={headerHeight} dark={theme.name==='dark'} reduced={reduced} onSelect={open} onMarkers={setMarkers} onFailure={fail} />}
      {!failed&&<SceneGestureOverlay testID="town-label-gestures" onPan={dx=>scene.current?.turn(dx*.004)} onZoom={amount=>scene.current?.zoom(amount)}>
        {markers.map(marker=>{const building=TOWN_BUILDINGS.find(b=>b.destination===marker.destination)!;
          return <BuildingSign key={marker.destination} building={building} marker={marker} width={size.width} height={Math.max(0,size.height-dockHeight)}
            badge={badges[marker.destination==='Overview'?'Dashboard':marker.destination]} focused={focused} onOpen={open} onHighlight={highlight} />;
        })}
      </SceneGestureOverlay>}
      {failed&&<ScrollView style={{flex:1}} contentContainerStyle={[s.fallback,{paddingTop:headerHeight+16}]}>
        <T3D localize variant="heading" stroke={0}>3D view unavailable</T3D>
        {TOWN_BUILDINGS.map(building=><Btn3D key={building.destination} label={building.label} size="sm" material="teal" onPress={()=>open(building.destination)} />)}
        <Btn3D label="Retry" size="sm" icon={<RotateCcw size={16} color="#FFFFFF" />} onPress={()=>{setFailed(false);setRevision(value=>value+1);}} />
      </ScrollView>}
      <View pointerEvents="box-none" style={s.hudOverlay} testID="town-hud-overlay">
        <LinearGradient pointerEvents="none" colors={['rgba(15,34,27,0.86)','rgba(15,34,27,0.68)','rgba(15,34,27,0)']} locations={[0,.55,1]} style={[s.hudShade,{height:headerHeight+44}]} />
        <View pointerEvents="box-none" onLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}>
          {header}<TownBalances /><CloudConflictPanel />
        </View>
      </View>
      <View pointerEvents="box-none" style={[s.tools,{top:headerHeight+10}]}>
        <SceneCameraTools size={38} onZoom={amount=>scene.current?.zoom(amount*.4)} onReset={()=>scene.current?.reset()} />
      </View>
      <View style={[s.world,{bottom:dockHeight+10}]}><IconBtn3D size={44} material="teal" accessibilityLabel="World" icon={<IllustratedEmblem name="globe" size={32} />}
        onPress={()=>{haptics.tap();onWorld();}} /></View>
      <View pointerEvents="box-none" style={{position:'absolute',bottom:0,left:0,right:0,paddingHorizontal:12,paddingTop:8,paddingBottom:insets.bottom+8}}
        onLayout={event=>setDockHeight(Math.round(event.nativeEvent.layout.height))}>
        <HubPlaces title="Town square" preferredId="Empire" places={TOWN_BUILDINGS.map(building=>({
          id:building.destination,title:building.label,description:TOWN_PURPOSES[building.destination],
          attention:badges[building.destination==='Overview'?'Dashboard':building.destination],
        }))} onOpen={id=>{const building=TOWN_BUILDINGS.find(row=>row.destination===id);if(building)onOpen(building.destination);}}/>
      </View>
    </View>
  </View>;
});
const s=StyleSheet.create({
  root:{flex:1,minHeight:0},stage:{flex:1,minHeight:180,position:'relative',overflow:'hidden',backgroundColor:'#8CA99B'},
  hudOverlay:{position:'absolute',top:0,left:0,right:0},hudShade:{position:'absolute',top:0,left:0,right:0},
  balanceBand:{},
  balances:{flexDirection:'row',width:'100%',maxWidth:960,alignSelf:'center',paddingHorizontal:14,paddingTop:5,paddingBottom:10,gap:10},
  balance:{flex:1,minWidth:0,gap:2},balanceDivider:{paddingStart:12},
  balanceLabel:{fontFamily:'Nunito_600SemiBold',lineHeight:15,textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},balanceValue:{fontFamily:'Nunito_800ExtraBold',lineHeight:22,fontVariant:['tabular-nums'],textShadowColor:'#10271F',textShadowOffset:{width:0,height:1},textShadowRadius:3},
  sign:{position:'absolute',minHeight:64,justifyContent:'center'},
  signFace:{width:'100%',paddingHorizontal:7,paddingVertical:4,borderWidth:1,borderBottomWidth:2,borderRadius:4,shadowColor:'#243125',shadowOffset:{width:0,height:2},shadowOpacity:.22,shadowRadius:2},
  signText:{fontFamily:'Nunito_800ExtraBold',letterSpacing:0},
  nail:{position:'absolute',width:3,height:3,borderRadius:2,backgroundColor:'#A29463',top:5},badge:{position:'absolute',top:-8,right:-5},
  tools:{position:'absolute',right:10,top:10,gap:9},world:{position:'absolute',left:12,bottom:14},
  fallback:{flexGrow:1,padding:24,gap:10,justifyContent:'center',maxWidth:400,width:'100%',alignSelf:'center'},
});
