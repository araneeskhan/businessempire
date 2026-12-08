import { isFeatureUnlocked } from '../../data/empireHQ';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { InteractionManager, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useIsFocused } from '@react-navigation/native';
import { ArrowUpRight, Building2, Coins, Factory, Fuel, Hammer, Landmark, TrainFront, TrendingUp, TriangleAlert } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Btn3D, T3D } from '../ui3d';
import { useGameStore } from '../../store/gameStore';
import { useTabBadges } from '../../hooks/useTabBadges';
import { useRegisterCoachmark } from '../../context/CoachmarkContext';
import { TOWN_BUILDINGS, TOWN_PURPOSES, townTutorialDestination, type TownDestination } from '../../data/town';
import { HubPlaces } from '../districts/HubPlaces';
import { IllustratedEmblem } from '../ui3d/IllustratedEmblem';
import { TownScene } from '../town/TownScene';
import { TownBackdrop } from '../town/TownBackdrop';
import { SceneReadyProvider } from '../ui3d/ScreenTransition';
import { afterPaint } from '../../lib/afterPaint';
import type { TownMarker, TownSceneHandle } from '../town/townEngine';
import { SceneGestureOverlay, SceneLabel } from '../districts/SceneGestureOverlay';
import { SceneCameraTools } from '../districts/SceneCameraTools';
import { visibleTownLabels } from './townLabels';
import { useTownProgress, useTownWork, type TownWorkRoute } from './townWork';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useGraphicsQuality } from '../../hooks/useGraphicsQuality';
import { useScreenNow } from '../../context/ClockContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, translateLabel, useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';
import { useSkinTheme } from '../../theme/skinTheme';
import { haptics } from '../../theme/haptics';
import { fmt, fmtTime } from '../../theme/tokens';
import { CloudConflictPanel } from '../CloudConflictPanel';
import { MarchPill } from '../army/MarchesPanel';
import { GLASS, GLASS_INK } from '../ui/glass';
import { TownFunctionBar, TownSideRail, chatRailIcon, type RailButton } from './TownRails';
import { CityBuilder } from '../city/CityBuilder';

/**
 * Cash is the hero number; income and net worth sit beside it at a smaller size
 * (docs/UI_BRIEF.md rule 3). One glass strip, no inner boxes.
 */
const TownBalances = memo(function TownBalances() {
  useLanguage();
  const {width,fontScale} = useWindowDimensions();
  const compact = width < 365 || fontScale > 1.3;
  const money = useGameStore(s => s.money.toNumber());
  const income = useGameStore(s => s.incomePerSecond().toNumber());
  const worth = useGameStore(s => s.netWorth());

  return (
    <View pointerEvents="none" style={s.balanceBand}>
      <View style={[GLASS, s.balances]} testID="town-balances">
        <View style={s.cashBalance}>
          <View style={s.balanceHeading}>
            <Coins size={12} color={GLASS_INK.money} />
            <T3D localize variant="caption" size={10} color={GLASS_INK.soft} stroke={0} numberOfLines={1} style={s.balanceLabel}>Cash on hand</T3D>
          </View>
          <T3D variant="valueSm" size={compact ? 19 : 22} color={GLASS_INK.money} stroke={0} numberOfLines={1} adjustsFontSizeToFit style={s.balanceValue}>
            {fmt(money)}
          </T3D>
        </View>
        <View style={s.balance}>
          <View style={s.balanceHeading}>
            <TrendingUp size={11} color={income < 0 ? GLASS_INK.bad : GLASS_INK.good} />
            <T3D localize variant="caption" size={10} color={GLASS_INK.soft} stroke={0} numberOfLines={1} style={s.balanceLabel}>Income</T3D>
          </View>
          <T3D variant="valueSm" size={15} color={income < 0 ? GLASS_INK.bad : GLASS_INK.good} stroke={0} numberOfLines={1} adjustsFontSizeToFit style={s.balanceValue}>
            {`${fmt(income)}${t('/sec')}`}
          </T3D>
        </View>
        <View style={s.balance}>
          <View style={s.balanceHeading}>
            <Landmark size={11} color={GLASS_INK.primary} />
            <T3D localize variant="caption" size={10} color={GLASS_INK.soft} stroke={0} numberOfLines={1} style={s.balanceLabel}>Net worth</T3D>
          </View>
          <T3D variant="valueSm" size={15} color={GLASS_INK.primary} stroke={0} numberOfLines={1} adjustsFontSizeToFit style={s.balanceValue}>
            {fmt(worth)}
          </T3D>
        </View>
      </View>
    </View>
  );
});

