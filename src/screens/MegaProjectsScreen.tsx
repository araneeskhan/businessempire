import React, { memo, useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import { Boxes, Landmark } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { MEGA_PROJECTS_LIST } from '../data/megaProjects';
import { commissionedPhases, projectConstruction, projectPerks } from '../data/megaProjectPlanning';
import { MegaProjectCard, type ProjectStatus } from '../components/megaprojects/MegaProjectCard';
import { DeskButton, DeskCaption, DeskLabel, DeskPanel, DeskTabs, DeskTitle, DeskValue, useDeskPalette } from '../components/ui/ManagementUI';
import { Header3D, Well } from '../components/ui3d';
import { requestFocus } from '../lib/navFocus';
import { fmt } from '../theme/tokens';

type ProjectFilter = 'all' | 'building' | 'attention' | 'completed';
export const MegaProjectsContent = memo(function MegaProjectsContent({ onOpenIndustry }: { onOpenIndustry?: () => void }) {
  const projects = useGameStore(s => s.megaProjects);
  const now = useScreenNow(5000), palette = useDeskPalette();
  const [filter, setFilter] = useState<ProjectFilter>('all'), [selected, setSelected] = useState<string | null>(null);
  const toggle = useCallback((id: string) => setSelected(current => current === id ? null : id), []);
  const rows = MEGA_PROJECTS_LIST.map(def => {
    const project = projects[def.id], phases = commissionedPhases(def, project), live = projectConstruction(def, project, now);
    const status: ProjectStatus = phases === def.stages.length ? 'Secured' : live.paused ? 'Blocked' : live.ready ? 'Ready' : project?.status === 'constructing' ? 'Building' : 'Available';
    return { def, phases, status };
  });
  const building = rows.filter(row => row.status === 'Building' || row.status === 'Blocked' || row.status === 'Ready').length;
  const attention = rows.filter(row => row.status === 'Blocked' || row.status === 'Ready').length, secured = rows.filter(row => row.status === 'Secured').length;
  const phases = rows.reduce((sum, row) => sum + row.phases, 0), totalPhases = MEGA_PROJECTS_LIST.reduce((sum, def) => sum + def.stages.length, 0);
  const committed = rows.reduce((sum, row) => sum + row.def.stages.slice(0, row.phases + Number(['Building', 'Blocked', 'Ready'].includes(row.status))).reduce((cash, phase) => cash + phase.cashCost, 0), 0);
  const perks = rows.flatMap(row => projectPerks(row.def, row.phases).filter(perk => perk.active > 0));
  const shown = rows.filter(row => filter === 'all' || filter === 'building' && ['Building', 'Blocked', 'Ready'].includes(row.status)
    || filter === 'attention' && ['Blocked', 'Ready'].includes(row.status) || filter === 'completed' && row.status === 'Secured');
  return <View style={s.flex}><ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
    <View style={s.body}>
      <DeskPanel title="Mega-Projects" headerTone="gold" titleIcon={<Image source={require('../../assets/icons/icon_empire.png')} style={s.art} />}>
      <DeskCaption size={11}>Capital works / Industrial concessions</DeskCaption>
      <View style={s.metrics}><Metric label="CONCESSIONS SECURED" value={secured + ' / ' + rows.length} /><Metric label="UNDER CONSTRUCTION" value={String(building)} />
        <Metric label="PHASES COMMISSIONED" value={phases + ' / ' + totalPhases} /><Metric label="CAPITAL AWARDED" value={fmt(committed)} /></View>
      {onOpenIndustry && <DeskButton label="Industrial supply desk" tone="secondary" icon={<Boxes size={16} color={palette.blue} />} onPress={onOpenIndustry} />}
      {!!attention && <Well contentStyle={s.notice}><View style={s.flex}><DeskValue size={13} ink="warn">{attention} project{attention === 1 ? '' : 's'} need attention</DeskValue>
        <DeskCaption size={11}>Commission ready phases or respond to construction blockades.</DeskCaption></View><DeskButton label="Review" compact tone="secondary" onPress={() => setFilter('attention')} /></Well>}
      {!!perks.length && <View style={s.perks}><DeskTitle size={15}>Active empire benefits</DeskTitle><View style={s.benefits}>{perks.map(perk =>
        <View key={perk.key} style={s.benefit}><DeskCaption size={11}>{perk.name}</DeskCaption><DeskValue size={13} ink="good">{perk.sign}{Number(perk.active.toFixed(1))}%</DeskValue></View>)}</View></View>}
      </DeskPanel>
      <DeskTabs tabs={[{ key: 'all', label: 'All projects' }, { key: 'building', label: 'Building', badge: building }, { key: 'attention', label: 'Attention', badge: attention },
        { key: 'completed', label: 'Secured', badge: secured }]} active={filter} onChange={key => setFilter(key as ProjectFilter)} />
      {shown.map(row => <MegaProjectCard key={row.def.id} def={row.def} status={row.status} expanded={selected === row.def.id} onToggle={toggle} onOpenIndustry={onOpenIndustry} />)}
      {!shown.length && <View style={s.empty}><Landmark size={28} color={palette.muted} /><DeskTitle size={16}>{filter === 'attention' ? 'No pending decisions' : filter === 'completed' ? 'No concessions secured yet' : 'No phases under construction'}</DeskTitle>
        <DeskCaption size={11}>{filter === 'attention' ? 'Construction schedules are clear.' : 'Project contracts are available under All projects.'}</DeskCaption></View>}
    </View>
  </ScrollView></View>;
});
function Metric({ label, value }: { label: string; value: string }) {
  return <Well style={s.metric} contentStyle={s.metricBody}><DeskLabel>{label}</DeskLabel><DeskValue size={20} numberOfLines={1} adjustsFontSizeToFit>{value}</DeskValue></Well>;
}
export default function MegaProjectsScreen() {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  return <SafeAreaView style={s.flex} edges={['top']}><Header3D eyebrow="Infrastructure Authority" title="Mega-Projects" />
    <MegaProjectsContent onOpenIndustry={() => { requestFocus({ tab: 'Empire', focus: 'industry' }); navigation.navigate('Empire'); }} /></SafeAreaView>;
}
const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 }, content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 36 }, body: { width: '100%', maxWidth: 900, alignSelf: 'center', gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, art: { width: 32, height: 32, resizeMode: 'contain' },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metric: { flexBasis: 130, flexGrow: 1, minWidth: 0 }, metricBody: { padding: 10, gap: 4 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 6 },
  perks: { gap: 10 }, benefits: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 }, benefit: { flexBasis: 200, flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  empty: { paddingVertical: 30, alignItems: 'center', gap: 10 },
});
