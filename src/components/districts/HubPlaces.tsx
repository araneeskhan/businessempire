import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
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
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { haptics } from '../../theme/haptics';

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
      <View style={[s.statusDot,{backgroundColor:status==='Needs attention'?'#BC6244':status==='In progress'?'#3C8F83':'#73904C'}]} />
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
export function HubPlaces({ title, places, preferredId, onOpen, onOverview, offset = 0, filters, utilityScope, compactDock = false, directoryOnly = false, menuOnly = false }: {
  title: string; places: readonly HubPlace[]; preferredId?: string; onOpen: (id: string) => void;
  onOverview?: () => void; offset?: number; filters?: React.ReactNode; utilityScope?: string; compactDock?: boolean; directoryOnly?: boolean;
  /** Just the steel Places button the districts use, for a screen that draws its own next action beside it. */
  menuOnly?: boolean;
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
    <View pointerEvents="box-none" {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.dock,directoryOnly&&s.directoryDock,menuOnly&&s.menuDock])} testID="hub-places-dock">
      {!directoryOnly && !menuOnly && !!shortcut && <Btn3D testID="hub-shortcut" block material={needsAttention ? 'gold' : 'teal'}
        label={shortcut.title} sublabel={needsAttention ? (shortcut.attentionText ?? 'Needs attention') : shortcut.description}
        icon={needsAttention ? <TriangleAlert size={18} color="#FFFFFF" /> : <ArrowUpRight size={18} color="#FFFFFF" />}
        onPress={() => enter(shortcut.id)} style={s.primary} contentStyle={[s.shortcut, compactDock && s.compactShortcut]} />}
      {directoryOnly ? <Pressable testID="hub-open-places" accessibilityRole="button" accessibilityLabel={t('Places')}
        onPress={()=>{setQuery('');setOpen(true);}} style={({pressed})=>[s.dockPlace,pressed&&{opacity:.7}]}>
        <List size={19} color="#EEDBAA"/><T3D localize variant="caption" size={10} stroke={0} color="#F7EDCF" numberOfLines={1} adjustsFontSizeToFit>Places</T3D>
      </Pressable> : <Btn3D testID="hub-open-places" label="Places" material="steel" size="sm"
        icon={<List size={18} color="#FFFFFF" />} onPress={() => { setQuery(''); setOpen(true); }} style={s.menu} />}
    </View>
    <Modal3D visible={open} title={title} titleIcon={<Compass size={20} color="#FFFFFF" />}
      onClose={() => setOpen(false)} scrollable maxWidth={520} maxBodyHeight={580}
      footer={onOverview ? <Btn3D label="All systems" material="steel" fullWidth size="sm" onPress={() => { setOpen(false); onOverview(); }} /> : undefined}
      headerContent={<>
      <View style={s.directoryIntro}>
        <T3D localize variant="heading" size={17} stroke={0}>Choose your next stop</T3D>
        <Caption size={11}><LocalizedMessage message="{{count}} destinations" values={{count:matches.length}} /></Caption>
      </View>
      <SearchField3D value={query} onChangeText={setQuery} placeholder="Find a place" accessibilityLabel="Find a place" />
      {filters}
      </>}>
      {!matches.length && <View style={s.empty}><Compass size={28} color={theme.name==='light'?'#668475':'#A5BEAE'} /><T3D localize size={15} stroke={0}>No places found</T3D><Caption localize>Try a different name</Caption></View>}
      <View style={s.entries}>
        {matches.map((place, index) => {
          const utility = hubUtility(utilityScope ?? '', place.id);
          const Icon = utility ? HUB_UTILITY_ICONS[utility] : ICONS[place.id] ?? Building2;
          const group = place.group && place.group !== matches[index - 1]?.group ? place.group : null;
          const attention = Number.isFinite(place.attention) && (place.attention ?? 0) > 0;
          return <View key={place.id}>
            {!!group && <View style={s.groupRow}><Caption localize size={11} style={s.group}>{group}</Caption><View style={[s.groupRule,{backgroundColor:theme.name==='light'?'#CED8C9':'#476053'}]} /></View>}
            <Pressable testID={`hub-place-${place.id}`} accessibilityRole="button"
              accessibilityLabel={t(place.title)} accessibilityHint={t(place.description)}
              onPress={() => {haptics.tap();enter(place.id);}}
              style={({pressed})=>[s.entry,{backgroundColor:pressed?(theme.name==='light'?'#DDEBDC':'#284D40'):(theme.name==='light'?'#F6F8F1':'#203D32'),borderColor:theme.name==='light'?'#D2DDCB':'#496052'}]}>
              {attention && <View pointerEvents="none" testID={`hub-attention-${place.id}`} style={s.attentionRail} />}
              <View style={[s.entryIcon,{backgroundColor:theme.name==='light'?'#E1EBDD':'#315B49',borderColor:theme.name==='light'?'#B0C3A5':'#67836A'}]}><Icon size={21} color={theme.name === 'light' ? '#287463' : '#B7DDC2'} /></View>
              <View style={s.copy}>
                <T3D localize variant="button" stroke={0} size={15}>{place.title}</T3D>
                <Caption localize size={12}>{place.description}</Caption>
                <PlaceStatus place={place} offset={offset} />
              </View>
              <View style={s.entryArrow}><ChevronRight size={17} color={theme.name === 'light' ? '#486958' : '#BAD2C4'} style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined} /></View>
            </Pressable>
          </View>;
        })}
      </View>
    </Modal3D>
  </SurfaceProvider>;
}

const s = StyleSheet.create({
  dock: { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', maxWidth: 600, alignSelf: 'center' },
  primary: { flex: 1, minWidth: 0 }, shortcut: { paddingHorizontal: 10, paddingVertical: 8, minHeight: 58, gap: 7 },
  compactShortcut: { minHeight: 48, paddingVertical: 5 },
  directoryDock:{width:'auto',flex:1,justifyContent:'center'},
  menuDock:{width:'auto',flexShrink:0},
  dockPlace:{minHeight:50,minWidth:58,alignItems:'center',justifyContent:'center',gap:3,paddingHorizontal:6},
  menu: { maxWidth: 124, flexShrink: 0, alignSelf: 'center' }, entries: { gap: 5 },
  directoryIntro:{gap:4,paddingTop:2,paddingBottom:2},
  entry: { minHeight: 84, paddingHorizontal: 12, paddingVertical: 13, gap: 12,flexDirection:'row',alignItems:'center',borderRadius:10,borderWidth:StyleSheet.hairlineWidth },
  attentionRail:{position:'absolute',start:0,top:12,bottom:12,width:3,borderRadius:2,backgroundColor:'#D98555'},
  entryIcon:{width:40,height:44,borderRadius:10,borderWidth:1,borderBottomWidth:3,alignItems:'center',justifyContent:'center',flexShrink:0},entryArrow:{width:22,alignItems:'center',flexShrink:0},
  copy: { flex: 1, minWidth: 0, gap: 3 }, status: { gap: 3 }, valueRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, alignItems: 'center' },
  statusDot:{width:5,height:5,borderRadius:3},groupRow:{flexDirection:'row',alignItems:'center',gap:10,paddingTop:10,paddingBottom:9},group:{flexShrink:1},groupRule:{height:StyleSheet.hairlineWidth,flex:1},
  empty:{alignItems:'center',gap:9,paddingVertical:26,paddingHorizontal:12},
});
