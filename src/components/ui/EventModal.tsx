import React from 'react';
import {StyleSheet,View} from 'react-native';
import {Modal3D,Slot3D,Body,T3D,materialForColor} from '../ui3d';
import {Button,type ButtonVariant} from './Button';

export interface EventModalAction {
  label:string;variant?:ButtonVariant;accentColor?:string;accentGradient?:[string,string];onPress:()=>void;
}
interface EventModalProps {
  visible:boolean;onClose?:()=>void;icon?:string|React.ReactElement;iconBgColors?:[string,string];
  title:string;description:string;actions:EventModalAction[];accentColor?:string;
}
export function EventModal({visible,onClose,icon,iconBgColors,title,description,actions,accentColor}:EventModalProps){
  const material=materialForColor(accentColor??iconBgColors?.[1],'blue');
  return <Modal3D visible={visible} onClose={onClose} dismissible={!!onClose} title={title} headerTone={material} scrollable
    footer={<View style={s.actions}>{actions.map((action,index)=><Button key={index} label={action.label} variant={action.variant}
      accentColor={action.accentColor??accentColor} accentGradient={action.accentGradient} fullWidth onPress={action.onPress}/>)}</View>}>
    {icon!==undefined&&<View style={s.icon}><Slot3D size={64} material={material}
      icon={typeof icon==='string'?<T3D size={30} stroke={0}>{icon}</T3D>:icon}/></View>}
    <Body localize size={14}>{description}</Body>
  </Modal3D>;
}
const s=StyleSheet.create({actions:{gap:8},icon:{alignItems:'center',paddingVertical:8}});
