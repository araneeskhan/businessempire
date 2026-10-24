import React,{memo,useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {BackHandler,Pressable,StyleSheet,View} from 'react-native';
import {useIsFocused,useNavigation,useRoute} from '@react-navigation/native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {LinearGradient} from 'expo-linear-gradient';
import {House,Clock3,HardHat,List,Minus,Plus,Scan,Shield,Scale,KeyRound,ChartNoAxesCombined,Landmark,Building2,Trees} from 'lucide-react-native';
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
import {DistrictReadout,type HubMetric} from './DistrictReadout';
export type {HubMetric} from './DistrictReadout';

export interface FacilityInfo {id:string;title:string;description:string;action?:string;value?:string;label?:string;activity?:string;finishAt?:number;working?:boolean;upgrading?:boolean;attention?:number;vacant?:boolean;}
const TITLES:Record<OperationalDistrict,string>={Army:'Military Compound',Crime:'The Backstreets',Legal:'Civic Quarter',Portfolio:'Portfolio',HQ:'Empire HQ',City:'Living City',Square:'Town square'};
const PALETTE={Army:{shade:'#263E32',accent:'#C9B778',ink:'#F3EACD'},Crime:{shade:'#293A40',accent:'#DDA6AC',ink:'#F6E8DE'},Legal:{shade:'#25483F',accent:'#A7D2C2',ink:'#F6EED4'},Portfolio:{shade:'#254740',accent:'#AAD7CD',ink:'#F6EED4'},HQ:{shade:'#30463F',accent:'#D9CD9A',ink:'#F6EED4'},City:{shade:'#244C41',accent:'#B9DEC4',ink:'#F4F4D9'},Square:{shade:'#344B48',accent:'#E9D69A',ink:'#FFF1D6'}};

export function useFacilityBack(enabled:boolean,onBack:()=>void){
  const focused=useIsFocused(),callback=useRef(onBack);callback.current=onBack;
  useEffect(()=>{if(!enabled||!focused)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{callback.current();return true;});return()=>sub.remove();},[enabled,focused]);
}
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
export const FacilityDistrict=memo(function FacilityDistrict({district,facilities,metrics,mode,onEnter,onList,serverOffset=0,notice}:{
  district:OperationalDistrict;facilities:readonly FacilityInfo[];metrics:readonly HubMetric[];mode:string;
  onEnter:(id:string)=>void;onList:()=>void;serverOffset?:number;notice?:string;
}){
  const language=useLanguage(),navigation=useNavigation<any>(),focused=useIsFocused(),theme=useSkinTheme(),insets=useSafeAreaInsets(),reduced=useReducedMotion(),palette=PALETTE[district];
  const scene=useRef<PropertySceneHandle>(null),[size,setSize]=useState({width:0,height:0}),[headerHeight,setHeaderHeight]=useState(140),[markers,setMarkers]=useState<PropertyMarker[]>([]);
  const [selectedId,setSelectedId]=useState<string|null>(null),[failed,setFailed]=useState(false),[revision,setRevision]=useState(0);
  const civic=district==='City'||district==='Square';
  const signature=facilities.map(row=>`${row.id}:${!!row.working}:${!!row.upgrading}:${!!row.vacant}`).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The structural signature contains every scene flag; counters must not rebuild the scene.
  const lots=useMemo<FacilityLot[]>(()=>facilities.filter(row=>FACILITY_SITES[district][row.id]).map(row=>({id:row.id,district,working:row.working,upgrading:row.upgrading,vacant:row.vacant})),[district,signature]);
  const short=size.height>0&&size.height<600,Emblem=district==='Army'?Shield:district==='Legal'?Scale:district==='Portfolio'?ChartNoAxesCombined:district==='HQ'?Landmark:district==='City'?Building2:district==='Square'?Trees:KeyRound;
  const home=useCallback(()=>navigation.navigate('Dashboard',{view:'town'}),[navigation]);
  useFacilityBack(true,home);
  const select=useCallback((id:string)=>{if(FACILITY_SITES[district][id]&&facilities.some(row=>row.id===id)){setSelectedId(id);onEnter(id);}},[district,facilities,onEnter]);
  const deselect=useCallback(()=>setSelectedId(null),[]),fail=useCallback(()=>setFailed(true),[]);
  const project=useCallback((next:PropertyMarker[])=>setMarkers(old=>JSON.stringify(old)===JSON.stringify(next)?old:next),[]);
  return <View style={[s.root,{backgroundColor:palette.shade}]} testID={`facility-district-${district}`}>
      <View {...directionProps('ltr',StyleSheet.absoluteFill)} testID="facility-stage" onLayout={event=>{const width=Math.round(event.nativeEvent.layout.width),height=Math.round(event.nativeEvent.layout.height);setSize(old=>old.width===width&&old.height===height?old:{width,height});}}>
        {!failed&&size.width>0&&size.height>0&&<FacilityScene key={revision} ref={scene} width={size.width} height={size.height} dark={theme.name==='dark'} active={focused} motionEnabled={!reduced} lots={lots}
          topInset={headerHeight+8} bottomInset={insets.bottom+(civic?72:short?30:60)} selectedId={selectedId} onSelect={select} onDeselect={deselect} onMarkers={project} onFailure={fail}/>}
        {!failed&&(()=>{const namedMarkers:PropertyMarker[]=[];return [...markers].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId)||facilities.findIndex(row=>row.id===a.id)-facilities.findIndex(row=>row.id===b.id)).map(marker=>{
          const row=facilities.find(item=>item.id===marker.id);if(!row||marker.x<22||marker.x>size.width-22||marker.y<headerHeight+10||marker.y>size.height-insets.bottom-(civic?96:48))return null;
          const named=row.id===selectedId||!namedMarkers.some(other=>Math.abs(other.x-marker.x)<112&&Math.abs(other.y-marker.y)<48);
          if(named)namedMarkers.push(marker);
          return <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={t(row.title)} accessibilityHint={t(row.description)} accessibilityState={{selected:row.id===selectedId}} testID={`facility-${row.id}`}
            onPress={()=>select(row.id)} style={[s.marker,{left:Math.max(3,Math.min(size.width-(named?112:44)-3,marker.x-(named?56:22))),top:marker.y-6,width:named?112:44}]}>
            {named?<T3D localize variant="buttonSm" size={12} color={palette.ink} stroke={0} shadow={false} align="center" numberOfLines={2} style={s.name}>{row.title}</T3D>:<View style={[s.dot,{backgroundColor:row.attention?'#F2A58C':row.working?'#91D3B0':palette.accent}]}/>}
            {named&&row.finishAt?<FacilityTimer at={row.finishAt} offset={serverOffset} activity={row.activity} upgrading={row.upgrading}/>:named&&!!row.attention&&<View style={s.attention}><T3D size={10} color="#FFDEAE" stroke={0}>{row.attention>999?'999+':String(row.attention)}</T3D><Caption localize size={10} color="#FFDEAE">Needs attention</Caption></View>}
          </Pressable>;
        });})()}
        {failed&&<View style={[s.fallback,{paddingTop:headerHeight}]}><T3D localize variant="heading" color={palette.ink}>3D view unavailable</T3D><Btn3D label="Retry" material="teal" onPress={()=>{setFailed(false);setRevision(value=>value+1);}}/><Btn3D label="List" material="steel" onPress={onList}/></View>}
      </View>
      <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[s.header,{paddingTop:insets.top+10}]} onLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}>
        <LinearGradient pointerEvents="none" colors={[`${palette.shade}FA`,`${palette.shade}CD`,`${palette.shade}00`]} locations={[0,.65,1]} style={[StyleSheet.absoluteFill,{height:headerHeight+40}]}/>
        <View style={s.row}><IconBtn3D material="teal" shape="circle" size={40} accessibilityLabel="Return to town" icon={<House size={20} color={palette.ink}/>} onPress={home}/><View style={s.grow}><View style={s.row}><Emblem size={12} color={palette.accent}/><Caption localize size={10} color={palette.accent}>{mode}</Caption></View><T3D localize variant="heading" size={20} stroke={0} color={palette.ink} numberOfLines={2} style={s.heading}>{TITLES[district]}</T3D></View><IconBtn3D material="steel" size={38} accessibilityLabel="List" icon={<List size={18} color={palette.ink}/>} onPress={onList}/></View>
        {!short&&<DistrictReadout district={district} metrics={metrics}/>}
        {!!notice&&<Caption localize size={11} color="#F4D29F" numberOfLines={2}>{notice}</Caption>}
      </View></SurfaceProvider>
      {!failed&&<View testID="facility-camera-tools" style={[s.tools,civic?{bottom:insets.bottom+12,flexDirection:'row'}:{top:headerHeight+12}]}>{[
        ['Zoom in',Plus,()=>scene.current?.zoom(.25)],['Zoom out',Minus,()=>scene.current?.zoom(-.25)],['Reset view',Scan,()=>scene.current?.reset()],
      ].map(([label,Icon,action])=>{const Mark=Icon as typeof Plus;return <IconBtn3D key={label as string} material="steel" shape="circle" size={36} accessibilityLabel={label as string} icon={<Mark size={17} color={palette.ink}/>} onPress={action as ()=>void}/>;})}</View>}
    </View>;
});
const s=StyleSheet.create({root:{flex:1,minHeight:0,overflow:'hidden'},header:{position:'absolute',top:0,left:0,right:0,paddingHorizontal:12,paddingBottom:14,gap:10},heading:{fontFamily:'Nunito_800ExtraBold',lineHeight:25},row:{flexDirection:'row',alignItems:'center',gap:8},grow:{flex:1,minWidth:0},metrics:{flexDirection:'row',gap:16,paddingHorizontal:4},tools:{position:'absolute',right:10,gap:6},marker:{position:'absolute',minHeight:44,alignItems:'center'},name:{fontFamily:'Nunito_800ExtraBold',lineHeight:16,textShadowColor:'#172F29',textShadowOffset:{width:0,height:1},textShadowRadius:3},dot:{width:9,height:9,borderRadius:5,marginTop:7,borderWidth:1,borderColor:'#F5EBC7'},timer:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:4,flexWrap:'wrap'},digits:{fontVariant:['tabular-nums']},attention:{flexDirection:'row',gap:4,alignItems:'center'},selection:{position:'absolute',left:12,right:12,maxWidth:480},selectionContent:{padding:12,gap:12},fallback:{flex:1,alignItems:'center',justifyContent:'center',gap:12,paddingHorizontal:24}});