const DISTRICT_SIGN_ICONS = { Empire: Building2, Industry: Factory, Transport: TrainFront };
const LABEL_WIDTHS: Partial<Record<TownDestination, number>> = {
  Empire: 113, Transport: 88, Industry: 87, Overview: 86, Portfolio: 81, Markets: 69, Legal: 61, Crime: 59, HQ: 49, Army: 54,
};

function TownWorkTimer({ finishAt }: { finishAt: number }) {
  const now = useScreenNow();
  return <T3D localize size={11} stroke={0} color="#F9E5B1" style={s.workTimer}>{fmtTime(finishAt - now)}</T3D>;
}

export const TownHub = memo(function TownHub({
  onOpen,
  onInventory,
  onDaily,
  onWork,
  signedIn = false,
  sharedStep,
  header,
  paused = false,
  onWorld,
  onChat,
  onQuests,
  onAlliance,
  onInbox,
  inbox = 0,
  mode = 'town',
  onToggleMode,
  onOpenHQ,
  onMarket,
}: {
  onOpen: (destination: TownDestination) => void;
  onInventory?: () => void;
  onDaily?: () => void;
  onWork?: (route: TownWorkRoute) => void;
  signedIn?: boolean;
  sharedStep?: 'join' | 'training' | 'explore';
  header?: React.ReactNode;
  paused?: boolean;
  /** Travel & talk — the left rail. */
  onWorld?: () => void;
  onChat?: () => void;
  /** Your things — the labelled bar above the task card. */
  onQuests?: () => void;
  onAlliance?: () => void;
  onInbox?: () => void;
  inbox?: number;
  /** 'city' = the plot builder (data/cityBuilder.ts); 'town' = the 3D district town. */
  mode?: 'city' | 'town';
  onToggleMode?: () => void;
  onOpenHQ?: () => void;
  onMarket?: () => void;
}) {
  const language = useLanguage(), theme = useSkinTheme(), focused = useIsFocused();
  const insets = useSafeAreaInsets(), badges = useTabBadges(), reduced = useReducedMotion(), graphics = useGraphicsQuality();
  const scene = useRef<TownSceneHandle>(null), guideRef = useRef<View>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [hudHeight, setHudHeight] = useState(112), [dockHeight, setDockHeight] = useState(122);
  const [markers, setMarkers] = useState<TownMarker[]>([]);
  const [failed, setFailed] = useState(false);
  const guide = townTutorialDestination(useGameStore(state => state.tutorialStep));
  const daily = useGameStore(state => state.dailyChallenges);
  const completed = useGameStore(state => state.completedChallengeIds);
  // Never suggest an area the Empire HQ has not opened yet (boolean selectors only).
  const legalOpen = useGameStore(state => isFeatureUnlocked(state.hqLevel, 'legal', state.hqLegacyAccess));
  const { hasProperty, finishAt, workLabel, needsRepair, fuelEmpty, workId, repairId } = useTownWork();
  const progress = useTownProgress();
  const nextTask = daily?.find(task => !completed?.includes(task.id));
  const compact = viewport.height > 0 && viewport.height < 600;
  const dark = theme.name === 'dark';

  let action: { destination: TownDestination; title: string; detail?: string; route?: TownWorkRoute } | undefined;
  if (guide && guide.destination !== 'Empire') action = { destination: guide.destination, title: guide.label };
  else if (onWork && !guide && legalOpen && (progress.legalDebt || progress.hasCase)) {
    action = { destination: 'Legal', title: progress.legalDebt ? 'Pay judgment debt' : 'Respond to your inquiry',
      detail: progress.legalDebt ? 'Review the balance and choose a payment.' : 'Review your deadline and response options.',
      route: { kind: 'tab', tab: 'Legal', focus: 'casework' } };
  } else if (!guide && fuelEmpty) {
    action = { destination: 'Transport', title: 'Refuel your fleet', detail: 'Restore income from your vehicles.' };
  } else if (workLabel || needsRepair || !hasProperty || guide) {
    const propertyId = workId ?? repairId ?? (!hasProperty ? 'apartment' : undefined);
    action = { destination: 'Empire', title: workLabel ?? (needsRepair ? 'Needs refurbishment' : 'Build your first apartment'),
      detail: workLabel ? undefined : needsRepair ? 'Restore the income lost to wear.' : 'Rent starts when construction finishes.',
      route: !guide && propertyId && onWork ? { kind: 'property', id: propertyId } : undefined };
  }
  // Goals (upgrade, first vehicle, troops, campaign, shared world) are the
  // Boss's Order's job, pinned at the top. This banner only carries what is
  // urgent or already in progress, then the daily challenge, so the screen
  // never shows two different "next steps" at once.
  const destination = action?.destination;
  const actionTitle = action?.title ?? nextTask?.description ?? nextTask?.title ?? (daily?.length ? 'Completed' : 'Daily challenges');
  const actionLabel = action?.detail ?? (destination ? TOWN_BUILDINGS.find(building => building.destination === destination)?.label : 'Daily challenges');
  useRegisterCoachmark(focused && !paused ? guide?.coachmark : null, guideRef);

  const open = useCallback((id: TownDestination) => { haptics.tap(); onOpen(id); }, [onOpen]);
  const measure = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const width = Math.round(layout.width), height = Math.round(layout.height);
    setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
  }, []);
  const retry = () => { setMarkers([]); setFailed(false); setDrawn(false); setSettled(false); drawnRef.current = false; sceneOpacity.value = 0; };
  const places = TOWN_BUILDINGS.map(building => {
    const id = building.destination;
    const attention = id === 'Empire' ? Number(needsRepair) : id === 'Transport' ? Number(fuelEmpty)
      : id === 'Industry' || id === 'Markets' ? 0 : badges[id === 'Overview' ? 'Dashboard' : id];
    return { id, title: building.label, description: TOWN_PURPOSES[id], attention,
      finishAt: id === 'Empire' ? finishAt : undefined, working: id === 'Empire' && !!finishAt };
  });
  // First frame first (docs/UI_BRIEF.md rule 6): the HUD and a painted backdrop
  // paint immediately; the WebGL town is armed only after that frame has been
  // shown and interactions have settled, then fades in over the backdrop once it
  // has drawn. Building it in the navigation frame froze a budget phone on a
  // flat green screen.
  const [armed, setArmed] = useState(false), [drawn, setDrawn] = useState(false), [settled, setSettled] = useState(false);
  const drawnRef = useRef(false), sceneOpacity = useSharedValue(0);
  // Re-entry is free (rule 7): once armed, the scene stays mounted while Home is
  // blurred. useTownLifecycle already stops drawing on blur (and the tab is frozen),
  // so a kept scene costs no frames; tearing it down cost ~7 s of long tasks to
  // rebuild the GL context, shaders and shadow map on every return to Home.
  useEffect(() => {
    if (!focused || armed || mode === 'city') return;
    let task: { cancel: () => void } | undefined;
    const cancel = afterPaint(() => { task = InteractionManager.runAfterInteractions(() => setArmed(true)); });
    return () => { cancel(); task?.cancel(); };
  }, [focused, armed]);
  const onDrawn = useCallback(() => { if (!drawnRef.current) { drawnRef.current = true; setDrawn(true); } }, []);
  useEffect(() => {
    if (!drawn) return;
    sceneOpacity.value = withTiming(1, { duration: reduced ? 0 : 260 });
    const timer = setTimeout(() => setSettled(true), reduced ? 0 : 320);
    return () => clearTimeout(timer);
  }, [drawn, reduced, sceneOpacity]);
  const sceneStyle = useAnimatedStyle(() => ({ opacity: sceneOpacity.value }));
  const city = mode === 'city';
  const hasScene = !city && armed && viewport.width > 0 && viewport.height > 0 && !failed;
  const priority = destination ?? (needsRepair || finishAt ? 'Empire' : undefined);
  const sideRail: RailButton[] = [
    ...(onWorld ? [{ key: 'world', label: 'World', emblem: 'map' as const, onPress: onWorld, testID: 'town-world-map' }] : []),
    ...(onChat ? [{ key: 'chat', label: 'Chat', icon: chatRailIcon, onPress: onChat, testID: 'town-chat' }] : []),
    ...(onToggleMode ? [{ key: 'mode', label: city ? 'Districts' : 'City', emblem: (city ? 'compass' : 'anvil') as 'compass' | 'anvil',
      onPress: onToggleMode, testID: 'town-mode-toggle' }] : []),
  ];
  const functionBar: RailButton[] = [
    ...(onInventory ? [{ key: 'items', label: 'Items', emblem: 'chest' as const, onPress: onInventory, testID: 'town-inventory' }] : []),
    ...(onQuests ? [{ key: 'quests', label: 'Quests', emblem: 'scroll' as const, badge: badges.Portfolio || undefined, onPress: onQuests }] : []),
    ...(onAlliance ? [{ key: 'alliance', label: 'Alliance', emblem: 'shield' as const, onPress: onAlliance }] : []),
    ...(onInbox ? [{ key: 'mail', label: 'Mail', emblem: 'mail' as const, badge: inbox || undefined, onPress: onInbox, testID: 'town-inbox' }] : []),
  ];
  const labels = hasScene ? visibleTownLabels(markers, viewport.width, viewport.height, hudHeight, dockHeight + 4, priority, LABEL_WIDTHS) : [];

  return <View {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.root, { backgroundColor: dark ? '#30493D' : '#A6B884' }])} testID="town-hub">
    <View {...directionProps('ltr', s.stage)} onLayout={measure} testID="town-scene">
      {city && <CityBuilder width={viewport.width} height={viewport.height} topInset={hudHeight} bottomInset={dockHeight}
        onOpenHQ={() => onOpenHQ ? onOpenHQ() : open('Overview')} onWorld={() => onWorld?.()} onMarket={() => onMarket ? onMarket() : open('Markets')} />}
      {!city && !settled && !failed && <TownBackdrop width={viewport.width} height={viewport.height} dark={dark} />}
      {hasScene && <Animated.View style={[StyleSheet.absoluteFill, sceneStyle]}><SceneReadyProvider value={onDrawn}>
        <TownScene ref={scene} {...viewport} dark={dark} reduced={reduced} graphics={graphics} dashboard active={!paused}
          topInset={hudHeight} bottomInset={dockHeight} construction={!!finishAt} preferred={priority}
          onMarkers={setMarkers} onSelect={open} onFailure={() => setFailed(true)} />
      </SceneReadyProvider></Animated.View>}
      {!city && failed && <ScrollView style={[s.unavailable, { top: hudHeight + 10, bottom: dockHeight + 8 }]}
        contentContainerStyle={s.fallback} showsVerticalScrollIndicator={false}>
        <View style={s.fallbackHeading}>
          <T3D localize variant="heading" size={17} stroke={0} color="#FFF2D2">3D view unavailable</T3D>
          <Btn3D label="Retry" size="sm" material="teal" onPress={retry} />
        </View>
        {places.map(place => <Btn3D key={place.id} label={place.title} sublabel={place.description}
          size="sm" block material="steel" onPress={() => open(place.id)} />)}
      </ScrollView>}
      {hasScene && <>
        <SceneGestureOverlay testID="town-label-gestures" onPan={(dx, dy) => scene.current?.pan(dx, dy)} onZoom={amount => scene.current?.zoom(amount)}>
          {labels.map(({ destination: id, x, y, width }) => {
            const place = places.find(item => item.id === id)!;
            const status = id === 'Empire' ? workLabel ?? (needsRepair ? 'Needs refurbishment' : undefined)
              : id === 'Transport' && fuelEmpty ? 'Out of fuel' : undefined;
            const StatusIcon = id === 'Transport' ? Fuel : finishAt ? Hammer : TriangleAlert;
            const working = id === 'Empire' && !!finishAt;
            const emphasized = priority === id || !!status;
            const DistrictIcon = id === 'Empire' || id === 'Industry' || id === 'Transport' ? DISTRICT_SIGN_ICONS[id] : undefined;
            const signColor = status && !working ? '#FFF1D4' : emphasized ? '#3C3020' : '#243B35';
            return <SceneLabel key={id} testID={`town-building-${id}`}
              accessibilityRole="button" accessibilityLabel={t(place.title)} accessibilityHint={t(status ?? place.description)}
              onFocus={() => scene.current?.highlight(id)} onBlur={() => scene.current?.highlight(null)}
              onPress={() => open(id)}
              style={({ pressed }) => [s.labelHit, { left: x, top: y, width }, pressed && s.pressed]}>
              <View pointerEvents="none" style={[s.sign, DistrictIcon && s.businessSign, emphasized && s.emphasizedSign, status && !working && s.warningSign]}>
                {status ? <StatusIcon size={12} color={signColor} /> : DistrictIcon && <DistrictIcon size={12} color="#305E53" />}
                <T3D localize variant="caption" size={DistrictIcon && id !== 'Transport' ? 12 : 11} stroke={0} color={signColor} numberOfLines={1} adjustsFontSizeToFit style={s.signName}>
                  {place.title}
                </T3D>
                {working && finishAt && <View style={s.signTimer}><TownWorkTimer finishAt={finishAt} /></View>}
              </View>
            </SceneLabel>;
          })}
        </SceneGestureOverlay>
        <View pointerEvents="box-none" style={[s.camera, { top: hudHeight + 9, end: Math.max(insets.right, insets.left, 12) }]}>
          <SceneCameraTools size={32} onReset={() => scene.current?.reset()} onZoom={amount => scene.current?.zoom(amount)} />
        </View>
      </>}
    </View>

    <View pointerEvents="box-none" onLayout={event => setHudHeight(Math.ceil(event.nativeEvent.layout.height))} style={s.topOverlay}>
      <LinearGradient pointerEvents="none" style={s.topShade}
        colors={dark ? ['#162B27','rgba(24,49,40,.76)','rgba(24,49,40,0)']
          : ['#4B624E','rgba(63,88,67,.66)','rgba(57,77,56,0)']} locations={[0,.43,1]} />
      <View pointerEvents="box-none" style={s.hudBody} testID="town-masthead">
        {header}<TownBalances/><MarchPill/><CloudConflictPanel compact/>
      </View>
    </View>

    <TownSideRail items={sideRail} top={hudHeight + 9} />
    <View pointerEvents="box-none" onLayout={event => setDockHeight(Math.ceil(event.nativeEvent.layout.height))}
      style={[s.dockOverlay, { paddingBottom: insets.bottom + 8 }]}>
      <LinearGradient pointerEvents="none" style={s.bottomShade}
        colors={['rgba(20,42,30,0)', 'rgba(20,42,30,.87)']} />
      <View pointerEvents="box-none" style={s.footer}>
        <TownFunctionBar items={functionBar} />
        <View style={s.footerRow}>
        {(destination || onDaily) && <Pressable ref={guideRef} accessibilityRole="button"
          accessibilityLabel={translateLabel(actionTitle)} accessibilityHint={actionLabel ? t(actionLabel) : undefined}
          testID="town-next-action" onPress={() => action?.route && onWork ? onWork(action.route) : destination ? open(destination) : onDaily?.()}
          style={({ pressed }) => [GLASS, s.task, compact && s.taskCompact, pressed && s.pressed]}>
          <View style={s.taskIcon}>
            {destination === 'Empire' ? <Building2 size={19} color="#F4D08E"/> : destination === 'Transport' ? <Fuel size={18} color="#F4D08E"/>
              : <IllustratedEmblem name={destination ? 'compass' : 'scroll'} size={24} />}
          </View>
          <View style={s.taskCopy}>
            <T3D localize variant="heading" size={15} stroke={0} color={GLASS_INK.primary} numberOfLines={2}>{actionTitle}</T3D>
            {!compact && actionTitle !== actionLabel && <View style={s.taskMeta}>
              <T3D localize variant="caption" size={10} stroke={0} color={GLASS_INK.soft} numberOfLines={2} style={s.taskDetail}>{actionLabel}</T3D>
              {!destination && !!daily?.length && <T3D size={10} stroke={0} color={GLASS_INK.money}>{daily.length - daily.filter(task => !completed?.includes(task.id)).length}/{daily.length}</T3D>}
            </View>}
          </View>
          {destination === 'Empire' && finishAt && <View style={s.taskTime}><TownWorkTimer finishAt={finishAt} /></View>}
          <View style={s.taskArrow}><ArrowUpRight size={18} color={GLASS_INK.primary} style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined} /></View>
        </Pressable>}
        {/* World and Reports moved to the Army tab and the town now shares the one
            bottom bar; Places stays here as the map's own index, like every district. */}
        <View style={s.placesRow} testID="town-quick-dock">
          <HubPlaces title="Places" menuOnly places={places} onOpen={id => {
            const place = places.find(item => item.id === id);
            if (place) open(place.id);
          }} />
        </View>
        </View>
      </View>
    </View>
  </View>;
});

