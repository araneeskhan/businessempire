import React from 'react';
import {StyleSheet,View} from 'react-native';
import {Modal3D,Btn3D,BodyBold,Caption,Value,Icon3D,T3D,Divider3D} from '../ui3d';
import {AmountText} from './AmountText';

export interface ReportLineItem {label:string;value:number;suffix?:string;isDeduction?:boolean;}
export interface ReportSection {title:string;icon?:string;items:ReportLineItem[];total?:number;}
interface ReportModalProps {
  visible:boolean;onClose:()=>void;title:string;subtitle?:string;icon?:string;sections:ReportSection[];
  grandTotal?:number;action:{label:string;onPress:()=>void};
}
export function ReportModal({visible,onClose,title,subtitle,icon,sections,grandTotal,action}:ReportModalProps){
  return <Modal3D visible={visible} onClose={onClose} title={title} headerTone="teal" scrollable maxWidth={560} maxBodyHeight={600}
    titleIcon={icon?<T3D size={22} stroke={0}>{icon}</T3D>:<Icon3D name="ledger" size={22} material="paper"/>}
    footer={<Btn3D label={action.label} material="teal" fullWidth onPress={()=>{action.onPress();onClose();}}/>}>
    {!!subtitle&&<Caption localize size={13}>{subtitle}</Caption>}
    {sections.map((section,index)=><View key={index} style={s.section}>
      <View style={s.heading}>{!!section.icon&&<T3D size={16} stroke={0}>{section.icon}</T3D>}<BodyBold localize size={14} style={s.label}>{section.title}</BodyBold></View>
      {section.items.map((item,row)=><View key={row} style={s.row}>
        <Caption localize size={13} ink={item.isDeduction?'bad':'soft'} style={s.label}>{item.label}</Caption>
        <View style={s.amount}><AmountText value={item.isDeduction?-Math.abs(item.value):item.value} size="body" mode={item.isDeduction?'semantic':'gold'}/>
          {!!item.suffix&&<Caption localize size={12}>{item.suffix}</Caption>}</View>
      </View>)}
      {section.total!==undefined&&<><Divider3D height={1}/><View style={s.row}><BodyBold localize size={13} style={s.label}>Subtotal</BodyBold><AmountText value={section.total} mode="gold" size="emphasized"/></View></>}
    </View>)}
    {grandTotal!==undefined&&<><Divider3D height={1}/><View style={[s.row,s.total]}><BodyBold localize size={14} style={s.label}>TOTAL EARNED</BodyBold><AmountText value={grandTotal} mode="gold" size="title"/></View></>}
  </Modal3D>;
}
const s=StyleSheet.create({section:{gap:8,paddingVertical:8},heading:{flexDirection:'row',alignItems:'center',gap:8},row:{flexDirection:'row',alignItems:'baseline',flexWrap:'wrap',columnGap:12,rowGap:3,paddingVertical:6},label:{flexGrow:1,flexShrink:1,flexBasis:100},amount:{maxWidth:'100%',flexDirection:'row',alignItems:'baseline',justifyContent:'flex-end',flexWrap:'wrap',gap:5},total:{paddingTop:6}});
