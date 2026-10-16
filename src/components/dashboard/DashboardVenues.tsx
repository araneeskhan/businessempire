import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';
import { ArrowUpRight } from 'lucide-react-native';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { WORLD_VENUES, type VenueId, type VenueSection } from '../../data/worldVenues';
import { LIVING_DISTRICTS } from '../../data/livingDistricts';
import { VenueArt } from '../world/WorldAtlas';
import { Bar3D, Btn3D, Caption, Label, Panel, ValueSm } from '../ui3d';
import { translateLabel, useLanguage } from '../../i18n';
import { LocalizedMessage } from '../../i18n/LocalizedText';

const descriptions: Record<VenueId, string> = {
  stadium: 'Host a cup or play match day', exchange: 'Back bonds or venture rounds',
  harbor: 'Run fairs and build freight trust', laboratory: 'Research fuel savings and housing',
};
const accents = { stadium: 'red', exchange: 'gold', harbor: 'teal', laboratory: 'blue' } as const;
const metricLabels = { morale: 'Morale', demand: 'Demand', occupancy: 'Occupancy', reputation: 'Reputation' } as const;

export const DashboardVenues = memo(function DashboardVenues({ onOpen }: { onOpen: (id: VenueId, section?: VenueSection) => void }) {
  useLanguage();
  const venues = useGameStore(s => s.worldVenues), bookings = useGameStore(s => s.venueBookings);
  const uses = useGameStore(s => s.venueDayUses), districts = useGameStore(s => s.livingDistricts);
  const career = useGameStore(s => s.engagementCareer);
  const match = useGameStore(s => s.stadiumMatch);
  const now = useScreenNow(60_000), day = Math.floor(now / 86_400_000);
  return <View style={s.section}>
    <View style={s.heading}><View style={s.flex}><Label localize size={10}>BEYOND THE BALANCE SHEET</Label><ValueSm localize size={19}>Make something happen</ValueSm></View></View>
    <View style={s.grid}>{WORLD_VENUES.map(rule => {
      const active = bookings.some(b => b.venue === rule.id);
      const resumeMatch = rule.id === 'stadium' && !!match;
      const usage = uses[rule.id];
      const used = usage && usage.day >= day ? usage.count : 0;
      const district = districts[rule.district];
      const metric = district ? Math.round(district[rule.metric]) : null;
      return <Panel key={rule.id} style={s.venue} bodyStyle={s.venueBody} padding={12}>
        <View style={s.art} accessible={false}><Svg width="100%" height={94} viewBox="-60 -60 120 105"><VenueArt id={rule.id} /></Svg></View>
        <View style={s.venueBody}>
          <Label size={9}><LocalizedMessage message="LEVEL {{v1}} / {{v2}}" values={{ v1: venues[rule.id]?.level ?? 0,
            v2: translateLabel(resumeMatch ? 'MATCH LIVE' : active ? 'IN PROGRESS' : used >= 2 ? 'DAILY LIMIT' : bookings.length >= 2 ? 'TEAMS BUSY' : 'AVAILABLE') }} /></Label>
          <ValueSm localize size={14}>{rule.name}</ValueSm>
          <Caption localize size={11}>{descriptions[rule.id]}</Caption>
          <View style={s.district}><Caption localize size={10}>{LIVING_DISTRICTS.find(d => d.id === rule.district)?.name}</Caption>
            <Caption size={10} ink={metric !== null && metric < 50 ? 'warn' : 'soft'}><LocalizedMessage message="{{v1}}: {{v2}}"
              values={{ v1: translateLabel(metricLabels[rule.metric]), v2: metric === null ? translateLabel('pending') : `${metric}%` }} /></Caption></View>
          <Btn3D label={resumeMatch ? 'Resume' : active ? 'View' : 'Visit'} accessibilityLabel={resumeMatch ? 'Resume your stadium match' : `Open ${rule.name}${active ? ' activity' : ''}`} material={accents[rule.id]} fullWidth size="sm"
            trailing={<ArrowUpRight size={14} color="#FFFFFF" />} onPress={() => onOpen(rule.id, resumeMatch ? 'play' : 'manage')} />
        </View>
      </Panel>;
    })}</View>
    <View style={s.distinction}><View style={s.heading}><ValueSm localize size={13} containerStyle={s.flex}>Community Host</ValueSm>
      <Caption size={11} ink={career.satisfiedEvents >= 5 ? 'good' : 'soft'}>{Math.min(5, career.satisfiedEvents)}/5</Caption></View>
      <Bar3D value={Math.min(1, career.satisfiedEvents / 5)} material="gold" height={8} />
      <Caption localize size={10}>{career.satisfiedEvents >= 5 ? 'Distinction earned' : 'Successful activities with 75%+ satisfaction'}</Caption></View>
  </View>;
});

const s = StyleSheet.create({
  section: { gap: 12, paddingVertical: 6 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1, minWidth: 0, gap: 3 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  venue: { flexBasis: '46%', flexGrow: 1, minWidth: 136, maxWidth: 330 },
  art: { height: 94, width: '100%' }, venueBody: { gap: 7, flex: 1 },
  district: { gap: 2, paddingVertical: 4, marginTop: 'auto' }, distinction: { gap: 7, paddingVertical: 4 },
});
