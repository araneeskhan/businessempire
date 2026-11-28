import React,{useState} from 'react';
import {ActivityIndicator,Platform,Pressable,StyleSheet,View,type StyleProp,type ViewStyle} from 'react-native';
import {Search,X} from 'lucide-react-native';
import {Input3D,type Input3DProps} from './Input3D';
import {useInk,useSurface} from './SurfaceContext';
import {t,useLanguage} from '../../i18n';

export interface SearchField3DProps extends Omit<Input3DProps,'style'|'value'|'onChangeText'> {
  value:string;onChangeText:(value:string)=>void;loading?:boolean;style?:StyleProp<ViewStyle>;clearLabel?:string;
}
/** One surface-aware search control for scenes, lists and map overlays. */
export function SearchField3D({value,onChangeText,loading=false,style,clearLabel='Clear search',...props}:SearchField3DProps){
  useLanguage();
  const [focused,setFocused]=useState(false);
  const ink=useInk(),light=useSurface().tone==='light';
  return <View style={[s.root,{backgroundColor:light?'rgba(255,255,255,.82)':'rgba(10,35,30,.78)',borderColor:focused?ink.good:light?'#9FB4AA':'#668C7D'},style,
    Platform.OS==='web'&&focused?{outlineStyle:'solid',outlineWidth:2,outlineOffset:1,outlineColor:light?'#90B6A0':'#699A83'}as any:undefined]} testID="search-field">
    <Search size={18} color={focused?ink.good:ink.soft} pointerEvents="none"/>
    <Input3D autoCapitalize="none" autoCorrect={false} returnKeyType="search" accessibilityLabel={props.accessibilityLabel ?? props.placeholder ?? 'Search'} {...props} focusOutline={false}
      onFocus={event=>{setFocused(true);props.onFocus?.(event);}} onBlur={event=>{setFocused(false);props.onBlur?.(event);}}
      value={value} onChangeText={onChangeText} style={s.input}/>
    {loading&&<ActivityIndicator size="small" color={ink.soft} accessibilityLabel={t('Loading')}/>}
    {!!value&&<Pressable accessibilityRole="button" accessibilityLabel={t(clearLabel)} onPress={()=>onChangeText('')} disabled={props.editable === false} style={({ pressed }) => [s.clear, pressed && s.clearPressed]}>
      <X size={17} color={ink.primary}/>
    </Pressable>}
  </View>;
}
const s=StyleSheet.create({root:{minHeight:46,minWidth:0,flexDirection:'row',alignItems:'center',gap:8,paddingStart:12,borderRadius:12,borderWidth:1,borderBottomWidth:2},
  input:{flex:1,minWidth:0,height:44,fontSize:16,paddingVertical:8,paddingStart:0,paddingEnd:8},clear:{width:44,height:44,flexShrink:0,alignItems:'center',justifyContent:'center',borderRadius:10},clearPressed:{opacity:.55}});
