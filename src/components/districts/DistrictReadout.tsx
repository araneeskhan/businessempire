import React from 'react';
import {StyleSheet,View} from 'react-native';
import {Activity,Coins,Flame,Landmark,Medal,ShieldCheck,Star,Swords,TrendingUp,TriangleAlert,Users,Zap,Building2,BookOpen,HardHat,CalendarDays,Trophy} from 'lucide-react-native';
import {Caption,T3D} from '../ui3d';
import {t,useLanguage} from '../../i18n';
import {directionProps} from '../../i18n/layoutDirection';
import type {OperationalDistrict} from '../../data/operationalDistricts';

export interface HubMetric {label:string;value:string;warning?:boolean;progress?:number;}
const PALETTE={Army:{accent:'#D6C891',ink:'#F6F0DA'},Crime:{accent:'#EDB5AA',ink:'#FFF0E5'},Legal:{accent:'#B7DFCC',ink:'#F4F2DB'},Portfolio:{accent:'#B8DFE1',ink:'#F5F3DE'},HQ:{accent:'#EBD492',ink:'#FFF4D7'},City:{accent:'#BDE5BF',ink:'#F6F3D8'},Square:{accent:'#EFD99A',ink:'#FFF4DE'}};
const ICONS={Army:[Users,Swords,Activity],Crime:[Flame,Zap,Coins],Legal:[ShieldCheck,Landmark,TriangleAlert],Portfolio:[TrendingUp,Coins,Medal],HQ:[Coins,Star,Medal],City:[Building2,HardHat,BookOpen],Square:[Trophy,CalendarDays,Landmark]};

function Metric({metric,district,index,lead=false}:{metric:HubMetric;district:OperationalDistrict;index:number;lead?:boolean}){
  const palette=PALETTE[district],Icon=ICONS[district][index]??Coins,color=metric.warning?'#FFC0A6':palette.accent;
  return <View style={[s.metric,lead&&s.lead]} testID={`district-metric-${index}`}>
    <View style={s.labelRow}><Icon size={12} color={color}/><Caption localize size={10} color={color} style={s.label}>{metric.label}</Caption></View>
    <T3D variant="value" size={lead?27:18} stroke={0} color={metric.warning?'#FFC0A6':palette.ink} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.65} style={s.number}>{metric.value}</T3D>
  </View>;
}

function Gauge({metric,district}:{metric:HubMetric;district:OperationalDistrict}){
  if(metric.progress===undefined||!Number.isFinite(metric.progress))return null;
  const ratio=Math.max(0,Math.min(1,metric.progress)),color=metric.warning?'#F49377':PALETTE[district].accent;
  return <View accessibilityRole="progressbar" accessibilityLabel={t(metric.label)} accessibilityValue={{min:0,max:100,now:Math.round(ratio*100)}} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio*100)} style={s.track} testID="district-readout-gauge">
    <View style={[s.fill,{width:`${ratio*100}%`,backgroundColor:color}]}/>
    <View pointerEvents="none" style={s.ticks}>{Array.from({length:9},(_,index)=><View key={index} style={s.tick}/>)}</View>
  </View>;
}

/** Readouts use actual values only; gauges require an explicit normalized value. */
export function DistrictReadout({district,metrics}:{district:OperationalDistrict;metrics:readonly HubMetric[]}){
  const language=useLanguage(),rows=metrics.slice(0,3),[primary,...secondary]=rows;
  if(!primary)return null;
  const palette=PALETTE[district];
  return <View pointerEvents="none" {...directionProps(language.rtl?'rtl':'ltr',[s.root,district==='Army'&&s.command])} testID={`district-readout-${district}`}>
    {district==='City'||district==='Square'?<>
      <View style={s.civicLead}><View style={[s.civicBadge,{borderColor:palette.accent}]}>{district==='City'?<Building2 size={22} color={palette.accent}/>:<Trophy size={22} color={palette.accent}/>}</View><View style={s.primary}><Metric metric={primary} district={district} index={0} lead/><Gauge metric={primary} district={district}/></View></View>
      <View style={s.civicResources}>{secondary.map((metric,index)=><View key={metric.label} style={s.primary}><Metric metric={metric} district={district} index={index+1}/></View>)}</View>
    </>:district==='Army'?<>
      <View style={[s.rule,{backgroundColor:palette.accent}]}/>
      <View style={s.commandRow}>{rows.map((metric,index)=><View key={metric.label} style={[s.commandCell,index>0&&s.commandDivider]}><Metric metric={metric} district={district} index={index}/><View style={[s.signal,{backgroundColor:metric.warning?'#F49377':palette.accent}]}/></View>)}</View>
    </>:district==='Legal'?<View style={s.legalRow}>
      <View style={s.seal}><ShieldCheck size={26} color={palette.accent}/><View style={s.sealRim}/></View>
      <View style={s.primary}><Metric metric={primary} district={district} index={0} lead/><Gauge metric={primary} district={district}/></View>
      <View style={s.ledger}>{secondary.map((metric,index)=><Metric key={metric.label} metric={metric} district={district} index={index+1}/>)}</View>
    </View>:district==='Crime'?<>
      <View style={s.caseRow}><View style={s.primary}><Metric metric={primary} district={district} index={0} lead/></View><View style={s.caseDetails}>{secondary.map((metric,index)=><View key={metric.label} style={s.primary}><Metric metric={metric} district={district} index={index+1}/></View>)}</View></View>
      <Gauge metric={primary} district={district}/>
    </>:district==='Portfolio'?<View style={s.financeRow}>
      <View style={[s.primary,s.balance]}><Metric metric={primary} district={district} index={0} lead/></View>
      <View style={s.ledger}>{secondary.map((metric,index)=><View key={metric.label} style={s.ledgerLine}><Metric metric={metric} district={district} index={index+1}/></View>)}</View>
    </View>:<>
      <View style={s.treasury}><View style={s.coin}><Coins size={24} color={palette.accent}/></View><View style={s.primary}><Metric metric={primary} district={district} index={0} lead/></View></View>
      <View style={s.resourceRow}>{secondary.map((metric,index)=><View key={metric.label} style={s.resource}><Metric metric={metric} district={district} index={index+1}/></View>)}</View>
    </>}
  </View>;
}

