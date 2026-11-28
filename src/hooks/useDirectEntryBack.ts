import { useCallback } from 'react';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';

/** Direct dashboard links return home; normal district navigation returns to the hub. */
export function useDirectEntryBack(openHub:()=>void) {
  const navigation=useNavigation<any>(),route=useRoute();
  const direct=!!(route.params as {townEntry?:string}|undefined)?.townEntry;
  useFocusEffect(useCallback(()=>()=>{navigation.setParams({townEntry:undefined});},[navigation]));
  return useCallback(()=>{if(direct)navigation.navigate('Dashboard',{view:'town'});else openHub();},[direct,navigation,openHub]);
}
