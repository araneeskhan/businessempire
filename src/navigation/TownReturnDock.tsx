import React, { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { ChevronRight, House } from 'lucide-react-native';
import { Btn3D, T3D, Icon3D } from '../components/ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { useGameStore } from '../store/gameStore';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { townTutorialDestination } from '../data/town';
import { t, useLanguage } from '../i18n';
import { haptics } from '../theme/haptics';
import { DISTRICT_COLORS } from '../data/townDistricts';
import type { TownDestination } from '../data/town';

export function hasTownReturn(state: BottomTabBarProps['state']): boolean {
  const route = state.routes[state.index];
  const params = route.params as { immersiveProperties?: boolean; immersiveTransport?: boolean; immersiveIndustry?: boolean;immersiveCapital?:boolean;immersiveHub?:boolean;immersiveCity?:boolean } | undefined;
  if (['Crime','Army','Legal','Portfolio','HQ'].includes(route.name)&&params?.immersiveHub) return false;
  if (route.name === 'Empire' && (params?.immersiveProperties || params?.immersiveTransport || params?.immersiveIndustry||params?.immersiveCapital||params?.immersiveCity)) return false;
  return route.name !== 'Dashboard' || (route.params as { view?: string } | undefined)?.view === 'overview';
}

export function TownReturnDock({ state, navigation }: BottomTabBarProps) {
  const language = useLanguage();
  const theme = useSkinTheme();
  const step = useGameStore(s => s.tutorialStep);
  const ref = useRef<View>(null);
  const current = state.routes[state.index].name;
  const next = townTutorialDestination(step);
  const visible = hasTownReturn(state);
  const showNext = visible && next && next.destination !== current;
  useRegisterCoachmark(showNext ? next.coachmark : null, ref);
  if (!visible) return null;
  const dark = theme.name === 'dark';
  const color = dark ? '#D3EBED' : '#345565';
  const go = (route: string, params?: object) => { haptics.tap(); navigation.navigate(route, params); };
  const district=current in DISTRICT_COLORS?current as TownDestination:'Overview';
  return <View style={[s.dock, { backgroundColor: DISTRICT_COLORS[district][dark?1:0],borderTopColor:dark?'#496454':'#AFBEA4' }]} testID="town-return-dock">
    <Btn3D label="Return to town" accessibilityLabel={t('Return to town')} material="teal" size="sm" onPress={() => navigation.navigate('Dashboard', { view: 'town' })}
      icon={<House size={17} color="#FFFFFF"/>} style={s.home} contentStyle={s.homeContent}/>
    {showNext ? <Pressable ref={ref} accessibilityRole="button" accessibilityLabel={t(next.label)}
      onPress={() => go(next.destination)} style={s.next}>
      <Icon3D name={next.glyph} material="blue" size={19} flat />
      <T3D localize variant="buttonSm" size={12} stroke={0}>{next.label}</T3D>
      <ChevronRight size={14} color={color} style={language.rtl ? { transform: [{ rotate: '180deg' }] } : undefined} />
    </Pressable> : <T3D localize variant="caption" size={11} stroke={0} numberOfLines={1} containerStyle={s.current}>{current === 'Dashboard' ? 'Overview' : current}</T3D>}
  </View>;
}

const s = StyleSheet.create({
  dock: { minHeight: 62, paddingHorizontal: 12,paddingVertical:6,borderTopWidth:1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  home: { flexShrink:1,maxWidth:'68%',alignSelf:'center' },
  homeContent:{paddingHorizontal:12,gap:7},
  next: { minHeight: 48, marginStart: 'auto', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4,flexShrink:1,minWidth:0 },
  current: { marginStart: 'auto', flexShrink: 1 },
});