const s=StyleSheet.create({
  root:{maxWidth:600,gap:8,paddingHorizontal:4,paddingTop:3},metric:{minWidth:0,gap:2},lead:{gap:1},
  labelRow:{flexDirection:'row',alignItems:'center',gap:5,minHeight:16},label:{flexShrink:1},number:{fontVariant:['tabular-nums'],textShadowColor:'#10271FD9',textShadowOffset:{width:0,height:2},textShadowRadius:1},
  primary:{flex:1,minWidth:0,gap:6},rule:{height:2,opacity:.6},command:{paddingTop:0},commandRow:{flexDirection:'row',paddingTop:5},
  commandCell:{flex:1,minWidth:0,paddingHorizontal:8,gap:9},commandDivider:{borderStartWidth:1,borderColor:'#C5D3B52E'},signal:{height:2,width:22,opacity:.8},
  track:{height:6,borderRadius:2,backgroundColor:'#10271FC9',borderTopWidth:1,borderColor:'#091C16',overflow:'hidden'},fill:{height:'100%',borderBottomWidth:1,borderColor:'#FFFFFF3D'},
  ticks:{...StyleSheet.absoluteFillObject,flexDirection:'row',justifyContent:'space-evenly'},tick:{width:1,height:'100%',backgroundColor:'#10271F8A'},
  caseRow:{flexDirection:'row',alignItems:'center',gap:18},caseDetails:{flexDirection:'row',gap:16,flex:1.35,minWidth:0},
  legalRow:{flexDirection:'row',alignItems:'center',gap:12},seal:{width:48,height:48,borderRadius:24,backgroundColor:'#173E34',borderWidth:2,borderColor:'#A9C7A285',borderBottomWidth:4,alignItems:'center',justifyContent:'center'},
  sealRim:{position:'absolute',top:4,bottom:4,left:4,right:4,borderRadius:20,borderWidth:1,borderColor:'#A9C7A233'},
  ledger:{flex:1,minWidth:0,gap:7,borderStartWidth:1,borderColor:'#C5D3B540',paddingStart:12},financeRow:{flexDirection:'row',alignItems:'center',gap:16},balance:{flex:1.3},ledgerLine:{paddingBottom:4,borderBottomWidth:1,borderColor:'#C5D3B524'},
  treasury:{flexDirection:'row',alignItems:'center',gap:10},coin:{width:42,height:42,borderRadius:21,backgroundColor:'#4C5130',borderWidth:1,borderColor:'#EBD49280',borderBottomWidth:4,alignItems:'center',justifyContent:'center'},
  resourceRow:{flexDirection:'row',gap:20,borderTopWidth:1,borderColor:'#EBD49233',paddingTop:6},resource:{flex:1,minWidth:0},
  civicLead:{flexDirection:'row',alignItems:'center',gap:10},civicBadge:{width:42,height:44,borderWidth:1,borderBottomWidth:4,borderRadius:8,backgroundColor:'#294D3EDD',alignItems:'center',justifyContent:'center'},
  civicResources:{flexDirection:'row',gap:20,paddingTop:5,borderTopWidth:1,borderColor:'#C5D3B533'},
});
