import { SceneHudContent } from '../districts/SceneHudContent';
import React,{memo,useCallback,useMemo,useRef,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {LinearGradient} from 'expo-linear-gradient';
import {House,Search,Coins,TrendingUp,MapPinned,Building2,HardHat} from 'lucide-react-native';
import {Btn3D,Caption,IconBtn3D,SearchField3D,Tabs3D,T3D} from '../ui3d';
import {SurfaceProvider} from '../ui3d/SurfaceContext';
import {useSkinTheme} from '../../theme/skinTheme';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import {t,useLanguage} from '../../i18n';
import {directionProps} from '../../i18n/layoutDirection';
import {CAPITAL_SITES,type CapitalLot,type EmpireDestination,type CapitalQuarter} from '../../data/empireCapital';
import {fmt} from '../../theme/tokens';
import type {MaterialName,InkRole} from '../../theme/skin';
import type {PropertyMarker,PropertySceneHandle} from '../properties/propertyEngine';
import {CapitalScene} from './CapitalScene';
import {HubPlaces} from '../districts/HubPlaces';
import {SceneCameraTools} from '../districts/SceneCameraTools';
import {SceneGestureOverlay,SceneLabel} from '../districts/SceneGestureOverlay';
import {FixedUtilityRail} from '../districts/FixedUtilityRail';
import {hubUtility} from '../../data/hubNavigation';
import {SceneEntryMarker} from '../districts/SceneEntryMarker';

interface Destination {id:EmpireDestination;title:string;desc:string;material:MaterialName}
interface CapitalStat {val:string;lbl:string;ink:InkRole}
const QUARTER_ORDER:CapitalQuarter[]=['business','finance','leisure','underground'];
// Keep the everyday income destinations named when projected labels overlap.
const LABEL_ORDER:EmpireDestination[]=['properties','transport','industry','city','megaprojects','stocks','contracts','ventures','mergers','collectibles','auction','blackmarket','history'];
export const EmpireCapital=memo(function EmpireCapital({destinations,stats,income,cash,working,propertyCount=0,projectCount=0,onEnter,onList,onHome}:{
  destinations:readonly Destination[];stats:Record<EmpireDestination,CapitalStat[]>;income:number;cash:number;working:Partial<Record<EmpireDestination,boolean>>;
  onEnter:(destination:EmpireDestination)=>void;onList:()=>void;onHome:()=>void;
  propertyCount?:number;projectCount?:number;
}){
  const language=useLanguage(),theme=useSkinTheme(),insets=useSafeAreaInsets(),reduced=useReducedMotion(),scene=useRef<PropertySceneHandle>(null);
  const [size,setSize]=useState({width:0,height:0}),[headerHeight,setHeaderHeight]=useState(140),[markers,setMarkers]=useState<PropertyMarker[]>([]);
  const [quarter,setQuarter]=useState('all'),[selectedId,setSelectedId]=useState<EmpireDestination|null>(null),[query,setQuery]=useState(''),[search,setSearch]=useState(false),[failed,setFailed]=useState(false),[revision,setRevision]=useState(0);
  const [dockHeight,setDockHeight]=useState(82);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The translator reads global language; changing language must invalidate these labels.
  const visible=useMemo(()=>destinations.filter(def=>(quarter==='all'||CAPITAL_SITES[def.id].quarter===quarter)&&(!query.trim()||t(def.title).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))),[destinations,quarter,query,language.code]);
  const signature=Object.entries(working).filter(([,value])=>value).map(([key])=>key).join('|');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The structural signature contains every scene flag; counters must not rebuild the scene.
  const lots=useMemo<CapitalLot[]>(()=>destinations.map(def=>({id:def.id,working:!!working[def.id],muted:!visible.some(item=>item.id===def.id)})),[destinations,visible,signature]);
  const selected=visible.find(def=>def.id===selectedId),short=size.height>0&&size.height<600;
  const updateMarkers=useCallback((next:PropertyMarker[])=>setMarkers(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next),[]);
  const select=useCallback((id:string)=>{const destination=destinations.find(def=>def.id===id);if(destination){setSelectedId(destination.id);onEnter(destination.id);}},[destinations,onEnter]),deselect=useCallback(()=>setSelectedId(null),[]),fail=useCallback(()=>{setFailed(true);onList();},[onList]);
  return <View style={s.root} testID="empire-capital">
    <View {...directionProps('ltr',s.stage)} testID="capital-stage" onLayout={event=>{const width=Math.round(event.nativeEvent.layout.width),height=Math.round(event.nativeEvent.layout.height);setSize(old=>old.width===width&&old.height===height?old:{width,height});}}>
      {!failed&&visible.length>0&&size.width>0&&size.height>0&&<CapitalScene key={revision} ref={scene} width={size.width} height={size.height} lots={lots} dark={theme.name==='dark'} active motionEnabled={!reduced}
        topInset={headerHeight+8} bottomInset={dockHeight+12} selectedId={selected?.id??null} onSelect={select} onDeselect={deselect} onMarkers={updateMarkers} onFailure={fail}/>}
      <SceneGestureOverlay testID="capital-label-gestures" onPan={(dx,dy)=>scene.current?.pan(dx,dy)} onZoom={amount=>scene.current?.zoom(amount)}>
      {!failed&&(()=>{const named:{x:number;y:number}[]=[];return [...markers].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId)||LABEL_ORDER.indexOf(a.id as EmpireDestination)-LABEL_ORDER.indexOf(b.id as EmpireDestination)).map(marker=>{
        const def=visible.find(item=>item.id===marker.id);if(!def||hubUtility('Empire',def.id)||marker.x<22||marker.x>size.width-22||marker.y<headerHeight+12||marker.y>size.height-dockHeight-52)return null;
        const width=Math.min(116,size.width*.33),isSelected=def.id===selectedId,showName=isSelected||(named.length<6&&!named.some(point=>Math.abs(point.x-marker.x)<width&&Math.abs(point.y-marker.y)<64));
        if(showName)named.push(marker);
        return <SceneLabel key={def.id} testID={`capital-site-${def.id}`} accessibilityRole="button" accessibilityLabel={t(def.title)} accessibilityHint={t(def.desc)} accessibilityState={{selected:isSelected}} onPress={()=>select(def.id)}
          style={[s.marker,{left:Math.max(4,Math.min(size.width-(showName?width:44)-4,marker.x-(showName?width:44)/2)),top:marker.y-8,width:showName?width:44}]}>
          {showName?<T3D localize variant="buttonSm" size={13} color="#FFF4D3" stroke={0} shadow={false} align="center" numberOfLines={2} style={[s.name,{lineHeight:17,textShadowColor:'#173D2D',textShadowRadius:3,textShadowOffset:{width:0,height:1}}]}>{def.title}</T3D>:<SceneEntryMarker color={working[def.id]?'#A1DFBC':'#F4D28C'}/>}
          {showName&&stats[def.id]?.[0]&&<Caption size={10} color="#E1EBD4" numberOfLines={1} style={[s.name,{textShadowColor:'#102C22',textShadowRadius:3,textShadowOffset:{width:0,height:1}}]}>{`${t(stats[def.id][0].val)} ${t(stats[def.id][0].lbl)}`.trim()}</Caption>}
        </SceneLabel>;
      });})()}</SceneGestureOverlay>
      {(failed||!visible.length)&&<View style={[s.empty,{paddingTop:headerHeight}]}><T3D localize variant="heading" size={18}>{failed?'3D view unavailable':'No destinations found'}</T3D>
        <Btn3D label={failed?'Retry':'All districts'} material="teal" onPress={()=>{if(failed){setFailed(false);setRevision(value=>value+1);}else{setQuery('');setQuarter('all');}}}/><Btn3D label="List" material="steel" onPress={onList}/></View>}
    </View>
    <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[s.header,{paddingTop:insets.top+10}]} onLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}>
      <LinearGradient pointerEvents="none" colors={['rgba(17,45,37,.94)','rgba(17,45,37,.74)','rgba(17,45,37,0)']} locations={[0,.6,1]} style={[s.shade,{height:headerHeight+50}]}/>
      <SceneHudContent>
      <View pointerEvents="box-none" style={s.row}><IconBtn3D size={40} shape="circle" material="teal" accessibilityLabel="Return to town" icon={<House size={20} color="#FFF0CD"/>} onPress={onHome}/>
        <View pointerEvents="none" style={s.grow}><Caption localize size={10} color="#BBD3C4">Empire districts</Caption><T3D localize variant="heading" size={20} color="#FFF0CD" stroke={0} numberOfLines={2}>Empire Capital</T3D></View>
        <IconBtn3D size={38} material="steel" accessibilityLabel="Search" icon={<Search size={18} color="#FFF0CD"/>} onPress={()=>{setSearch(value=>!value);setQuery('');}}/>
        </View>
      {search?<SearchField3D value={query} onChangeText={value=>{setQuery(value);deselect();}} placeholder="Search districts" accessibilityLabel={t('Search districts')} autoFocus/>:!short&&<>
        <View pointerEvents="none" style={s.metrics}>
          {[[MapPinned,'Districts',String(visible.length)],[Building2,'Properties',propertyCount.toLocaleString()],[HardHat,'Active projects',String(projectCount)]].map(([Icon,label,value])=>{const Mark=Icon as typeof MapPinned;return <View style={s.grow} key={label as string}><View style={s.row}><Mark size={14} color="#AEC9B7"/><T3D size={16} color="#FFF0CD" stroke={0} numberOfLines={1}>{value as string}</T3D></View><Caption localize size={10} color="#BBD3C4">{label as string}</Caption></View>;})}
        </View>
        <View pointerEvents="none" style={[s.row,{gap:16}]}><View style={s.row}><Coins size={12} color="#E8C87D"/><T3D size={12} color="#E8C87D" stroke={0}>{fmt(cash)}</T3D></View><View style={s.row}><TrendingUp size={12} color="#ABD6B8"/><T3D size={12} color="#ABD6B8" stroke={0}>{fmt(income)}</T3D><Caption localize size={10} color="#ABD6B8">/sec</Caption></View></View>
      </>}
    </SceneHudContent>
    </View></SurfaceProvider>
    <FixedUtilityRail scope="Empire" places={destinations.map(def=>({id:def.id,title:def.title,description:def.desc}))}
      onOpen={select} prefix="capital" top={headerHeight+10} maxHeight={size.height-headerHeight-dockHeight-24}/>
    {!failed&&lots.length>0&&<View pointerEvents="box-none" style={[s.tools,{top:headerHeight+14}]}>
      <SceneCameraTools size={38} onZoom={amount=>scene.current?.zoom(amount)} onReset={()=>scene.current?.reset()}/>
    </View>}
    <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[s.quarters,{paddingBottom:insets.bottom+8}]} onLayout={event=>setDockHeight(Math.round(event.nativeEvent.layout.height))}>
      <LinearGradient pointerEvents="none" colors={['rgba(17,45,37,0)','rgba(17,45,37,.92)']} style={StyleSheet.absoluteFill}/>
      <HubPlaces title="Empire Capital" utilityScope="Empire" preferredId="properties" onOpen={select}
        places={destinations.filter(def=>quarter==='all'||CAPITAL_SITES[def.id].quarter===quarter)
          .sort((a,b)=>QUARTER_ORDER.indexOf(CAPITAL_SITES[a.id].quarter)-QUARTER_ORDER.indexOf(CAPITAL_SITES[b.id].quarter))
          .map(def=>({id:def.id,title:def.title,description:def.desc,working:working[def.id],
          value:stats[def.id]?.[0]?.val,label:stats[def.id]?.[0]?.lbl,
          group:CAPITAL_SITES[def.id].quarter==='business'?'Core Business':CAPITAL_SITES[def.id].quarter==='finance'?'Capital Markets':CAPITAL_SITES[def.id].quarter==='leisure'?'Prestige & Luxury':'Underground'}))}
        filters={<Tabs3D scrollable tabs={[{key:'all',label:'All districts'},{key:'business',label:'Core Business'},{key:'finance',label:'Capital Markets'},{key:'leisure',label:'Prestige & Luxury'},{key:'underground',label:'Underground'}]} active={quarter} onChange={key=>{setQuarter(key);setQuery('');deselect();}} material="teal" trackMaterial="steel"/>}/>
    </View></SurfaceProvider>
  </View>;
});
const s=StyleSheet.create({root:{flex:1,minHeight:0,overflow:'hidden',backgroundColor:'#59805F'},stage:{...StyleSheet.absoluteFillObject},header:{position:'absolute',top:0,left:0,right:0,paddingHorizontal:12,paddingBottom:12,gap:10},shade:{position:'absolute',top:0,left:0,right:0},row:{flexDirection:'row',alignItems:'center',gap:8},grow:{flex:1,minWidth:0},metrics:{flexDirection:'row',gap:18,paddingHorizontal:3},tools:{position:'absolute',right:12,gap:6},marker:{position:'absolute',minHeight:44,alignItems:'center'},name:{fontFamily:'Nunito_800ExtraBold'},dot:{width:8,height:8,borderRadius:4,marginTop:6,borderWidth:1,borderColor:'#F5EBC7'},inspector:{position:'absolute',left:12,right:12,maxWidth:480,padding:12,gap:8,borderRadius:8,borderWidth:1,borderColor:'#78917C',backgroundColor:'#183B31F5'},statRow:{flex:1,minWidth:0,flexDirection:'row',gap:10},quarters:{position:'absolute',left:0,right:0,bottom:0,paddingHorizontal:12,paddingTop:12},empty:{flex:1,justifyContent:'center',alignItems:'center',gap:12,paddingHorizontal:24}});
