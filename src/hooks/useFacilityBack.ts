import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

/** The most recently opened focused page handles Android Back first. */
export function useFacilityBack(enabled:boolean,onBack:()=>void) {
  const focused=useIsFocused(),callback=useRef(onBack);
  callback.current=onBack;
  useEffect(()=>{
    if(!enabled||!focused)return;
    const sub=BackHandler.addEventListener('hardwareBackPress',()=>{callback.current();return true;});
    return()=>sub.remove();
  },[enabled,focused]);
}