const s = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  stage: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  topOverlay: { position: 'absolute', left: 0, right: 0, top: 0 },
  topShade: { ...StyleSheet.absoluteFillObject, bottom: -38 },
  bottomShade: { ...StyleSheet.absoluteFillObject, top: -20 },
  hudBody: { width: '100%', maxWidth: 960, alignSelf: 'center', paddingBottom: 5 },
  balanceBand: { paddingHorizontal: 12, paddingTop: 5, paddingBottom: 0 },
  balances: { flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 5, paddingHorizontal: 12, gap: 10 },
  balance: { flex: 1, minWidth: 0, gap: 1, paddingStart: 10, borderStartWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.16)' },
  cashBalance: { flex: 1.35, minWidth: 0, gap: 1 },
  balanceHeading: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  balanceLabel: { fontFamily: 'Nunito_700Bold' },
  balanceValue: { fontFamily: 'Nunito_800ExtraBold', fontVariant: ['tabular-nums'] },
  labelHit: { position: 'absolute', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  sign: {
    backgroundColor: 'rgba(249,241,215,.91)', borderRadius: 6, borderBottomWidth: 1,
    borderColor: '#787D60', paddingVertical: 2, paddingHorizontal: 5,
    maxWidth: '100%', flexDirection: 'row', gap: 4, alignItems: 'center', alignSelf: 'center',
  },
  businessSign: { backgroundColor: '#F7EDD3', paddingVertical: 4, paddingHorizontal: 6, borderWidth: 1, borderColor: '#9D997C' },
  emphasizedSign: { backgroundColor: '#F7DDA0', borderWidth: 1, borderColor: '#A87943' },
  warningSign: { backgroundColor: '#80482C', borderColor: '#ECC685' },
  signTimer: { backgroundColor: '#586750', paddingHorizontal: 3, borderRadius: 3 },
  signName: { minWidth: 0, flexShrink: 1, fontFamily: 'Nunito_800ExtraBold' },
  workTimer: { fontVariant: ['tabular-nums'], fontFamily: 'Nunito_800ExtraBold' },
  camera: { position: 'absolute' },
  unavailable: { position: 'absolute', start: 12, end: 12 },
  fallback: { width: '100%', maxWidth: 500, alignSelf: 'center', gap: 8, padding: 12, borderRadius: 15, backgroundColor: '#29483D' },
  fallbackHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dockOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, paddingHorizontal: 12, paddingTop: 5 },
  footer: { width: '100%', maxWidth: 500, alignSelf: 'center', gap: 7 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  placesRow: { flexShrink: 0 },
  inventory: { marginTop: 8 },
  harborDock: {
    borderRadius: 21, overflow: 'hidden',
    borderWidth: 1, borderColor: '#AFAD87', backgroundColor: '#1C382F',
  },
  task: { flex: 1, minWidth: 0, minHeight: 52, paddingVertical: 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 9 },
  taskIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: 'rgba(244,207,126,0.16)', alignItems: 'center', justifyContent: 'center' },
  taskArrow: { width: 30, height: 30, borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  taskCompact: { minHeight: 44, paddingVertical: 3 },
  taskCopy: { flex: 1, minWidth: 0 },
  taskMeta: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  taskDetail: { flexShrink: 1, minWidth: 0 },
  taskTime: { backgroundColor: '#375345', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 6 },
  bottomDock: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3, paddingHorizontal: 4 },
  dockButton: { minHeight: 50, flex: 1, minWidth: 0, gap: 2, alignItems: 'center', justifyContent: 'center' },
  dockIcon: { height: 28, justifyContent: 'center' },
  featuredIcon: { width: 42, borderRadius: 14, alignItems: 'center', backgroundColor: '#37574A' },
  pressed: { opacity: .8 },
});
