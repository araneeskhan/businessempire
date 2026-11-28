import React from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Panel, Well, T3D, Icon3D, Label, Caption, ValueSm, Slot3D } from './ui3d';
import { useGameStore } from '../store/gameStore';
import { requestFocus } from '../lib/navFocus';
import { useNavigation } from '@react-navigation/native';
import { haptics } from '../theme/haptics';

export function ChronicleTab() {
  const chronicle = useGameStore(s => s.chronicle);
  const navigation = useNavigation<any>();

  if (!chronicle || chronicle.length === 0) {
    return (
      <View style={s.empty}>
        <Icon3D name="globe" size={48} material="dim" />
        <View style={{ height: 16 }} />
        <T3D localize variant="heading" size={16} ink="muted">No History</T3D>
        <Caption localize ink="muted" align="center" style={{ marginTop: 8 }}>
          Major milestones will be recorded here.
        </Caption>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.scroll}>
      <Panel padding={16} headerTone="indigo">
        <View style={s.header}>
          <Icon3D name="globe" size={20} material="paper" flat />
          <View style={{ width: 8 }} />
          <T3D localize variant="heading" size={16}>THE CHRONICLE</T3D>
        </View>

        <View style={s.timeline}>
          {chronicle.map((entry, index) => {
            const date = new Date(entry.timestamp);
            const timeStr = date.toLocaleDateString() + ' ' + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            return (
              <View key={entry.id} style={s.row}>
                <View style={s.line}>
                  {index < chronicle.length - 1 && <View style={s.lineStem} />}
                  <Slot3D size={32} material={entry.material} icon={<Icon3D name={entry.glyph} size={16} material="paper" />} />
                </View>
                
                <Pressable
                  style={s.content}
                  onPress={() => {
                    if (entry.tab) {
                      haptics.tap();
                      if (entry.tab === 'Dashboard') navigation.navigate('Dashboard',{view:'town'});
                      else { requestFocus({ tab: entry.tab, focus: entry.focus }); navigation.navigate(entry.tab); }
                    }
                  }}
                >
                  {({ pressed }) => (
                    <Well contentStyle={[s.well, pressed && entry.tab && s.pressed]}>
                      <Label ink="muted" size={10}>{timeStr}</Label>
                      <ValueSm size={13} style={{ marginTop: 2 }}>{entry.message}</ValueSm>
                    </Well>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>
      </Panel>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  empty: { padding: 32, alignItems: 'center', justifyContent: 'center', flex: 1 },
  scroll: { padding: 16, paddingBottom: 64 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  timeline: { gap: 0 },
  row: { flexDirection: 'row', alignItems: 'stretch' },
  line: { width: 40, alignItems: 'center', marginRight: 12 },
  lineStem: { position: 'absolute', top: 32, bottom: -16, width: 2, backgroundColor: 'rgba(255,255,255,0.1)' },
  content: { flex: 1, paddingBottom: 16 },
  well: { padding: 12 },
  pressed: { opacity: 0.7 },
});
