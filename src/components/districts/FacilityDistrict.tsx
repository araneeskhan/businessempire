import React,{memo,useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import {useIsFocused,useNavigation,useRoute} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {LinearGradient} from 'expo-linear-gradient';
import {House,Clock3,HardHat,Shield,Scale,KeyRound,ChartNoAxesCombined,Landmark,Building2,Trees} from 'lucide-react-native';
import {Btn3D,Caption,IconBtn3D,T3D} from '../ui3d';
import {SurfaceProvider} from '../ui3d/SurfaceContext';
import {useSkinTheme} from '../../theme/skinTheme';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import {useScreenNow} from '../../context/ClockContext';
import {t,useLanguage} from '../../i18n';
import {directionProps} from '../../i18n/layoutDirection';
import {FACILITY_SITES,facilityDuration,type FacilityLot,type OperationalDistrict} from '../../data/operationalDistricts';
import type {PropertyMarker,PropertySceneHandle} from '../properties/propertyEngine';
import {FacilityScene} from './FacilityScene';
import {UnderworldSwitch} from './UnderworldSwitch';
import {DistrictReadout,type HubMetric} from './DistrictReadout';
import {HubPlaces} from './HubPlaces';
import {SceneCameraTools} from './SceneCameraTools';
import {SceneGestureOverlay,SceneLabel} from './SceneGestureOverlay';
import {FixedUtilityRail} from './FixedUtilityRail';
import {hubUtility} from '../../data/hubNavigation';
import {SceneEntryMarker} from './SceneEntryMarker';
import {useGameStore} from '../../store/gameStore';
import {useRegisterCoachmark} from '../../context/CoachmarkContext';
import {useFacilityBack} from '../../hooks/useFacilityBack';
export {useFacilityBack} from '../../hooks/useFacilityBack';
export type {HubMetric} from './DistrictReadout';

export interface FacilityInfo {id:string;title:string;description:string;action?:string;value?:string;label?:string;activity?:string;finishAt?:number;working?:boolean;upgrading?:boolean;attention?:number;attentionText?:string;vacant?:boolean;}
const TITLES:Record<OperationalDistrict,string>={Army:'Military Compound',Crime:'The Backstreets',Legal:'Civic Quarter',Portfolio:'Portfolio',HQ:'Empire HQ',City:'Living City',Square:'Town square'};
const PALETTE={Army:{shade:'#263E32',accent:'#C9B778',ink:'#F3EACD'},Crime:{shade:'#293A40',accent:'#DDA6AC',ink:'#F6E8DE'},Legal:{shade:'#25483F',accent:'#A7D2C2',ink:'#F6EED4'},Portfolio:{shade:'#254740',accent:'#AAD7CD',ink:'#F6EED4'},HQ:{shade:'#30463F',accent:'#D9CD9A',ink:'#F6EED4'},City:{shade:'#244C41',accent:'#B9DEC4',ink:'#F4F4D9'},Square:{shade:'#344B48',accent:'#E9D69A',ink:'#FFF1D6'}};

export function useFacilityRoute(immersive:boolean){
  const navigation=useNavigation<any>(),route=useRoute(),focused=useIsFocused();
  const applied=(route.params as {immersiveHub?:boolean}|undefined)?.immersiveHub;
  // Navigating to an existing tab can replace its params without changing its local view.
  useLayoutEffect(()=>{if(focused&&applied!==immersive)navigation.setParams({immersiveHub:immersive});},[navigation,immersive,focused,applied]);
}
function FacilityTimer({at,offset=0,activity,upgrading=false}:{at:number;offset?:number;activity?:string;upgrading?:boolean}){
  const now=useScreenNow(1000)+offset,left=at-now;
  return <View style={s.timer} testID="facility-timer">{upgrading?<HardHat size={12} color="#E8CD89"/>:<Clock3 size={12} color="#C5E0CD"/>}
    <Caption localize size={10} color="#E7EBD7" numberOfLines={1}>{left<=0?'Ready now':activity??'In progress'}</Caption>
    {left>0&&<T3D variant="caption" size={11} stroke={0} color="#F6EED4" style={s.digits}>{facilityDuration(at,now)}</T3D>}
  </View>;
}
export const FacilityDistrict=memo(function FacilityDistrict({district,facilities,metrics,mode,onEnter,onList,serverOffset=0,notice,banner}:{
  district:OperationalDistrict;facilities:readonly FacilityInfo[];metrics:readonly HubMetric[];mode:string;
  onEnter:(id:string)=>void;onList:()=>void;serverOffset?:number;notice?:string;
  /** A tappable strip under the readout (the HQ district shows the HQ level here). */
  banner?:React.ReactNode;
}){
  const language=useLanguage(),navigation=useNavigation<any>(),focused=useIsFocused(),theme=useSkinTheme(),insets=useSafeAreaInsets(),reduced=useReducedMotion(),palette=PALETTE[district];
  const scene=useRef<PropertySceneHandle>(null),[size,setSize]=useState({width:0,height:0}),[headerHeight,setHeaderHeight]=useState(140),[markers,setMarkers]=useState<PropertyMarker[]>([]);
  const [selectedId,setSelectedId]=useState<string|null>(null),[failed,setFailed]=useState(false),[revision,setRevision]=useState(0);
  const [dockHeight,setDockHeight]=useState(82);
  const tutorialStep=useGameStore(state=>state.tutorialStep),tutorialRef=useRef<View>(null);
  useRegisterCoachmark(focused&&district==='Portfolio'&&tutorialStep===6?'portfolio-highlight':focused&&district==='HQ'&&tutorialStep===8?'hq-highlight':null,tutorialRef);
  const civic=district==='City'||district==='Square';
  const utilityLayout=facilities.filter(row=>hubUtility(district,row.id)).map(row=>row.id).join('|');
  const signature=facilities.map(row=>`${row.id}:${!!row.working}:${!!row.upgrading}:${!!row.vacant}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The structural signature contains every scene flag; counters must not rebuild the scene.
  const lots=useMemo<FacilityLot[]>(()=>facilities.filter(row=>FACILITY_SITES[district][row.id]).map(row=>({id:row.id,district,working:row.working,upgrading:row.upgrading,vacant:row.vacant})),[district,signature]);
  const short=size.height>0&&size.height<600,Emblem=district==='Army'?Shield:district==='Legal'?Scale:district==='Portfolio'?ChartNoAxesCombined:district==='HQ'?Landmark:district==='City'?Building2:district==='Square'?Trees:KeyRound;
  const home=useCallback(()=>navigation.navigate('Dashboard',{view:'town'}),[navigation]);
  useFacilityBack(true,home);
  const select=useCallback((id:string)=>{if((FACILITY_SITES[district][id]||hubUtility(district,id))&&facilities.some(row=>row.id===id)){setSelectedId(id);onEnter(id);}},[district,facilities,onEnter]);
  const deselect=useCallback(()=>setSelectedId(null),[]),fail=useCallback(()=>setFailed(true),[]);
  const project=useCallback((next:PropertyMarker[])=>setMarkers(old=>JSON.stringify(old)===JSON.stringify(next)?old:next),[]);
  return <View style={[s.root,{backgroundColor:palette.shade}]} testID={`facility-district-${district}`}>
      <View {...directionProps('ltr',StyleSheet.absoluteFill)} testID="facility-stage" onLayout={event=>{const width=Math.round(event.nativeEvent.layout.width),height=Math.round(event.nativeEvent.layout.height);setSize(old=>old.width===width&&old.height===height?old:{width,height});}}>
        {!failed&&size.width>0&&size.height>0&&<FacilityScene key={`${revision}:${utilityLayout}`} ref={scene} width={size.width} height={size.height} dark={theme.name==='dark'} active={focused} motionEnabled={!reduced} lots={lots}
          topInset={headerHeight+8} bottomInset={dockHeight+12} selectedId={selectedId} onSelect={select} onDeselect={deselect} onMarkers={project} onFailure={fail}/>}
        <SceneGestureOverlay testID="facility-label-gestures" onPan={(dx,dy)=>scene.current?.pan(dx,dy)} onZoom={amount=>scene.current?.zoom(amount)}>
        {!failed&&(()=>{const namedMarkers:(PropertyMarker&{labelHeight:number;labelWidth:number})[]=[];return [...markers].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId)||facilities.findIndex(row=>row.id===a.id)-facilities.findIndex(row=>row.id===b.id)).map(marker=>{
          const row=facilities.find(item=>item.id===marker.id);if(!row||hubUtility(district,row.id)||marker.x< -40||marker.x>size.width+40||marker.y<headerHeight+10||marker.y>size.height-dockHeight-56)return null;
          const markerWidth=112;
          const labelHeight=(t(row.title).length>16?56:42)+(row.finishAt||row.attention?16:0);
          const named=row.id===selectedId||!namedMarkers.some(other=>Math.abs(other.x-marker.x)<(markerWidth+other.labelWidth)/2+4&&Math.abs(other.y-marker.y)<Math.max(labelHeight,other.labelHeight));
          if(named)namedMarkers.push({...marker,labelHeight,labelWidth:markerWidth});
          return <SceneLabel key={row.id} accessibilityRole="button" accessibilityLabel={t(row.title)} accessibilityHint={t(row.description)} accessibilityState={{selected:row.id===selectedId}} testID={`facility-${row.id}`}
            onPress={()=>select(row.id)} style={[s.marker,{left:Math.max(3,Math.min(size.width-(named?markerWidth:44)-3,marker.x-(named?markerWidth/2:22))),top:marker.y-6,width:named?markerWidth:44}]}>
            {named?<T3D localize variant="buttonSm" size={13} color={palette.ink} stroke={0} shadow={false} align="center" numberOfLines={2} style={s.name}>{row.title}</T3D>:<SceneEntryMarker color={row.attention?'#F2A58C':row.working?'#91D3B0':palette.accent}/>}
            {named&&<Caption localize size={10} color="#E0EBD7" numberOfLines={1} style={[s.name,{textShadowColor:'#102C22',textShadowRadius:3,textShadowOffset:{width:0,height:1}}]}>{row.action??row.description}</Caption>}
            {named&&row.finishAt?<FacilityTimer at={row.finishAt} offset={serverOffset} activity={row.activity} upgrading={row.upgrading}/>:named&&!!row.attention&&<View style={s.attention}>{row.attentionText?<Caption size={10} color="#FFDEAE" numberOfLines={1}>{row.attentionText}</Caption>:<><T3D size={10} color="#FFDEAE" stroke={0}>{row.attention>999?'999+':String(row.attention)}</T3D><Caption localize size={10} color="#FFDEAE">Needs attention</Caption></>}</View>}
          </SceneLabel>;
        });})()}</SceneGestureOverlay>
        {failed&&<View style={[s.fallback,{paddingTop:headerHeight}]}><T3D localize variant="heading" color={palette.ink}>3D view unavailable</T3D><Btn3D label="Retry" material="teal" onPress={()=>{setFailed(false);setRevision(value=>value+1);}}/><Btn3D label="List" material="steel" onPress={onList}/></View>}
      </View>
      <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[s.header,{paddingTop:insets.top+10}]} onLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}>
        <LinearGradient pointerEvents="none" colors={[`${palette.shade}FA`,`${palette.shade}CD`,`${palette.shade}00`]} locations={[0,.65,1]} style={[StyleSheet.absoluteFill,{height:headerHeight+40}]}/>
        <View pointerEvents="box-none" style={s.row}><IconBtn3D material="teal" shape="circle" size={40} accessibilityLabel="Return to town" icon={<House size={20} color={palette.ink}/>} onPress={home}/><View pointerEvents="none" style={s.grow}><View style={s.row}><Emblem size={12} color={palette.accent}/><Caption localize size={10} color={palette.accent}>{mode}</Caption></View><T3D localize variant="heading" size={20} stroke={0} color={palette.ink} numberOfLines={2} style={s.heading}>{TITLES[district]}</T3D></View>{(district==='Crime'||district==='Legal')&&<UnderworldSwitch current={district} ink={palette.ink} accent={palette.accent}/>}</View>
        {!short&&<DistrictReadout district={district} metrics={metrics}/>}
        {!!notice&&<View pointerEvents="none"><Caption localize size={11} color="#F4D29F" numberOfLines={2}>{notice}</Caption></View>}
        {banner}
      </View></SurfaceProvider>
      <FixedUtilityRail scope={district} places={facilities} onOpen={select} prefix="facility"
        top={headerHeight+10} maxHeight={size.height-headerHeight-dockHeight-(civic?76:24)}/>
      {!failed&&<View pointerEvents="box-none" testID="facility-camera-tools" style={[s.tools,civic?{bottom:dockHeight+12,flexDirection:'row'}:{top:headerHeight+12}]}>
        <SceneCameraTools horizontal={civic} onZoom={amount=>scene.current?.zoom(amount)} onReset={()=>scene.current?.reset()}/>
      </View>}
      <View ref={tutorialRef} collapsable={false} pointerEvents="box-none" style={{position:'absolute',bottom:0,left:0,right:0,paddingHorizontal:12,paddingTop:8,paddingBottom:insets.bottom+8}}
        onLayout={event=>setDockHeight(Math.round(event.nativeEvent.layout.height))}>
        <HubPlaces title={TITLES[district]} utilityScope={district} places={facilities} onOpen={select} onOverview={onList} offset={serverOffset}
          preferredId={district==='Portfolio'?'goals':district==='HQ'?'research':district==='Army'?'barracks':district==='Crime'?'crimes':'overview'}/>
      </View>
    </View>;
});
const s=StyleSheet.create({root:{flex:1,minHeight:0,overflow:'hidden'},header:{position:'absolute',top:0,left:0,right:0,paddingHorizontal:12,paddingBottom:14,gap:10},heading:{fontFamily:'Nunito_800ExtraBold',lineHeight:25},row:{flexDirection:'row',alignItems:'center',gap:8},grow:{flex:1,minWidth:0},metrics:{flexDirection:'row',gap:16,paddingHorizontal:4},tools:{position:'absolute',right:10,gap:6},marker:{position:'absolute',minHeight:44,alignItems:'center'},name:{fontFamily:'Nunito_800ExtraBold',lineHeight:16,textShadowColor:'#172F29',textShadowOffset:{width:0,height:1},textShadowRadius:3},dot:{width:9,height:9,borderRadius:5,marginTop:7,borderWidth:1,borderColor:'#F5EBC7'},timer:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,flexWrap:'wrap'},digits:{fontVariant:['tabular-nums']},attention:{flexDirection:'row',gap:4,alignItems:'center'},selection:{position:'absolute',left:12,right:12,maxWidth:480},selectionContent:{padding:12,gap:12},fallback:{flex:1,alignItems:'center',justifyContent:'center',gap:12,paddingHorizontal:24}});
