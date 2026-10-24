import React from 'react';
import {Image,StyleSheet,View,type ImageSourcePropType} from 'react-native';
import {Gift,Check} from 'lucide-react-native';
import {Modal3D,Btn3D,Slot3D,ValueSm} from '../ui3d';
import {LocalizedMessage} from '../../i18n/LocalizedText';

export interface RewardItem {
  id:string;
  icon:ImageSourcePropType|null;
  quantity:number|string;
}
export interface RewardsModalProps {visible:boolean;rewards:RewardItem[];onClaim:()=>void;}

export function RewardsModal({visible,rewards,onClaim}:RewardsModalProps){
  return <Modal3D visible={visible} onClose={onClaim} title="REWARDS" headerTone="gold" scrollable
    titleIcon={<Gift size={18} color="#FFFFFF"/>}
    footer={<Btn3D label="Claim" material="gold" fullWidth icon={<Check size={18} color="#FFFFFF"/>} onPress={onClaim}/>}>
    <View style={s.grid}>{rewards.map((reward,index)=><View key={reward.id||index} style={s.reward}>
      <Slot3D size={64} material="gold" icon={reward.icon?<Image source={reward.icon} style={s.icon}/>:<Gift size={30} color="#FFFFFF"/>}/>
      <ValueSm size={16} numberOfLines={2} align="center"><LocalizedMessage message="x{{v1}}" values={{v1:reward.quantity}}/></ValueSm>
    </View>)}</View>
  </Modal3D>;
}
const s=StyleSheet.create({grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:16},reward:{width:96,minHeight:100,alignItems:'center',gap:10},icon:{width:44,height:44,resizeMode:'contain'}});
