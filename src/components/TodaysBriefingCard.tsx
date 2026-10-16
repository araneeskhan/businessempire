import React, { memo } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Panel, Well, T3D, Icon3D, Label, Caption, Btn3D, ValueSm } from './ui3d';
import { selectBriefingItems } from '../store/briefingSelector';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { requestFocus } from '../lib/navFocus';
import { useNavigation } from '@react-navigation/native';
import { haptics } from '../theme/haptics';

export const TodaysBriefingCard = memo(function TodaysBriefingCard() {
  const now = useScreenNow();
  const state = useGameStore.getState();
  const items = selectBriefingItems(state, now);
  const navigation = useNavigation<any>();

  if (items.length === 0) return null;

  return (
    <Panel padding={14} headerTone="slate" style={s.mt12}>
      <View style={s.header}>
        <Icon3D name="terminal" size={16} material="slate" flat />
        <View style={s.ml8} />
        <T3D localize variant="heading" size={14}>TODAY'S BRIEFING</T3D>
      </View>
      
      <View style={s.mt8}>
        {items.map((item, i) => (
          <Pressable
            key={item.id}
            style={i > 0 ? s.mt8 : undefined}
            onPress={() => {
              haptics.tap();
              if (item.id.startsWith('goal_') || item.tab === 'Dashboard') {
                navigation.navigate('Dashboard');
              } else {
                requestFocus({ tab: item.tab as any, focus: item.focus as any });
                navigation.navigate(item.tab);
              }
            }}
          >
            {({ pressed }) => (
              <Well contentStyle={[s.row, pressed && s.pressed]}>
                <View style={s.iconWrap}>
                  <Icon3D name={item.glyph} size={20} material={item.material} />
                </View>
                <View style={[s.ml12, s.flex1]}>
                  <ValueSm localize size={12}>{item.title}</ValueSm>
                  <Caption localize size={11}>{item.subtitle}</Caption>
                </View>
              </Well>
            )}
          </Pressable>
        ))}
      </View>
    </Panel>
  );
});

const s = StyleSheet.create({
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  ml8: { marginLeft: 8 },
  ml12: { marginLeft: 12 },
  flex1: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', padding: 12 },
  iconWrap: { width: 32, alignItems: 'center' },
  pressed: { opacity: 0.7 },
});
