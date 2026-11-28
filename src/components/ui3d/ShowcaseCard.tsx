import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T3D } from './T3D';

/** A collectible-style frame for existing game artwork and real item details. */
export function ShowcaseCard({title,subtitle,art,accent='#C9A967',compact=false,children,testID}:{
  title:string;subtitle?:string;art:ReactNode;accent?:string;compact?:boolean;children?:ReactNode;testID?:string;
}){
  return <View testID={testID} style={[s.frame,{borderColor:accent},compact&&s.compactFrame]}>
    <LinearGradient colors={['#446759','#203C34','#172C27']} style={[s.stage,compact&&s.compactStage]}>
      <View pointerEvents="none" style={[s.innerBorder,{borderColor:accent}]} />
      <View style={s.art}>{art}</View>
    </LinearGradient>
    <View style={[s.ribbon,{borderColor:accent}]}>
      <T3D localize variant="heading" size={compact?15:18} color="#263B32" stroke={0} align="center" numberOfLines={2} adjustsFontSizeToFit style={s.title}>{title}</T3D>
      {!!subtitle&&<T3D localize variant="caption" size={11} color="#596B5C" stroke={0} align="center" numberOfLines={2} style={s.subtitle}>{subtitle}</T3D>}
    </View>
    {!!children&&<View style={s.details}>{children}</View>}
  </View>;
}
const s=StyleSheet.create({
  frame:{width:'100%',borderWidth:2,borderBottomWidth:4,borderRadius:14,backgroundColor:'#213A32',overflow:'hidden',shadowColor:'#13241C',shadowOpacity:.25,shadowRadius:5,shadowOffset:{width:0,height:3},elevation:3},
  compactFrame:{borderRadius:10,borderWidth:1,borderBottomWidth:3},
  stage:{minHeight:144,justifyContent:'center',padding:8},compactStage:{minHeight:104,padding:5},
  innerBorder:{...StyleSheet.absoluteFillObject,margin:5,borderWidth:StyleSheet.hairlineWidth,borderRadius:9,opacity:.65},
  art:{alignItems:'center',justifyContent:'center',width:'100%',minWidth:0},
  ribbon:{marginHorizontal:7,marginTop:-5,paddingHorizontal:8,paddingVertical:7,borderRadius:7,borderWidth:1,borderBottomWidth:2,backgroundColor:'#F0E4C7',gap:2},
  title:{fontFamily:'Nunito_800ExtraBold',lineHeight:22},subtitle:{fontFamily:'Nunito_600SemiBold',lineHeight:15},
  details:{padding:10,gap:8},
});
