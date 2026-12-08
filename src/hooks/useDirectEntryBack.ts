import { useCallback } from 'react';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';

/**
 * Back from a section returns to the city (round 50: there are no district maps
 * to return to any more). `_openHub` is kept so call sites need not change.
 */
export function useDirectEntryBack(_openHub?:()=>void) {
  const navigation=useNavigation<any>(),route=useRoute();
  void route;
  useFocusEffect(useCallback(()=>()=>{navigation.setParams({townEntry:undefined});},[navigation]));
  return useCallback(()=>{navigation.navigate('Dashboard',{view:'town'});},[navigation]);
}
