import React, { memo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGameStore } from '../store/gameStore';
import { MEGA_PROJECTS_LIST } from '../data/megaProjects';
import { MegaProjectCard } from '../components/megaprojects/MegaProjectCard';
import {
  Header3D, Panel, Well, Slot3D, Icon3D,
  T3D, Value, ValueSm, Caption, Label,
} from '../components/ui3d';

export const MegaProjectsContent = memo(function MegaProjectsContent() {
  const megaProjects = useGameStore(s => s.megaProjects || {});

  const totalProjects = MEGA_PROJECTS_LIST.length;
  const completedProjects = Object.values(megaProjects).filter(p => p.status === 'completed').length;
  const constructingProjects = Object.values(megaProjects).filter(p => p.status === 'constructing').length;
  const totalStagesCompleted = Object.values(megaProjects).reduce((acc, p) => acc + (p.currentStage || 0), 0);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {/* ── Authority Overview Hero ── */}
      <Panel padding={14} elevation="lg" headerTone="gold">
        <View style={s.row}>
          <Slot3D size={46} material="gold" icon={<Icon3D name="empire" size={26} material="gold" />} />
          <View style={s.shrink}>
            <T3D variant="heading" size={16}>Municipal Concessions</T3D>
            <Caption size={11}>
              Deploy industrial finished goods & corporate capital into civil monuments.
            </Caption>
          </View>
        </View>

        <View style={s.tileRow}>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={15} ink="good">{completedProjects}/{totalProjects}</Value>
            <Label size={9} align="center">Concessions</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={15} ink={constructingProjects > 0 ? 'primary' : 'muted'}>{constructingProjects}</Value>
            <Label size={9} align="center">Underway</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={15} ink="money">{totalStagesCompleted}</Value>
            <Label size={9} align="center">Phases Built</Label>
          </Well>
        </View>
      </Panel>

      {/* ── Project Cards ── */}
      <View style={s.sectionHead}>
        <T3D variant="heading" size={14}>Metropolitan Infrastructure Contracts</T3D>
        <Caption size={11}>Multi-stage civic monuments with permanent operational utility</Caption>
      </View>

      {MEGA_PROJECTS_LIST.map(def => (
        <MegaProjectCard key={def.id} def={def} />
      ))}

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

export default function MegaProjectsScreen() {
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow="Metropolitan Authority" title="Mega-Projects" />
      <MegaProjectsContent />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 6, gap: 10, paddingBottom: 32 },
  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tileRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  cell: { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  sectionHead: { marginTop: 6, marginLeft: 4, gap: 2 },
  bottomPad: { height: 28 },
});
