import React,{createContext,useCallback,useContext,useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,StyleSheet,View} from 'react-native';
import Animated,{useAnimatedStyle,useSharedValue,withTiming} from 'react-native-reanimated';
import {Landmark} from 'lucide-react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {T3D,Caption} from './T3D';
import {useSkinTheme} from '../../theme/skinTheme';
import {useReducedMotion} from '../../hooks/useReducedMotion';
import {duration} from '../../theme/motion';
import {afterPaint} from '../../lib/afterPaint';
import {t,useLanguage} from '../../i18n';

const ignoreReady=()=>{};
const ReadyContext=createContext(ignoreReady);
export function useTransitionReady(){return useContext(ReadyContext);}
/** Lets a screen hear when a 3D scene has drawn its first frame (TownHub's fade-in). */
export const SceneReadyProvider=ReadyContext.Provider;

export function ScreenTransition({transitionKey,label,waitForScene=false,compact=false,children}:{
  transitionKey:string;label:string;waitForScene?:boolean;compact?:boolean;children:React.ReactNode;
}){
  useLanguage();const theme=useSkinTheme(),reduced=useReducedMotion(),dark=theme.name==='dark';
  const [prepared,setPrepared]=useState<string|null>(null),[revealed,setRevealed]=useState<string|null>(null),[overlay,setOverlay]=useState<string|null>(transitionKey);
  const current=useRef(transitionKey);current.current=transitionKey;
  const release=useRef<(()=>void)|null>(null),requested=useRef<string|null>(null),opacity=useSharedValue(0);
  const ready=useCallback(()=>{
    if(current.current!==transitionKey||requested.current===transitionKey)return;
    requested.current=transitionKey;
    release.current=afterPaint(()=>{if(current.current===transitionKey)setRevealed(transitionKey);});
  },[transitionKey]);
  useEffect(()=>{
    requested.current=null;release.current?.();opacity.value=0;setOverlay(transitionKey);setRevealed(null);
    const cancel=afterPaint(()=>setPrepared(transitionKey));
    return()=>{cancel();release.current?.();release.current=null;};
  },[transitionKey,opacity]);
  useEffect(()=>{
    if(prepared!==transitionKey)return;
    if(!waitForScene){ready();return;}
    // A missing graphics callback must never trap the player behind the veil.
    const watchdog=setTimeout(ready,duration.slow*10);return()=>clearTimeout(watchdog);
  },[prepared,transitionKey,waitForScene,ready]);
  useEffect(()=>{
    if(revealed!==transitionKey)return;
    opacity.value=withTiming(1,{duration:reduced?0:duration.fast});
    if(reduced){setOverlay(null);return;}
    const timer=setTimeout(()=>setOverlay(key=>key===transitionKey?null:key),duration.fast);return()=>clearTimeout(timer);
  },[revealed,transitionKey,reduced,opacity]);
  const contentStyle=useAnimatedStyle(()=>({opacity:opacity.value,transform:[{translateY:reduced?0:(1-opacity.value)*5}]}));
  const veilStyle=useAnimatedStyle(()=>({opacity:1-opacity.value}));
  const value=useMemo(()=>ready,[ready]),loading=revealed!==transitionKey;
  return <View style={[s.root,compact&&s.compact]} testID="screen-transition" accessibilityState={{busy:loading}}>
    <ReadyContext.Provider value={value}>
      {prepared===transitionKey&&<Animated.View testID="transition-content" style={[compact?s.compactContent:s.content,contentStyle]} pointerEvents={loading?'none':'auto'} accessibilityElementsHidden={loading} importantForAccessibility={loading?'no-hide-descendants':'auto'}>{children}</Animated.View>}
    </ReadyContext.Provider>
    {(overlay===transitionKey||prepared!==transitionKey)&&<Animated.View testID="transition-veil" style={[s.veil,veilStyle,{backgroundColor:dark?'#183B31':'#E0E9DA'},prepared!==transitionKey&&{opacity:1}]} pointerEvents="auto" accessibilityRole="progressbar" accessibilityLabel={t('Loading')}>
      <LinearGradient pointerEvents="none" colors={dark?['#294D40','#142E29']:['#E6EDDA','#C9DACE']} style={StyleSheet.absoluteFill}/>
      <View style={s.identity}><Landmark size={compact?25:38} color={dark?'#E4C680':'#6B8057'} strokeWidth={1.5}/>
        {!compact&&<T3D localize variant="heading" size={20} stroke={0} color={dark?'#FFF0CC':'#29493A'} align="center" numberOfLines={2}>{label}</T3D>}
        <View style={s.loading}>{!reduced&&<ActivityIndicator size="small" color={dark?'#C9DBBF':'#52755E'}/>}<Caption localize size={12} color={dark?'#C9DBBF':'#52755E'}>Loading</Caption></View>
      </View>
    </Animated.View>}
  </View>;
}
const s=StyleSheet.create({root:{flex:1,minHeight:0,position:'relative'},content:{flex:1,minHeight:0},compact:{flex:undefined,minHeight:120},compactContent:{minHeight:120},veil:{...StyleSheet.absoluteFillObject,alignItems:'center',justifyContent:'center',zIndex:20},identity:{alignItems:'center',gap:14,maxWidth:320,padding:20},loading:{flexDirection:'row',alignItems:'center',gap:8}});
