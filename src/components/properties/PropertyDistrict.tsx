import { SceneHudContent } from '../districts/SceneHudContent';
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ArrowLeft, ArrowUpRight, Hammer, House, List, PiggyBank } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn3D, Caption, IconBtn3D, SearchField3D, Tabs3D, T3D } from '../ui3d';
import { PropertyScene } from './PropertyScene';
import type { PropertyMarker, PropertySceneHandle } from './propertyEngine';
import { filterPropertyLots, propertyWorkProgress, suggestPropertyLot, type PropertyLot } from '../../data/propertyDistrict';
import { useNow } from '../../context/ClockContext';
import { fmt } from '../../theme/tokens';
import { t, useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';
import { useSkinTheme } from '../../theme/skinTheme';
import { SurfaceProvider } from '../ui3d/SurfaceContext';
import { useGameStore } from '../../store/gameStore';
import { SceneCameraTools } from '../districts/SceneCameraTools';
import { SceneGestureOverlay, SceneLabel } from '../districts/SceneGestureOverlay';
import { SceneEntryMarker } from '../districts/SceneEntryMarker';
import { SceneWarningBadge } from '../districts/SceneWarningBadge';
import { useRegisterCoachmark } from '../../context/CoachmarkContext';
import { useGraphicsQuality } from '../../hooks/useGraphicsQuality';
import { toNumberSafe } from '../../lib/num';

export const PropertyDistrict = memo(function PropertyDistrict({ lots, active, onSelect, onList, onBack, onHome }: {
  lots: PropertyLot[]; active: boolean; onSelect: (id: string) => void; onList: () => void;
  onBack?: () => void; onHome?: () => void;
}) {
  const language = useLanguage(), theme = useSkinTheme(), scene = useRef<PropertySceneHandle>(null), graphics = useGraphicsQuality();
  const [query, setQuery] = useState(''), [owned, setOwned] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 }), [markers, setMarkers] = useState<PropertyMarker[]>([]), [failed, setFailed] = useState(false), [revision, setRevision] = useState(0);
  const insets = useSafeAreaInsets(), cash = useGameStore(state => toNumberSafe(state.money));
  const [headerHeight, setHeaderHeight] = useState(174);
  const tutorialStep = useGameStore(state => state.tutorialStep);
  const tutorialId = tutorialStep === 2 ? 'apartment' : tutorialStep === 3 ? lots.find(lot => lot.count > 0)?.id : undefined;
  const tutorialRef = useRef<View>(null);
  const tutorialVisible = active && !!tutorialId && markers.some(marker => marker.id === tutorialId) && !query && (!owned || tutorialStep === 3);
  useRegisterCoachmark(tutorialVisible ? tutorialStep === 2 ? 'buy-first-property' : 'property-card' : null, tutorialRef);
  const short = size.height > 0 && size.height < 600;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The translator reads global language; changing language must invalidate these labels.
  const visible = useMemo(() => filterPropertyLots(lots, query, owned, lot => t(lot.name)), [lots, query, owned, language.code]);
  const selected = visible.find(lot => lot.id === selectedId);
  const suggestion = useMemo(() => suggestPropertyLot(visible, cash), [visible, cash]);
  const nextReason = suggestion?.kind === 'new' ? t('New property type') : suggestion?.kind === 'payback' ? t('Fastest payback') : t('Save up for');
  const nextHint = suggestion ? `${nextReason} · ${fmt(suggestion.lot.cost)}` : '';
  const nextLabel = suggestion ? `${t('Next')}: ${t(suggestion.lot.name)}` : '';
  const updateMarkers = useCallback((next: PropertyMarker[]) => setMarkers(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next), []);
  const select = useCallback((id: string) => { if (!visible.some(lot => lot.id === id)) return; scene.current?.highlight(id); setSelectedId(id); onSelect(id); }, [visible, onSelect]);
  const deselect = useCallback(() => { scene.current?.highlight(null); setSelectedId(null); }, []);
  const fail = useCallback(() => setFailed(true), []);
  const dark = theme.name === 'dark';
  return <View style={styles.root} testID="property-district">
    <SurfaceProvider material="steel"><View style={[styles.header, { paddingTop: insets.top + 10 }]} onLayout={event => setHeaderHeight(Math.round(event.nativeEvent.layout.height))} pointerEvents="box-none">
      <LinearGradient pointerEvents="none" colors={['rgba(13,36,32,0.96)', 'rgba(13,36,32,0.85)', 'rgba(13,36,32,0)']} locations={[0,.65,1]} style={[styles.headerShade, { height: headerHeight + 45 }]} />
      <SceneHudContent>
      <View pointerEvents="box-none" style={styles.heading}>
        {onBack && <IconBtn3D size={40} shape="circle" material="steel" accessibilityLabel="Back" icon={<ArrowLeft size={20} color="#F3E6BF" style={language.rtl?{transform:[{scaleX:-1}]}:undefined}/>} onPress={onBack} />}
        <View pointerEvents="none" style={styles.title}><Caption localize size={10} color="#BDD5C5">Real Estate</Caption><T3D localize variant="heading" size={23} stroke={0} color="#FFF3D4">Properties</T3D></View>
        {onHome && !onBack && <IconBtn3D size={40} shape="circle" material="teal" accessibilityLabel="Return to town" icon={<House size={19} color="#FFF3D4" />} onPress={onHome} />}
      </View>
      {!short && <View pointerEvents="none" style={styles.balances}>
        {[[fmt(cash), 'Cash on hand', '#F9D486'], [String(lots.reduce((sum, lot) => sum + lot.count, 0)), 'Owned', '#FFFFFF'], [fmt(lots.reduce((sum, lot) => sum + lot.income, 0)), 'Base income / sec', '#A7DDB9']].map(([value, label, color]) => <View key={label} style={styles.balance}>
          <Caption localize size={10} color="#BED2C5" numberOfLines={1}>{label}</Caption><T3D variant="valueSm" size={17} stroke={0} color={color} numberOfLines={1} adjustsFontSizeToFit>{value}</T3D>
        </View>)}
      </View>}
    <View style={styles.filters}>
      <SearchField3D value={query} onChangeText={setQuery} placeholder="Search properties" accessibilityLabel="Search properties" style={{flex:1}}/>
      <Tabs3D tabs={[{ key: 'all', label: 'All' }, { key: 'owned', label: 'Owned' }]} active={owned ? 'owned' : 'all'}
        onChange={key => setOwned(key === 'owned')} material="teal" trackMaterial="steel" style={styles.filterTabs} />
    </View>
    </SceneHudContent>
    </View></SurfaceProvider>
    <View {...directionProps('ltr', styles.stage)} testID="property-district-stage" onLayout={event => {
      const { width, height } = event.nativeEvent.layout;
      setSize(previous => previous.width === Math.round(width) && previous.height === Math.round(height) ? previous : { width: Math.round(width), height: Math.round(height) });
    }}>
      {visible.length > 0 && size.width > 0 && size.height > 0 && !failed && <PropertyScene key={revision} ref={scene}
        width={size.width} height={size.height} topInset={headerHeight + 10} bottomInset={insets.bottom + (short ? 75 : 135)} dark={dark} graphics={graphics} active={active} lots={visible} selectedId={selected?.id ?? null} onDeselect={deselect} onMarkers={updateMarkers} onSelect={select} onFailure={fail} />}
      <SceneGestureOverlay testID="property-label-gestures" onPan={(dx,dy)=>scene.current?.pan(dx,dy)} onZoom={amount=>scene.current?.zoom(amount)}>
      {!failed && visible.length > 0 && (() => {
        const occupied: { x:number; y:number }[] = [];
        let names = 0;
        return [...markers].sort((a,b) => Number(b.id === selectedId)-Number(a.id === selectedId)).map(marker => {
        const lot = visible.find(value => value.id === marker.id); if (!lot) return null;
        if (marker.x < 22 || marker.x > size.width - 22 || marker.y < headerHeight + 28 || marker.y > size.height - insets.bottom - 34) return null;
        const width = Math.min(112, size.width * .3);
        const needsRefurbishment = lot.count > 0 && lot.condition < 50 && lot.work !== 'refurbish';
        const named = lot.id === selectedId || (names < 5 && !occupied.some(point => Math.abs(point.x-marker.x)<width+8 && Math.abs(point.y-marker.y)<36));
        if (named) { names++; occupied.push(marker); }
        return <SceneLabel ref={tutorialVisible && lot.id === tutorialId ? tutorialRef : undefined} key={lot.id} testID={`property-lot-${lot.id}`} accessibilityRole="button" accessibilityLabel={t(lot.name)} accessibilityHint={needsRefurbishment ? `${t('Needs refurbishment')} · ${Math.floor(Math.max(0, lot.condition))}% · ${t('View details')}` : t('View details')}
          onPress={() => select(lot.id)} onHoverIn={() => scene.current?.highlight(lot.id)} onHoverOut={() => scene.current?.highlight(selectedId)}
          onFocus={() => scene.current?.highlight(lot.id)} onBlur={() => scene.current?.highlight(selectedId)}
          style={({ pressed }) => [styles.label, { width: named ? width : 44, left: Math.max(4, Math.min(size.width-(named ? width : 44)-4,marker.x - (named ? width : 44) / 2)), top: marker.y - 10, opacity: pressed ? .65 : 1 }]}>
          {needsRefurbishment && <SceneWarningBadge label="Needs refurbishment" testID={`property-refurbish-warning-${lot.id}`} />}
          {named ? <T3D localize variant="buttonSm" size={12} color={lot.id === selectedId ? '#FFE092' : '#FFFFFF'} stroke={0} align="center" numberOfLines={2} style={styles.mapText}>{lot.name}</T3D> : <SceneEntryMarker color={lot.work !== 'none' ? '#FFD275' : '#C7E6CF'} />}
          {lot.work !== 'none' && <PropertyWorkPin lot={lot} active={active} />}
        </SceneLabel>;
      }); })()}</SceneGestureOverlay>
      {(failed || !visible.length) && <View style={[styles.empty, { paddingTop: headerHeight }]}>
        <T3D localize variant="heading" size={18} align="center">{failed ? '3D view unavailable' : 'No properties found'}</T3D>
        {failed && <Btn3D label="Retry" material="teal" onPress={() => { setFailed(false); setRevision(value => value + 1); }} />}
        {!failed && <Btn3D label="All" material="teal" onPress={() => { setQuery(''); setOwned(false); }} />}
        <Btn3D label="List" material="steel" onPress={onList} />
      </View>}
    </View>
    {/* One next step plus the full list, the same dock shape the Capital map uses (UI redesign). */}
    {!failed && visible.length > 0 && <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[styles.dock, { paddingBottom: insets.bottom + 10 }]} testID="property-dock">
      <LinearGradient pointerEvents="none" colors={['rgba(13,36,32,0)', 'rgba(13,36,32,0.9)']} style={StyleSheet.absoluteFill} />
      {suggestion && <Btn3D testID="property-next" block material={suggestion.kind === 'save' ? 'dim' : 'green'}
        accessibilityLabel={nextLabel} label={suggestion.lot.name} sublabel={nextHint}
        icon={suggestion.kind === 'save' ? <PiggyBank size={18} color="#FFFFFF" /> : <ArrowUpRight size={18} color="#FFFFFF" />}
        onPress={() => select(suggestion.lot.id)} style={styles.next} contentStyle={styles.nextContent} />}
      <Btn3D testID="property-open-list" label="List" accessibilityLabel={t('All properties as a list')} material="steel" size="sm"
        icon={<List size={18} color="#FFFFFF" />} onPress={onList} style={styles.listButton} />
    </View></SurfaceProvider>}
    {!failed && visible.length > 0 && <SurfaceProvider material="steel"><View pointerEvents="box-none" style={[styles.cameraTools, { top: headerHeight + 14 }]}>
      <SceneCameraTools size={38} onZoom={amount=>scene.current?.zoom(amount)} onReset={()=>scene.current?.reset()} />
    </View></SurfaceProvider>}
  </View>;
});
const PropertyWorkPin = memo(function PropertyWorkPin({ lot, active }: { lot: PropertyLot; active: boolean }) {
  const now = useNow(1000, active);
  return <View style={styles.workPin} testID={`property-work-marker-${lot.id}`}><Hammer size={11} color="#FFDA83" /><Caption size={10} color="#FFEDBF">{propertyWorkProgress(lot,now).time}</Caption></View>;
});
export const PropertyWorkLabel = memo(function PropertyWorkLabel({ lot, active }: { lot: PropertyLot; active: boolean }) {
  const now = useNow(1000, active), status = propertyWorkProgress(lot, now);
  return <View style={styles.work} testID={`property-work-${lot.id}`}>
    <View style={styles.workRow}><Hammer size={13} color="#FFDA83" /><Caption localize size={10} color="#FFDA83" numberOfLines={1}>{lot.work === 'upgrade' ? 'Upgrading...' : lot.work === 'refurbish' ? 'Refurbishing...' : 'Building'}</Caption></View>
    <Caption size={12} color="#FFFFFF" align="center">{status.time}</Caption>
    <View style={styles.workTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(status.progress * 100) }}><View style={[styles.workFill, { width: `${status.progress * 100}%` }]} /></View>
  </View>;
});
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: '#42684F' },
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, gap: 10, paddingHorizontal: 14, paddingBottom: 10 },
  headerShade: { position: 'absolute', top: 0, left: 0, right: 0 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 10 }, title: { flex: 1, minWidth: 0 },
  balances: { flexDirection: 'row', gap: 12 }, balance: { flex: 1, minWidth: 0, gap: 1 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  search: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#1C3C34', borderWidth: 1, borderColor: '#597A64', borderRadius: 6, paddingHorizontal: 9 }, input: { flex: 1, minWidth: 0, fontSize: 13, height: 44 }, filterTabs: { width: 144 },
  stage: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', backgroundColor: '#6F8E75' },
  label: { position: 'absolute', minHeight: 44, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 2 },
  mapText: { textShadowColor: '#193E30', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
  dot: { width: 6, height: 6, borderRadius: 3, borderWidth: 1, borderColor: '#FFF0CB', backgroundColor: '#50866C', marginTop: 8 },
  cameraTools: { position: 'absolute', right: 12, gap: 6 },
  inspector: { position: 'absolute', left: 12, right: 12, backgroundColor: '#183A32', borderWidth: 1, borderColor: '#72866A', borderRadius: 8, padding: 12, gap: 6, maxWidth: 440, alignSelf: 'center' },
  selectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, selectionBody: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  workPin: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: '#193B30D9', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  work: { gap: 3, marginTop: 3 }, workRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  workTrack: { height: 4, backgroundColor: '#102F28', borderRadius: 2, overflow: 'hidden' }, workFill: { height: 4, backgroundColor: '#F5CB6B' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 12 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 9, flexDirection: 'row', alignItems: 'stretch', gap: 8, paddingHorizontal: 12, paddingTop: 18 },
  next: { flex: 1, minWidth: 0 }, nextContent: { justifyContent: 'flex-start', paddingHorizontal: 12 }, listButton: { flexShrink: 0, alignSelf: 'center' },
});
