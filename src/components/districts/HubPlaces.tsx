import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ArrowUpRight, Building2, ChevronRight, Compass, HeartPulse, Landmark, List, Shield, Swords, TrendingUp, FlaskConical, TriangleAlert, Truck, Scale, Trees, Trophy, Warehouse } from 'lucide-react-native';
import { Btn3D, Caption, Modal3D, SearchField3D, T3D } from '../ui3d';
import { SurfaceProvider } from '../ui3d/SurfaceContext';
import { useSkinTheme } from '../../theme/skinTheme';
import { useScreenNow } from '../../context/ClockContext';
import { t, useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';
import { filterHubPlaces, hubPlaceStatus, hubShortcut, type HubPlace } from '../../data/hubNavigation';
import { hubUtility } from '../../data/hubNavigation';
import { HUB_UTILITY_ICONS } from './SceneUtilityIcon';

const ICONS: Record<string, typeof Building2> = {
  Empire: Building2, properties: Building2, Portfolio: TrendingUp, stats: TrendingUp,
  HQ: Landmark, command: Shield, Crime: Shield, Legal: Scale, Army: Swords,
  barracks: Swords, hospital: HeartPulse, research: FlaskConical, transport: Truck,
  industry: Warehouse, warehouse: Warehouse, goals: Trophy, achievements: Trophy,
  Overview: Trees, city: Trees, world: Compass,
};

function PlaceStatusBody({ place, now }: { place: HubPlace; now: number }) {
  const status = hubPlaceStatus(place, now);
  const seconds = Math.max(0, Math.ceil(((place.finishAt ?? now) - now) / 1000));
  return <View style={s.status}>
    {!!place.label && place.value !== undefined && <View style={s.valueRow}>
      <Caption localize size={11}>{place.label}</Caption><T3D localize size={12} stroke={0}>{place.value}</T3D>
    </View>}
    {!!status && <View style={s.valueRow}>
      <Caption localize size={11} ink={status === 'Needs attention' ? 'bad' : 'soft'}>{status}</Caption>
      {status === 'Needs attention' && <T3D size={12} stroke={0}>{String(place.attention)}</T3D>}
      {status === 'In progress' && Number.isFinite(place.finishAt) && seconds > 0 && <Caption size={11}>{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}</Caption>}
    </View>}
  </View>;
}

function TimedPlaceStatus({ place, offset }: { place: HubPlace; offset: number }) {
  const now = useScreenNow(1000) + offset;
  return <PlaceStatusBody place={place} now={now} />;
}
function PlaceStatus({ place, offset }: { place: HubPlace; offset: number }) {
  return Number.isFinite(place.finishAt) && (place.finishAt ?? 0) > 0
    ? <TimedPlaceStatus place={place} offset={offset} />
    : <PlaceStatusBody place={place} now={Date.now() + offset} />;
}

/** A direct-action dock; the optional directory opens destinations, never a second preview. */
export function HubPlaces({ title, places, preferredId, onOpen, onOverview, offset = 0, filters, utilityScope }: {
  title: string; places: readonly HubPlace[]; preferredId?: string; onOpen: (id: string) => void;
  onOverview?: () => void; offset?: number; filters?: React.ReactNode; utilityScope?: string;
}) {
  const language = useLanguage(), theme = useSkinTheme();
  const [open, setOpen] = useState(false), [query, setQuery] = useState('');
  const shortcut = hubShortcut(places, preferredId);
  const needsAttention = shortcut && hubPlaceStatus(shortcut, Date.now() + offset) === 'Needs attention';
  const matches = filterHubPlaces(places, query, text => t(text));
  const enter = (id: string) => {
    if (!places.some(place => place.id === id)) return;
    setOpen(false); setQuery(''); onOpen(id);
  };
  if (!places.length) return null;
  return <SurfaceProvider material="steel">
    <View pointerEvents="box-none" {...directionProps(language.rtl ? 'rtl' : 'ltr', s.dock)} testID="hub-places-dock">
      {!!shortcut && <Btn3D testID="hub-shortcut" block material={needsAttention ? 'gold' : 'teal'}
        label={shortcut.title} sublabel={needsAttention ? 'Needs attention' : shortcut.description}
        icon={needsAttention ? <TriangleAlert size={18} color="#FFFFFF" /> : <ArrowUpRight size={18} color="#FFFFFF" />}
        onPress={() => enter(shortcut.id)} style={s.primary} contentStyle={s.shortcut} />}
      <Btn3D testID="hub-open-places" label="Places" material="steel" size="sm"
        icon={<List size={18} color="#FFFFFF" />} onPress={() => { setQuery(''); setOpen(true); }} style={s.menu} />
    </View>
    <Modal3D visible={open} title={title} titleIcon={<Compass size={20} color="#FFFFFF" />}
      onClose={() => setOpen(false)} scrollable maxWidth={520} maxBodyHeight={580}
      footer={onOverview ? <Btn3D label="All systems" material="steel" fullWidth size="sm" onPress={() => { setOpen(false); onOverview(); }} /> : undefined}>
      <SearchField3D value={query} onChangeText={setQuery} placeholder="Find a place" accessibilityLabel="Find a place" />
      {filters}
      {!matches.length && <Caption localize>No places found</Caption>}
      <View style={s.entries}>
        {matches.map((place, index) => {
          const utility = hubUtility(utilityScope ?? '', place.id);
          const Icon = utility ? HUB_UTILITY_ICONS[utility] : ICONS[place.id] ?? Building2;
          const group = place.group && place.group !== matches[index - 1]?.group ? place.group : null;
          return <View key={place.id}>
            {!!group && <Caption localize size={11} style={s.group}>{group}</Caption>}
            <Btn3D block material={theme.panel} fullWidth testID={`hub-place-${place.id}`}
              accessibilityLabel={place.title} onPress={() => enter(place.id)} contentStyle={s.entry}
              icon={<Icon size={21} color={theme.name === 'light' ? '#287463' : '#A8DDC2'} />}
              trailing={<ChevronRight size={17} color={theme.name === 'light' ? '#486958' : '#BAD2C4'} style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined} />}>
              <View style={s.copy}>
                <T3D localize variant="button" stroke={0} size={15}>{place.title}</T3D>
                <Caption localize size={12}>{place.description}</Caption>
                <PlaceStatus place={place} offset={offset} />
              </View>
            </Btn3D>
          </View>;
        })}
      </View>
    </Modal3D>
  </SurfaceProvider>;
}

const s = StyleSheet.create({
  dock: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', maxWidth: 600, alignSelf: 'center' },
  primary: { flex: 1, minWidth: 0 }, shortcut: { paddingHorizontal: 10, paddingVertical: 8, minHeight: 58, gap: 7 },
  menu: { maxWidth: 124, flexShrink: 0, alignSelf: 'center' }, entries: { gap: 10 },
  entry: { minHeight: 76, paddingHorizontal: 12, paddingVertical: 12, gap: 10 },
  copy: { flex: 1, minWidth: 0, gap: 3 }, status: { gap: 3 }, valueRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  group: { paddingTop: 6, paddingBottom: 9 },
});
