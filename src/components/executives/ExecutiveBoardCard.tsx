import React, { memo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { C_SUITE_ROSTER } from '../../data/executives';
import { ExecutivePortrait } from '../ui3d/ExecutivePortrait';
import { Panel, Well, T3D, ValueSm, Caption, Label, Btn3D, Bar3D } from '../ui3d';
import { useToast } from '../ui/Toast';
import { fmt } from '../../theme/tokens';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";


export const ExecutiveBoardCard = memo(function ExecutiveBoardCard() {
  const hiredExecs = useGameStore(s => s.hiredExecs) || {};
  const diag = useGameStore(s => s.activeDisagreement);
  const toast = useToast();
  
  const allExecs = Object.values(C_SUITE_ROSTER);

  return (
    <Panel padding={14} headerTone="blue">
      <View style={s.rowBetween}>
        <View style={s.shrink}>
          <T3D localize variant="heading" size={15}>The C-Suite</T3D>
          <Caption localize size={11}>Recruit named executives to the board.</Caption>
        </View>
      </View>

      {diag && (
        <Well style={s.mt8} contentStyle={s.diagWell}>
          <Label localize size={10} ink="bad">BOARDROOM DISPUTE</Label>
          <Caption localize size={11} style={s.mt4}>{diag.desc}</Caption>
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
              <Well key={exec.id} radius={14} style={s.card} contentStyle={s.cardContent}>
                <ExecutivePortrait portrait={exec.portrait} size={50} material={exec.material} />
                <View style={s.cardInfo}>
                  <ValueSm localize size={12} numberOfLines={1}>{exec.name}</ValueSm>
                  <Caption localize size={10} numberOfLines={1}>{exec.title}</Caption>
                </View>
                
                {hired ? (
                  <View style={s.actionWrap}>
                    <Label localize size={9}><GameLocalizedMessage message={"LOYALTY: {{v1}}%"} values={{v1: (hired.loyalty)}} /></Label>
                    <Bar3D
                      value={hired.loyalty / 100}
                      material={hired.loyalty < 30 ? 'red' : 'blue'}
                      height={8}
                      animate={false}
                      style={s.bar}
                    />
                    <Btn3D
                      label="Fire"
                      material="red"
                      size="sm"
                      fullWidth
                      style={s.mt6}
                      onPress={() => useGameStore.getState().fireExec(exec.id)}
                    />
                  </View>
                ) : (
                  <View style={s.actionWrap}>
                    <Label localize size={9}>SALARY</Label>
                    <ValueSm size={11} ink="money">{fmt(exec.baseSalary)}</ValueSm>
                    <Btn3D
                      label="Recruit"
                      material={exec.material}
                      size="sm"
                      fullWidth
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
              </Well>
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
  diagWell: { padding: 12 },
  roster: { flexDirection: 'row', gap: 12, paddingBottom: 8 },
  card: { width: 140 },
  cardContent: { padding: 10, alignItems: 'center', justifyContent: 'space-between', flex: 1, minHeight: 190 },
  cardInfo: { width: '100%', alignItems: 'center', marginTop: 8 },
  actionWrap: { width: '100%', alignItems: 'center', marginTop: 10 },
  bar: { width: '100%', marginTop: 4 },
});
