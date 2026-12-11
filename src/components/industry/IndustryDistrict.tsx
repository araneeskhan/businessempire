import { SceneDockAction } from '../districts/SceneDockAction';
import { SceneHudContent } from '../districts/SceneHudContent';
import React,{memo,useCallback,useMemo,useRef,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useShallow} from 'zustand/react/shallow';
import {LinearGradient} from 'expo-linear-gradient';
import {ArrowLeft,ArrowUpRight,House,Warehouse,Truck,HardHat,Clock,TriangleAlert,Pause} from 'lucide-react-native';
import {Btn3D,Caption,IconBtn3D,Tabs3D,T3D} from '../ui3d';
import {SurfaceProvider} from '../ui3d/SurfaceContext';
import {useGameStore} from '../../store/gameStore';
import {INDUSTRY_FACILITIES} from '../../data/industry';
import {getPlayerLevel} from '../../data/properties';
import {industryFactoryLot,industryBatchProgress,nextIndustryStep,INDUSTRY_STATUS_LABELS,type IndustryLot} from '../../data/industryDistrict';
import {t,useLanguage} from '../../i18n';
import {directionProps} from '../../i18n/layoutDirection';
import {useSkinTheme} from '../../theme/skinTheme';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import {useGraphicsQuality} from '../../hooks/useGraphicsQuality';
import {useNow} from '../../context/ClockContext';
import {fmt} from '../../theme/tokens';
import {IndustryScene} from './IndustryScene';
import type {PropertyMarker,PropertySceneHandle} from '../properties/propertyEngine';
import {SceneCameraTools} from '../districts/SceneCameraTools';
import {SceneGestureOverlay,SceneLabel} from '../districts/SceneGestureOverlay';
import {SceneEntryMarker} from '../districts/SceneEntryMarker';
import { toNumberSafe } from '../../lib/num';

