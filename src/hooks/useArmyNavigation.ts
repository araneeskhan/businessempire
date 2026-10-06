import { useCallback } from 'react';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { requestFocus } from '../lib/navFocus';
import { armyFocus, type ArmyCommandSection, type ArmyCommandTab } from '../lib/armyNavigation';
import type { NotifTab } from '../data/notifications';

export function useArmyNavigation() {
  const navigation = useNavigation<NavigationProp<Record<NotifTab, undefined>>>();
  return useCallback((tab: ArmyCommandTab, section: ArmyCommandSection = 'command') => {
    requestFocus({ tab: 'Army', focus: armyFocus(tab, section) });
    navigation.navigate('Army');
  }, [navigation]);
}
