import { SceneDockAction } from '../districts/SceneDockAction';
import { SceneHudContent } from '../districts/SceneHudContent';
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, ArrowUpRight, House, Fuel, Route, Users, Globe, Wrench, TriangleAlert } from 'lucide-react-native';
import { Btn3D, Caption, IconBtn3D, Tabs3D, T3D } from '../ui3d';
import { SurfaceProvider } from '../ui3d/SurfaceContext';
import { useGameStore } from '../../store/gameStore';
import { FLEET_CATALOG, calcFleetCost, type FleetCategory } from '../../data/transportation';
import { TRANSPORT_ZONES, nextTransportStep, type TransportLot } from '../../data/transportDistrict';
import { t, useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';
import { useSkinTheme } from '../../theme/skinTheme';
import { fmt } from '../../theme/tokens';
import { useNow } from '../../context/ClockContext';
import { TransportScene } from './TransportScene';
import type { PropertyMarker, PropertySceneHandle } from '../properties/propertyEngine';
import { SceneCameraTools } from '../districts/SceneCameraTools';
import { SceneGestureOverlay, SceneLabel } from '../districts/SceneGestureOverlay';
import { SceneEntryMarker } from '../districts/SceneEntryMarker';
import { SceneWarningBadge } from '../districts/SceneWarningBadge';
import { toNumberSafe } from '../../lib/num';

export type TransportManagementTab = 'overview' | 'fleet' | 'routes' | 'drivers' | 'upgrades' | 'regions' | 'hubs';
export const TransportDistrict = memo(function TransportDistrict({ active, onOpenFleet, onManage, onBack, onHome }: {
  active: boolean; onOpenFleet: (id:string)=>void; onManage:(tab:TransportManagementTab)=>void; onBack?:()=>void; onHome?:()=>void;
}) {
  const language=useLanguage();
  const theme=useSkinTheme(),insets=useSafeAreaInsets(),scene=useRef<PropertySceneHandle>(null);
  const [size,setSize]=useState({width:0,height:0}),[headerHeight,setHeaderHeight]=useState(180),[markers,setMarkers]=useState<PropertyMarker[]>([]);
  const [category,setCategory]=useState<'all'|FleetCategory>('all'),[selectedId,setSelectedId]=useState<string|null>(null),[failed,setFailed]=useState(false),[revision,setRevision]=useState(0);
  const fleets=useGameStore(s=>s.ownedFleets),regions=useGameStore(s=>s.unlockedRegions),jobs=useGameStore(s=>s.fleetUpgradeJobs),seized=useGameStore(s=>s.seizedFleets);
  const cash=useGameStore(s=>toNumberSafe(s.money)),income=useGameStore(s=>s.transportIncomePerSec()),fuel=useGameStore(s=>s.fuelReserve),capacity=useGameStore(s=>s.fuelCapacity);
  const lots=useMemo<TransportLot[]>(()=>FLEET_CATALOG.filter(def=>category==='all'||def.category===category).map(def=>({
    id:def.id,name:def.name,category:def.category,count:fleets[def.id]?.count??0,level:fleets[def.id]?.level??0,
    locked:regions.length<def.requiresRegions,seized:seized.includes(def.id),working:!!jobs[def.id],completesAt:jobs[def.id]?.completesAt,
  })),[category,fleets,regions,seized,jobs]);
  const selected=lots.find(lot=>lot.id===selectedId);
  const updateMarkers=useCallback((next:PropertyMarker[])=>setMarkers(previous=>JSON.stringify(previous)===JSON.stringify(next)?previous:next),[]);
  const select=useCallback((id:string)=>{if(!lots.some(lot=>lot.id===id))return;setSelectedId(id);scene.current?.highlight(id);onOpenFleet(id);},[lots,onOpenFleet]);
  const deselect=useCallback(()=>{setSelectedId(null);scene.current?.highlight(null);},[]);
  const fail=useCallback(()=>setFailed(true),[]),short=size.height>0&&size.height<600;
  const units=Object.values(fleets).reduce((sum,fleet)=>sum+(fleet?.count??0),0);
  const activeUnits=Object.entries(fleets).reduce((sum,[id,fleet])=>sum+(seized.includes(id)?0:(fleet?.count??0)),0);
  const outOfFuel = activeUnits > 0 && fuel <= 0;
  const lowFuel = activeUnits > 0 && !outOfFuel && capacity > 0 && fuel / capacity < .2;
  // One growth step above the dock; a fuel warning (in the header) outranks it.
  const step = useMemo(() => outOfFuel || lowFuel ? null : nextTransportStep(lots, cash, lot => {
    const def = FLEET_CATALOG.find(item => item.id === lot.id); return def ? calcFleetCost(def, lot.count) : Infinity;
  }), [lots, cash, outOfFuel, lowFuel]);
  const stepName = step ? t(step.lot.name) : '';
  const stepTitle = step?.kind === 'first' ? t('Buy your first vehicle') : stepName;
  const stepHint = step?.kind === 'first' ? stepName : t('New vehicle type');
  const stepLabel = step ? `${t('Next')}: ${stepName}` : '';
  const dockLift = step ? 64 : 0;
  return <View style={s.root} testID="transport-district">
    <View {...directionProps('ltr',s.stage)} testID="transport-district-stage" onLayout={event=>{
      const width=Math.round(event.nativeEvent.layout.width),height=Math.round(event.nativeEvent.layout.height);
      setSize(previous=>previous.width===width&&previous.height===height?previous:{width,height});
    }}>
      {!failed&&size.width>0&&size.height>0&&<TransportScene key={revision} ref={scene} lots={lots} width={size.width} height={size.height}
        topInset={headerHeight+10} bottomInset={insets.bottom+(short?90:165)+dockLift} dark={theme.name==='dark'} active={active}
        selectedId={selected?.id??null} onSelect={select} onDeselect={deselect} onMarkers={updateMarkers} onFailure={fail}/>}
      <SceneGestureOverlay testID="transport-label-gestures" onPan={(dx,dy)=>scene.current?.pan(dx,dy)} onZoom={amount=>scene.current?.zoom(amount)}>
      {!failed&&markers.map(marker=>{
        const lot=lots.find(value=>value.id===marker.id);if(!lot||marker.x<24||marker.x>size.width-24||marker.y<headerHeight+16||marker.y>size.height-78-insets.bottom-dockLift)return null;
        const zoneLabel=category==='all'&&lot.id!==selectedId&&lots.find(value=>value.category===lot.category)?.id===lot.id;
        const named=lot.id===selectedId||category!=='all'||zoneLabel;const width=named?Math.min(114,size.width*.31):44;
        const fuelWarning = outOfFuel && lot.count > 0 && !lot.seized;
        return <SceneLabel key={lot.id} testID={`transport-lot-${lot.id}`} accessibilityRole="button" accessibilityLabel={t(lot.name)} accessibilityHint={fuelWarning ? t('Out of fuel') : undefined} onPress={()=>select(lot.id)}
          style={[s.marker,{left:Math.max(4,Math.min(size.width-width-4,marker.x-width/2)),top:marker.y-8,width}]}>
          {fuelWarning&&<SceneWarningBadge label="Out of fuel" testID={`transport-fuel-warning-${lot.id}`}/>}
          {named?<T3D localize variant="buttonSm" size={lot.id===selectedId?13:12} color="#FFF8DD" stroke={0} shadow={false} align="center" numberOfLines={2} style={[s.mapText,{textShadowColor:'#173D2D',textShadowRadius:3,textShadowOffset:{width:0,height:1}}]}>{zoneLabel?TRANSPORT_ZONES.find(zone=>zone.id===lot.category)!.name:lot.name}</T3D>:<SceneEntryMarker color={lot.locked?'#A8B8B1':lot.seized?'#D28B78':lot.count?'#82CCB0':'#F1D393'}/>}
          {lot.working&&<TransportWorkPin lot={lot} active={active}/>}
        </SceneLabel>;
      })}</SceneGestureOverlay>
      {failed&&<View style={[s.empty,{paddingTop:headerHeight}]}><T3D localize variant="heading" size={18}>3D view unavailable</T3D><Btn3D label="Retry" material="teal" onPress={()=>{setFailed(false);setRevision(value=>value+1);}}/><Btn3D label="Fleet" material="steel" onPress={()=>onManage('fleet')}/></View>}
    </View>
    <SurfaceProvider material="steel"><View style={[s.header,{paddingTop:insets.top+10}]} pointerEvents="box-none" onLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}>
      <LinearGradient pointerEvents="none" colors={['rgba(13,36,32,.96)','rgba(13,36,32,.84)','rgba(13,36,32,0)']} locations={[0,.65,1]} style={[s.shade,{height:headerHeight+45}]}/>
      <SceneHudContent>
      <View pointerEvents="box-none" style={s.row}>{onBack&&<IconBtn3D size={40} shape="circle" material="steel" accessibilityLabel="Back" icon={<ArrowLeft size={20} color="#FFF0CC" style={language.rtl?{transform:[{scaleX:-1}]}:undefined}/>} onPress={onBack}/>}
        <View pointerEvents="none" style={s.grow}><Caption localize size={10} color="#BBD4C9">Logistics</Caption><T3D localize variant="heading" size={22} color="#FFF1CC" stroke={0} numberOfLines={1} adjustsFontSizeToFit>Transportation</T3D></View>
        {onHome&&!onBack&&<IconBtn3D size={40} shape="circle" material="teal" accessibilityLabel="Return to town" icon={<House size={18} color="#FFF0CC"/>} onPress={onHome}/>}
      </View>
      {!short&&<View pointerEvents="none" style={s.row}>{[[fmt(cash),'Cash on hand','#F8D58B'],[String(units),'Fleet Units','#FFFFFF'],[fmt(income),'Income/sec','#A9DEB9']].map(([value,label,color])=><View key={label} style={s.grow}><Caption localize size={10} color="#BDD3C7">{label}</Caption><T3D size={17} color={color} stroke={0} numberOfLines={1} adjustsFontSizeToFit>{value}</T3D></View>)}</View>}
      {outOfFuel&&<Btn3D testID="transport-out-of-fuel" label="Out of fuel" sublabel="Open fuel market" size="sm" material="gold" fullWidth
        icon={<TriangleAlert size={18} color="#613C15"/>} onPress={()=>onManage('overview')}/>}
      {lowFuel&&<Btn3D testID="transport-low-fuel" label="Low fuel" sublabel="Open fuel market" size="sm" material="gold" fullWidth
        icon={<TriangleAlert size={18} color="#613C15"/>} onPress={()=>onManage('overview')}/>}
      <Tabs3D tabs={[{key:'all',label:'All'},{key:'road',label:'Road'},{key:'rail',label:'Rail'},{key:'air',label:'Air'},{key:'sea',label:'Sea'}]} active={category} onChange={key=>{setCategory(key as typeof category);deselect();}} material="teal" trackMaterial="steel"/>
    </SceneHudContent>
    </View></SurfaceProvider>
    {!failed&&<View pointerEvents="box-none" style={[s.tools,{top:headerHeight+12}]}><SceneCameraTools size={38} onZoom={amount=>scene.current?.zoom(amount)} onReset={()=>scene.current?.reset()}/></View>}
    <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[s.dock,{bottom:insets.bottom+12}]}>
      {step&&<Btn3D testID="transport-next" block fullWidth material="green" accessibilityLabel={stepLabel} label={stepTitle} sublabel={stepHint}
        icon={<ArrowUpRight size={18} color="#FFFFFF"/>} onPress={()=>select(step.lot.id)} style={s.next} contentStyle={s.nextContent}/>}
      <View pointerEvents="box-none" style={s.shortcuts}>
      {[[Fuel,'Fuel',()=>onManage('overview')],[Route,'Routes',()=>onManage('routes')],[Users,'Drivers',()=>onManage('drivers')],[Globe,'Regions',()=>onManage('regions')]].map(([Icon,label,onPress])=>{
        const Mark=Icon as typeof Fuel;return <SceneDockAction key={label as string} label={label as string} icon={<Mark size={18} color="#F1E7BD"/>} onPress={onPress as ()=>void}/>;
      })}
      <View pointerEvents="none" style={s.fuelReadout}><Caption localize size={9} color={outOfFuel||lowFuel?'#FFD28A':'#BDD3C7'}>{outOfFuel?'Out of fuel':lowFuel?'Low fuel':'Fuel Reserve'}</Caption><T3D size={13} color={fuel>0?'#D0E9C9':'#F2B8AA'} stroke={0}>{Math.round(capacity>0?fuel/capacity*100:0)}%</T3D></View>
      </View>
    </View></SurfaceProvider>
  </View>;
});
function TransportWorkPin({lot,active}:{lot:TransportLot;active:boolean}) {
  const now=useNow(1000,active),seconds=Math.max(0,Math.ceil(((lot.completesAt??now)-now)/1000));
  return <View style={s.work} testID={`transport-work-${lot.id}`}><Wrench size={12} color="#F3CE77"/><Caption size={11} color="#FFE8A8">{`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`}</Caption></View>;
}
const s=StyleSheet.create({
  root:{flex:1,minHeight:0,overflow:'hidden',backgroundColor:'#42684F'},stage:{...StyleSheet.absoluteFillObject},
  header:{position:'absolute',top:0,left:0,right:0,gap:10,paddingHorizontal:14,paddingBottom:10},shade:{position:'absolute',top:0,left:0,right:0},
  row:{flexDirection:'row',alignItems:'center',gap:10},grow:{flex:1,minWidth:0},tools:{position:'absolute',right:12,gap:6},
  marker:{position:'absolute',minHeight:44,alignItems:'center',gap:2},dot:{width:7,height:7,borderRadius:4,borderWidth:1,borderColor:'#F1ECD4',marginTop:5},
  mapText:{fontFamily:'Nunito_800ExtraBold',textShadowColor:'#183D31',textShadowRadius:2,textShadowOffset:{width:0,height:1}},
  inspector:{position:'absolute',left:12,right:12,maxWidth:440,padding:12,gap:8,borderRadius:8,borderWidth:1,borderColor:'#72866A',backgroundColor:'#183A32'},
  dock:{position:'absolute',left:12,right:12,gap:8},next:{maxWidth:440},nextContent:{justifyContent:'flex-start',paddingHorizontal:12},
  shortcuts:{maxWidth:440,flexDirection:'row',alignItems:'center',gap:6,padding:8,borderRadius:13,backgroundColor:'#183A32E8'},fuelReadout:{flex:1,minWidth:42,alignItems:'flex-end'},
  work:{flexDirection:'row',alignItems:'center',gap:4,backgroundColor:'#193B30D9',paddingHorizontal:5,paddingVertical:2,borderRadius:4,alignSelf:'flex-start'},
  empty:{flex:1,alignItems:'center',justifyContent:'center',gap:12,padding:20},
});