export type IndustryManagementTab='factories'|'warehouse'|'projects';
export const IndustryDistrict=memo(function IndustryDistrict({active,onOpenFactory,onManage,onFreight,onBack,onHome}:{
  active:boolean;onOpenFactory:(id:string)=>void;onManage:(tab:IndustryManagementTab)=>void;onFreight:()=>void;onBack?:()=>void;onHome?:()=>void;
}){
  const language=useLanguage(),theme=useSkinTheme(),insets=useSafeAreaInsets(),reducedMotion=useReducedMotion(),graphics=useGraphicsQuality(),scene=useRef<PropertySceneHandle>(null);
  const [size,setSize]=useState({width:0,height:0}),[headerHeight,setHeaderHeight]=useState(180),[markers,setMarkers]=useState<PropertyMarker[]>([]),[selectedId,setSelectedId]=useState<string|null>(null);
  const [filter,setFilter]=useState('all'),[failed,setFailed]=useState(false),[revision,setRevision]=useState(0);
  const state=useGameStore(useShallow(s=>({facilities:s.facilities,stock:s.warehouseStock,tier:s.warehouseTier,xp:s.xp,capacity:s.getWarehouseCapacity(),lastTick:s.lastIndustryTick,projects:s.megaProjects})));
  const cash=useGameStore(s=>toNumberSafe(s.money)),total=Object.values(state.stock).reduce((sum,qty)=>sum+qty,0);
  const all=useMemo<IndustryLot[]>(()=>[...INDUSTRY_FACILITIES.map(def=>industryFactoryLot(def,state.facilities[def.id],state.stock,state.capacity,total,getPlayerLevel(state.xp),state.lastTick)),
    {id:'warehouse',name:'Central Warehouse',kind:'warehouse',status:'warehouse',level:state.tier,progressMs:0,cycleMs:1,snapshotAt:state.lastTick,occupied:total,capacity:state.capacity},
    {id:'projects',name:'Mega-projects',kind:'projects',status:'projects',level:1,progressMs:0,cycleMs:1,snapshotAt:state.lastTick,projectsBuilding:Object.values(state.projects).filter(project=>project.status==='constructing').length}],
    [state.facilities,state.stock,state.capacity,state.xp,state.lastTick,state.tier,state.projects,total]);
  const lots=useMemo(()=>all.filter(lot=>filter==='all'||lot.status===filter||(filter==='blocked'&&['inputs','storage'].includes(lot.status))),[all,filter]);
  const selected=lots.find(lot=>lot.id===selectedId);
  const updateMarkers=useCallback((next:PropertyMarker[])=>setMarkers(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next),[]);
  const select=useCallback((id:string)=>{const lot=lots.find(item=>item.id===id);if(!lot)return;setSelectedId(id);scene.current?.highlight(id);if(lot.kind==='factory')onOpenFactory(id);else onManage(lot.kind==='warehouse'?'warehouse':'projects');},[lots,onOpenFactory,onManage]),deselect=useCallback(()=>{setSelectedId(null);scene.current?.highlight(null);},[]);
  const fail=useCallback(()=>setFailed(true),[]),short=size.height>0&&size.height<600;
  const blocked=all.filter(lot=>['inputs','storage'].includes(lot.status)).length,producing=all.filter(lot=>lot.status==='running').length;
  // One next step above the dock: fix a blocked line, restart a paused one, or build the next factory.
  const step=useMemo(()=>nextIndustryStep(lots),[lots]);
  const stepLabel=step?`${t('Next')}: ${t(step.lot.name)}`:'',stepHint=step?t(INDUSTRY_STATUS_LABELS[step.lot.status]):'',dockLift=step?64:0;
  return <View style={s.root} testID="industry-district">
    <View {...directionProps('ltr',s.stage)} testID="industry-district-stage" onLayout={event=>{const width=Math.round(event.nativeEvent.layout.width),height=Math.round(event.nativeEvent.layout.height);setSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});}}>
      {!failed&&lots.length>0&&size.width>0&&size.height>0&&<IndustryScene key={revision} ref={scene} width={size.width} height={size.height} lots={lots} active={active} dark={theme.name==='dark'} motionEnabled={!reducedMotion} graphics={graphics}
        topInset={headerHeight+10} bottomInset={insets.bottom+(short?90:160)+dockLift} selectedId={selected?.id??null} onSelect={select} onDeselect={deselect} onMarkers={updateMarkers} onFailure={fail}/>}
      <SceneGestureOverlay testID="industry-label-gestures" onPan={(dx,dy)=>scene.current?.pan(dx,dy)} onZoom={amount=>scene.current?.zoom(amount)}>
      {!failed&&(()=>{const occupied:{x:number;y:number}[]=[];let names=0;return [...markers].sort((a,b)=>Number(b.id===selectedId)-Number(a.id===selectedId)).map(marker=>{
        const lot=lots.find(value=>value.id===marker.id);if(!lot||marker.x<24||marker.x>size.width-24||marker.y<headerHeight+20||marker.y>size.height-insets.bottom-80-dockLift)return null;
        const width=Math.min(128,size.width*.33),named=lot.id===selectedId||(names<5&&!occupied.some(point=>Math.abs(point.x-marker.x)<width&&Math.abs(point.y-marker.y)<50));
        if(named){occupied.push(marker);names++;}
        return <SceneLabel key={lot.id} testID={`industry-lot-${lot.id}`} accessibilityRole="button" accessibilityLabel={`${t(lot.name)}, ${t(INDUSTRY_STATUS_LABELS[lot.status])}`} onPress={()=>select(lot.id)} style={[s.marker,{width:named?width:44,left:Math.max(4,Math.min(size.width-(named?width:44)-4,marker.x-(named?width:44)/2)),top:marker.y-10}]}>
          {named?<T3D localize variant="buttonSm" size={12} color="#FFF7D9" stroke={0} shadow={false} align="center" numberOfLines={2} style={[s.mapText,{textShadowColor:'#3A3024',textShadowRadius:3,textShadowOffset:{width:0,height:1}}]}>{lot.name}</T3D>:<SceneEntryMarker color={lot.status==='running'?'#8AD3AA':['inputs','storage'].includes(lot.status)?'#F0B574':'#CCD1AE'}/>}
          {lot.status==='running'?<IndustryBatch lot={lot} active={active}/>:['inputs','storage','paused'].includes(lot.status)?<View style={s.statusPin}>{lot.status==='paused'?<Pause size={10} color="#D8E4D9"/>:<TriangleAlert size={10} color="#FFD28A"/>}{named&&<Caption localize size={9} color="#FFE8B9">{INDUSTRY_STATUS_LABELS[lot.status]}</Caption>}</View>:null}
        </SceneLabel>;
      });})()}</SceneGestureOverlay>
      {(failed||!lots.length)&&<View style={[s.empty,{paddingTop:headerHeight}]}><T3D localize variant="heading" size={18}>{failed?'3D view unavailable':'No production lines here'}</T3D><Btn3D label={failed?'Retry':'All sites'} material="teal" onPress={()=>{if(failed){setFailed(false);setRevision(value=>value+1);}else setFilter('all');}}/><Btn3D label="Factories" material="steel" onPress={()=>onManage('factories')}/></View>}
    </View>
    <SurfaceProvider material="steel"><View style={[s.header,{paddingTop:insets.top+10}]} pointerEvents="box-none" onLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}>
      <LinearGradient pointerEvents="none" colors={['rgba(13,36,32,.96)','rgba(13,36,32,.84)','rgba(13,36,32,0)']} locations={[0,.65,1]} style={[s.shade,{height:headerHeight+45}]}/>
      <SceneHudContent>
      <View pointerEvents="box-none" style={[s.row,{gap:6}]}>{onBack&&<IconBtn3D size={40} shape="circle" material="steel" accessibilityLabel="Back" icon={<ArrowLeft size={20} color="#FFF1CC" style={language.rtl?{transform:[{scaleX:-1}]}:undefined}/>} onPress={onBack}/>}<View pointerEvents="none" style={s.grow}><Caption localize size={10} color="#BBD3C5">Production network</Caption><T3D localize variant="heading" size={20} color="#FFF1CC" stroke={0} numberOfLines={2}>Heavy Industry</T3D></View>{onHome&&!onBack&&<IconBtn3D size={40} shape="circle" material="teal" accessibilityLabel="Return to town" icon={<House size={18} color="#FFF1CC"/>} onPress={onHome}/>}</View>
      {!short&&<View pointerEvents="none" style={s.row}>{[[fmt(cash),'Cash on hand','#F2D48F'],[String(producing),'Producing','#ADE0BB'],[String(blocked),'Blocked','#EEC18A']].map(([value,label,color])=><View key={label} style={s.grow}><Caption localize size={10} color="#BCD1C5">{label}</Caption><T3D variant="valueSm" size={17} color={color} stroke={0}>{value}</T3D></View>)}</View>}
      <Tabs3D tabs={[{key:'all',label:'All sites'},{key:'running',label:'Producing'},{key:'paused',label:'Paused'},{key:'blocked',label:'Blocked'}]} active={filter} onChange={key=>{setFilter(key);deselect();}} material="teal" trackMaterial="steel" scrollable={size.width<600}/>
    </SceneHudContent>
    </View></SurfaceProvider>
    {!failed&&lots.length>0&&<View pointerEvents="box-none" style={[s.tools,{top:headerHeight+12}]}><SceneCameraTools size={38} onZoom={amount=>scene.current?.zoom(amount)} onReset={()=>scene.current?.reset()}/></View>}
    <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[s.dock,{bottom:insets.bottom+12}]}>{step&&<Btn3D testID="industry-next" block fullWidth material={step.kind==='blocked'?'gold':step.kind==='paused'?'blue':'green'} accessibilityLabel={stepLabel} label={step.lot.name} sublabel={stepHint} icon={step.kind==='blocked'?<TriangleAlert size={18} color="#FFFFFF"/>:<ArrowUpRight size={18} color="#FFFFFF"/>} onPress={()=>select(step.lot.id)} style={s.next} contentStyle={s.nextContent}/>}<View pointerEvents="box-none" style={s.shortcuts}><SceneDockAction label="Warehouse" icon={<Warehouse size={18} color="#F0E8C2"/>} onPress={()=>onManage('warehouse')}/><SceneDockAction label="Freight desk" caption="Freight" icon={<Truck size={18} color="#F0E8C2"/>} onPress={onFreight}/><SceneDockAction label="Mega-projects" caption="Projects" icon={<HardHat size={18} color="#F0E8C2"/>} onPress={()=>onManage('projects')}/><View pointerEvents="none" style={s.storageReadout}><Caption localize size={9} color="#BDD1C4">Warehouse</Caption><T3D size={13} color={total>=state.capacity?'#EFC28A':'#CCE6C6'} stroke={0}>{`${Math.round(total/Math.max(1,state.capacity)*100)}%`}</T3D></View></View></View></SurfaceProvider>
  </View>;
});
function IndustryBatch({lot,active,expanded=false}:{lot:IndustryLot;active:boolean;expanded?:boolean}){
  const now=useNow(1000,active),batch=industryBatchProgress(lot,now);
  return <View testID={`industry-batch-${lot.id}`} style={[s.batch,expanded&&s.expandedBatch]}><View style={s.batchText}><Clock size={11} color="#BEDEC5"/><Caption size={11} color="#E0F2D7">{batch.time}</Caption></View>{expanded&&<View style={s.track} accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:Math.round(batch.progress*100)}}><View style={[s.fill,{width:`${batch.progress*100}%`}]}/></View>}</View>;
}
const s=StyleSheet.create({root:{flex:1,minHeight:0,overflow:'hidden',backgroundColor:'#42684F'},stage:{...StyleSheet.absoluteFillObject},header:{position:'absolute',top:0,left:0,right:0,paddingHorizontal:14,paddingBottom:10,gap:10},shade:{position:'absolute',top:0,left:0,right:0},row:{flexDirection:'row',alignItems:'center',gap:10},grow:{flex:1,minWidth:0},tools:{position:'absolute',right:12,gap:6},marker:{position:'absolute',minHeight:44,alignItems:'center',gap:2},mapText:{fontFamily:'Nunito_800ExtraBold'},dot:{width:7,height:7,borderRadius:4,borderWidth:1,borderColor:'#FFF0C5',marginTop:7},statusPin:{flexDirection:'row',alignItems:'center',gap:3,paddingHorizontal:4,paddingVertical:2,borderRadius:4,backgroundColor:'#193A30DE'},inspector:{position:'absolute',left:12,right:12,maxWidth:450,padding:12,gap:7,borderWidth:1,borderColor:'#72876B',borderRadius:8,backgroundColor:'#183A32'},recipe:{minWidth:0},dock:{position:'absolute',left:12,right:12,gap:8},next:{maxWidth:450},nextContent:{justifyContent:'flex-start',paddingHorizontal:12},shortcuts:{maxWidth:450,flexDirection:'row',alignItems:'center',gap:6,padding:8,borderRadius:13,backgroundColor:'#183A32E8'},storageReadout:{flex:1,minWidth:46,alignItems:'flex-end'},batch:{paddingHorizontal:5,paddingVertical:2,borderRadius:4,backgroundColor:'#193A30DE'},batchText:{flexDirection:'row',alignItems:'center',gap:3},expandedBatch:{alignSelf:'stretch',gap:5},track:{height:4,borderRadius:2,backgroundColor:'#0E3026',overflow:'hidden'},fill:{height:4,backgroundColor:'#8ECEA5'},empty:{flex:1,alignItems:'center',justifyContent:'center',gap:12,padding:20}});
