import { isFeatureUnlocked } from '../../data/empireHQ';
import React, { memo, useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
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

const TownBalances = memo(function TownBalances({ dark }: { dark: boolean }) {
  useLanguage();
  const {width,fontScale} = useWindowDimensions();
  const compact = width < 365 || fontScale > 1.3;
  const labelInk=dark?'#C2D5C8':'#485F54';
  const cashInk=dark?'#F2CE85':'#825316';
  const incomeInk=dark?'#A9DEB6':'#24634B';
  const valueInk=dark?'#F6EFDA':'#253C3A';
  const money = useGameStore(s => s.money.toNumber());
  const income = useGameStore(s => s.incomePerSecond().toNumber());
  const worth = useGameStore(s => s.netWorth());

  return (
    <View pointerEvents="none" style={s.balanceBand}>
      <View style={[s.balances,dark && s.balancesDark]} testID="town-balances">
        <View style={[s.balance, s.cashBalance]}>
          <View style={s.balanceHeading}>
            <Coins size={12} color={cashInk} />
            <T3D localize variant="caption" size={10} color={labelInk} stroke={0} numberOfLines={2} style={s.balanceLabel}>
              Cash on hand
            </T3D>
          </View>
          <T3D variant="valueSm" size={17} color={cashInk} stroke={0} numberOfLines={1} adjustsFontSizeToFit style={s.balanceValue}>
            {fmt(money)}
          </T3D>
        </View>

        <View style={s.balance}>
          <View style={s.balanceHeading}>
            <TrendingUp size={12} color={incomeInk} />
            <T3D localize variant="caption" size={10} color={labelInk} stroke={0} numberOfLines={2} style={s.balanceLabel}>
              {compact ? 'Income' : 'Income / second'}
            </T3D>
          </View>
          <T3D variant="valueSm" size={17} color={income < 0 ? (dark?'#F1A78E':'#923F28') : incomeInk} stroke={0} numberOfLines={1} adjustsFontSizeToFit style={s.balanceValue}>
            {fmt(income)}{compact ? ' ' + t('/sec') : ''}
          </T3D>
        </View>

        <View style={s.balance}>
          <View style={s.balanceHeading}>
            <Landmark size={12} color={valueInk} />
            <T3D localize variant="caption" size={10} color={labelInk} stroke={0} numberOfLines={2} style={s.balanceLabel}>
              Net worth
            </T3D>
          </View>
          <T3D variant="valueSm" size={17} color={valueInk} stroke={0} numberOfLines={1} adjustsFontSizeToFit style={s.balanceValue}>
            {fmt(worth)}
          </T3D>
        </View>
      </View>
    </View>
  );
});

function TownDockButton({
  label,
  accessibilityLabel,
  icon,
  featured = false,
  onPress,
}: {
  label: string;
  accessibilityLabel?: string;
  featured?: boolean;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(accessibilityLabel ?? label)}
      onPress={onPress}
      style={({ pressed }) => [s.dockButton, pressed && { opacity: 0.7 }]}
    >
      <View style={[s.dockIcon, featured && s.featuredIcon]}>{icon}</View>
      <T3D localize variant="caption" size={10} stroke={0} color="#F7EDCF" numberOfLines={1} adjustsFontSizeToFit>
        {label}
      </T3D>
    </Pressable>
  );
}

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
  onWorld,
  onInventory,
  onReports,
  onDaily,
  onWork,
  signedIn = false,
  sharedStep,
  header,
  paused = false,
}: {
  onOpen: (destination: TownDestination) => void;
  onWorld: () => void;
  onInventory?: () => void;
  onReports?: () => void;
  onDaily?: () => void;
  onWork?: (route: TownWorkRoute) => void;
  signedIn?: boolean;
  sharedStep?: 'join' | 'training' | 'explore';
  header?: React.ReactNode;
  paused?: boolean;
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
  const armyOpen = useGameStore(state => isFeatureUnlocked(state.hqLevel, 'army', state.hqLegacyAccess));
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
  } else if (onWork && progress.upgradeId) {
    action = { destination: 'Empire', title: 'Upgrade your business', detail: 'An upgrade raises income from the properties you already own.',
      route: { kind: 'property', id: progress.upgradeId } };
  } else if (onWork && !progress.hasFleet) {
    action = { destination: 'Transport', title: 'Buy your first vehicle', detail: 'Vehicles earn income and produce supplies for your local army.' };
  } else if (onWork && armyOpen && !signedIn && !progress.campaignCleared && (progress.supplyProduction || progress.hasTroops)) {
    action = { destination: 'Army', title: progress.hasTroops ? 'Play the campaign' : progress.training ? 'View training queue' : 'Train your first troops',
      detail: progress.hasTroops ? 'Send a formation on a campaign mission.' : 'Use supplies from your businesses in the Barracks.',
      route: { kind: 'tab', tab: 'Army', focus: progress.hasTroops ? 'campaigns' : 'barracks' } };
  } else if (onWork && armyOpen && sharedStep) {
    action = { destination: 'Army',
      title: sharedStep === 'join' ? 'Open your shared estate' : sharedStep === 'training' ? 'Prepare your garrison' : 'Explore the shared world',
      detail: sharedStep === 'training' ? 'Review your troops and military supplies.' : 'Find expeditions, other players and alliances.',
      route: sharedStep === 'training' ? { kind: 'tab', tab: 'Army', focus: 'world_training' } : { kind: 'world' } };
  }
  const destination = action?.destination;
  const actionTitle = action?.title ?? nextTask?.description ?? nextTask?.title ?? (daily?.length ? 'Completed' : 'Daily challenges');
  const actionLabel = action?.detail ?? (destination ? TOWN_BUILDINGS.find(building => building.destination === destination)?.label : 'Daily challenges');
  useRegisterCoachmark(focused && !paused ? guide?.coachmark : null, guideRef);

  const open = useCallback((id: TownDestination) => { haptics.tap(); onOpen(id); }, [onOpen]);
  const measure = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const width = Math.round(layout.width), height = Math.round(layout.height);
    setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
  }, []);
  const retry = () => { setMarkers([]); setFailed(false); };
  const places = TOWN_BUILDINGS.map(building => {
    const id = building.destination;
    const attention = id === 'Empire' ? Number(needsRepair) : id === 'Transport' ? Number(fuelEmpty)
      : id === 'Industry' || id === 'Markets' ? 0 : badges[id === 'Overview' ? 'Dashboard' : id];
    return { id, title: building.label, description: TOWN_PURPOSES[id], attention,
      finishAt: id === 'Empire' ? finishAt : undefined, working: id === 'Empire' && !!finishAt };
  });
  const hasScene = focused && viewport.width > 0 && viewport.height > 0 && !failed;
  const priority = destination ?? (needsRepair || finishAt ? 'Empire' : undefined);
  const labels = hasScene ? visibleTownLabels(markers, viewport.width, viewport.height, hudHeight, dockHeight + 4, priority, LABEL_WIDTHS) : [];

  return <View {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.root, { backgroundColor: dark ? '#30493D' : '#A6B884' }])} testID="town-hub">
    <View {...directionProps('ltr', s.stage)} onLayout={measure} testID="town-scene">
      {hasScene && <TownScene ref={scene} {...viewport} dark={dark} reduced={reduced} graphics={graphics} dashboard active={!paused}
        topInset={hudHeight} bottomInset={dockHeight} construction={!!finishAt} preferred={priority}
        onMarkers={setMarkers} onSelect={open} onFailure={() => setFailed(true)} />}
      {failed && <ScrollView style={[s.unavailable, { top: hudHeight + 10, bottom: dockHeight + 8 }]}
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
        {header}<TownBalances dark={dark}/><CloudConflictPanel compact/>
      </View>
    </View>

    <View pointerEvents="box-none" onLayout={event => setDockHeight(Math.ceil(event.nativeEvent.layout.height))}
      style={[s.dockOverlay, { paddingBottom: insets.bottom + 8 }]}>
      <LinearGradient pointerEvents="none" style={s.bottomShade}
        colors={['rgba(20,42,30,0)', 'rgba(20,42,30,.87)']} />
      <View pointerEvents="box-none" style={s.footer}>
        {(destination || onDaily) && <Pressable ref={guideRef} accessibilityRole="button"
          accessibilityLabel={translateLabel(actionTitle)} accessibilityHint={actionLabel ? t(actionLabel) : undefined}
          testID="town-next-action" onPress={() => action?.route && onWork ? onWork(action.route) : destination ? open(destination) : onDaily?.()}
          style={({ pressed }) => [s.task, compact && s.taskCompact, pressed && s.pressed]}>
          <View style={s.taskIcon}>
            {destination === 'Empire' ? <Building2 size={19} color="#F4D08E"/> : destination === 'Transport' ? <Fuel size={18} color="#F4D08E"/>
              : <IllustratedEmblem name={destination ? 'compass' : 'scroll'} size={24} />}
          </View>
          <View style={s.taskCopy}>
            <T3D localize variant="heading" size={15} stroke={0} color="#233F32" numberOfLines={2}>{actionTitle}</T3D>
            {!compact && actionTitle !== actionLabel && <View style={s.taskMeta}>
              <T3D localize variant="caption" size={10} stroke={0} color="#526754" numberOfLines={2} style={s.taskDetail}>{actionLabel}</T3D>
              {!destination && !!daily?.length && <T3D size={10} stroke={0} color="#526754">{daily.length - daily.filter(task => !completed?.includes(task.id)).length}/{daily.length}</T3D>}
            </View>}
          </View>
          {destination === 'Empire' && finishAt && <View style={s.taskTime}><TownWorkTimer finishAt={finishAt} /></View>}
          <View style={s.taskArrow}><ArrowUpRight size={18} color="#244136" style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined} /></View>
        </Pressable>}
        <View style={[s.harborDock,s.bottomDock]} testID="town-quick-dock">
          {onInventory && <TownDockButton label="Inventory" icon={<IllustratedEmblem name="chest" size={25}/>} onPress={onInventory} />}
          <TownDockButton label="World" featured icon={<IllustratedEmblem name="compass" size={30}/>} onPress={onWorld} />
          {onReports && <TownDockButton label="Reports" accessibilityLabel="Battle Reports" icon={<IllustratedEmblem name="ledger" size={24}/>} onPress={onReports} />}
          <HubPlaces title="Places" directoryOnly places={places} onOpen={id => {
            const place = places.find(item => item.id === id);
            if (place) open(place.id);
          }} />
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
  balanceBand: { paddingHorizontal: 12, paddingTop: 3, paddingBottom: 4 },
  balances: { flexDirection: 'row', alignItems: 'center', paddingVertical: 7, paddingHorizontal: 11, borderRadius: 13,
    backgroundColor: 'rgba(250,245,225,.97)', borderWidth: 1, borderColor: '#F7EECD' },
  balancesDark: { backgroundColor: '#213D34', borderColor: '#607A61' },
  balance: { flex: 1, minWidth: 0, gap: 1, paddingStart: 10, borderStartWidth: StyleSheet.hairlineWidth, borderColor: '#9BAE93' },
  cashBalance: { paddingStart: 0, borderStartWidth: 0 },
  balanceHeading: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  balanceLabel: { fontFamily: 'Nunito_600SemiBold' },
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
  harborDock: {
    borderRadius: 21, overflow: 'hidden',
    borderWidth: 1, borderColor: '#AFAD87', backgroundColor: '#1C382F',
  },
  task: { minHeight: 52, paddingVertical: 5, paddingHorizontal: 8, backgroundColor: '#FAEED2', flexDirection: 'row',
    alignItems: 'center', gap: 9, borderRadius: 14, borderWidth: 1, borderBottomWidth: 3, borderColor: '#AE9363' },
  taskIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: '#2D503F', alignItems: 'center', justifyContent: 'center' },
  taskArrow: { width: 30, height: 30, borderRadius: 8, backgroundColor: '#E8D7AE', alignItems: 'center', justifyContent: 'center' },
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
