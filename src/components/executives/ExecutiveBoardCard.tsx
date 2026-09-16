import React, { memo } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { C_SUITE_ROSTER } from '../../data/executives';
import { ExecutivePortrait } from '../ui3d/ExecutivePortrait';
import { Panel, Well, T3D, ValueSm, Caption, Label, Btn3D } from '../ui3d';
import { useToast } from '../ui/Toast';
import { fmt } from '../../theme/tokens';

export const ExecutiveBoardCard = memo(function ExecutiveBoardCard() {
  const hiredExecs = useGameStore(s => s.hiredExecs) || {};
  const diag = useGameStore(s => s.activeDisagreement);
  const toast = useToast();
  
  const allExecs = Object.values(C_SUITE_ROSTER);

  return (
    <Panel padding={14} headerTone="blue">
      <View style={s.rowBetween}>
        <View style={s.shrink}>
          <T3D variant="heading" size={15}>The C-Suite</T3D>
          <Caption size={11}>Recruit named executives to the board.</Caption>
        </View>
      </View>

      {diag && (
        <Well style={s.mt8} contentStyle={s.diagWell}>
          <Label size={10} ink="bad">BOARDROOM DISPUTE</Label>
          <Caption size={11} style={s.mt4}>{diag.desc}</Caption>
          <View style={[s.rowBetween, s.mt8]}>
            <Btn3D
              label={diag.optionA}
              material={C_SUITE_ROSTER[diag.execA]?.material || 'slate'}
              size="sm"
              style={s.flex1}
              onPress={() => useGameStore.getState().resolveDisagreement(diag.execA)}
            />
            <View style={{ width: 8 }} />
            <Btn3D
              label={diag.optionB}
              material={C_SUITE_ROSTER[diag.execB]?.material || 'slate'}
              size="sm"
              style={s.flex1}
              onPress={() => useGameStore.getState().resolveDisagreement(diag.execB)}
            />
          </View>
        </Well>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.mt12}>
        <View style={s.roster}>
          {allExecs.map(exec => {
            const hired = hiredExecs[exec.id];
            return (
              <View key={exec.id} style={s.card}>
                <ExecutivePortrait portrait={exec.portrait} size={50} material={exec.material} />
                <View style={s.cardContent}>
                  <ValueSm size={12} numberOfLines={1}>{exec.name}</ValueSm>
                  <Caption size={10} numberOfLines={1}>{exec.title}</Caption>
                  
                  {hired ? (
                    <View style={s.mt4}>
                      <Label size={9}>LOYALTY: {hired.loyalty}%</Label>
                      <View style={s.barWrap}>
                        <View style={[s.barFill, { width: `${hired.loyalty}%`, backgroundColor: hired.loyalty < 30 ? '#ef4444' : '#3b82f6' }]} />
                      </View>
                      <Btn3D
                        label="Fire"
                        material="red"
                        size="sm"
                        style={s.mt6}
                        onPress={() => useGameStore.getState().fireExec(exec.id)}
                      />
                    </View>
                  ) : (
                    <View style={s.mt4}>
                      <Label size={9}>SALARY</Label>
                      <ValueSm size={11} ink="money">{fmt(exec.baseSalary)}</ValueSm>
                      <Btn3D
                        label="Recruit"
                        material={exec.material}
                        size="sm"
                        style={s.mt6}
                        onPress={() => {
                          const ok = useGameStore.getState().hireExec(exec.id);
                          if (ok) {
                            toast.show({ variant: 'success', title: 'Recruited', subtitle: `${exec.name} joined the board` });
                          } else {
                            toast.show({ variant: 'error', title: 'Cannot recruit', subtitle: 'Not enough money' });
                          }
                        }}
                      />
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </Panel>
  );
});

const s = StyleSheet.create({
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shrink: { flexShrink: 1 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt12: { marginTop: 12 },
  flex1: { flex: 1 },
  diagWell: { padding: 12, backgroundColor: '#1e293b' },
  roster: { flexDirection: 'row', gap: 12, paddingBottom: 8 },
  card: { width: 140, backgroundColor: '#0f172a', borderRadius: 8, padding: 8, alignItems: 'center' },
  cardContent: { width: '100%', alignItems: 'center', marginTop: 8 },
  barWrap: { width: '100%', height: 4, backgroundColor: '#334155', borderRadius: 2, marginTop: 4, overflow: 'hidden' },
  barFill: { height: '100%' },
});
