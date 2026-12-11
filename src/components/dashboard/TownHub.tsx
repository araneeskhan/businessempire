/**
 * Home = THE CITY (round 50: one map, no district/city split).
 *
 * The plot city (components/city/CityBuilder.tsx) is the only map in the game:
 * Empire HQ in the middle, the core buildings on plots around it, and the
 * business landmarks (Business · Port · Factory · Underworld) on
 * its edge, each opening its screen. Around it sit exactly four HUD groups:
 *
 *   top      → header (profile · HQ · alerts · menu) + balances + march pill
 *   left     → go / talk: World map · Chat
 *   bottom   → your stuff: Items · Rewards · Events · Mail, then ONE task card
 *   tab bar  → City · Business · Army · Quests · Alliance (navigation/MainTabBar)
 *
 * The old 3D district town, its labels, camera tools and "Places" index are gone.
 */
import { isFeatureUnlocked } from '../../data/empireHQ';
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { ArrowUpRight, Building2, Coins, Fuel, Landmark, TrendingUp } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon3D, T3D } from '../ui3d';
import { useGameStore } from '../../store/gameStore';
import { useRegisterCoachmark } from '../../context/CoachmarkContext';
import { TOWN_BUILDINGS, townTutorialDestination, type TownDestination } from '../../data/town';
import { IllustratedEmblem } from '../ui3d/IllustratedEmblem';
import { useTownProgress, useTownWork, type TownWorkRoute } from './townWork';
import { useScreenNow } from '../../context/ClockContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t, translateLabel, useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';
import { haptics } from '../../theme/haptics';
import { fmt, fmtTime } from '../../theme/tokens';
import { CloudConflictPanel } from '../CloudConflictPanel';
import { MarchPill } from '../army/MarchesPanel';
import { GLASS, GLASS_INK } from '../ui/glass';
import { TownFunctionBar, TownSideRail, chatRailIcon, type RailButton } from './TownRails';
import { CityBuilder } from '../city/CityBuilder';
import { CITY_GROUND } from '../../theme/skin';
import { useSkinThemeName } from '../../theme/skinTheme';
import { toNumberSafe } from '../../lib/num';

/**
 * Cash is the hero number; income and net worth sit beside it at a smaller size
 * (docs/UI_BRIEF.md rule 3). One glass strip, no inner boxes.
 */
const TownBalances = memo(function TownBalances() {
  useLanguage();
  const {width,fontScale} = useWindowDimensions();
  const compact = width < 365 || fontScale > 1.3;
  // Cash is the only live subscription. Income and net worth walk every catalog,
  // so they are read on the shared 1 s clock instead of on every store write.
  const money = useGameStore(s => toNumberSafe(s.money));
  const tick = useScreenNow(1000);
  const { income, worth } = useMemo(() => {
    const st = useGameStore.getState();
    return { income: toNumberSafe(st.incomePerSecond()), worth: toNumberSafe(st.netWorth()) };
  }, [tick]);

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

function TownWorkTimer({ finishAt }: { finishAt: number }) {
  const now = useScreenNow();
  return <T3D localize size={11} stroke={0} color="#F9E5B1" style={s.workTimer}>{fmtTime(finishAt - now)}</T3D>;
}

export const TownHub = memo(function TownHub({
  onOpen,
  onInventory,
  onDaily,
  onWork,
  header,
  onWorld,
  onChat,
  onRewards,
  onEvents,
  onInbox,
  inbox = 0,
  onOpenHQ,
  onMarket,
}: {
  /** Opens a landmark's screen (Business, Port, Factory, Underworld, Markets). */
  onOpen: (destination: TownDestination) => void;
  onInventory?: () => void;
  onDaily?: () => void;
  onWork?: (route: TownWorkRoute) => void;
  header?: React.ReactNode;
  onWorld?: () => void;
  onChat?: () => void;
  onRewards?: () => void;
  onEvents?: () => void;
  onInbox?: () => void;
  inbox?: number;
  onOpenHQ?: () => void;
  onMarket?: () => void;
}) {
  const language = useLanguage(), focused = useIsFocused();
  const themeName = useSkinThemeName();
  const insets = useSafeAreaInsets();
  const guideRef = useRef<View>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [hudHeight, setHudHeight] = useState(112), [dockHeight, setDockHeight] = useState(122);
  const guide = townTutorialDestination(useGameStore(state => state.tutorialStep));
  const daily = useGameStore(state => state.dailyChallenges);
  const completed = useGameStore(state => state.completedChallengeIds);
  const hasEvent = useGameStore(state => !!state.activeCeoEvent);
  // Never suggest an area the Empire HQ has not opened yet (boolean selectors only).
  const legalOpen = useGameStore(state => isFeatureUnlocked(state.hqLevel, 'legal', state.hqLegacyAccess));
  const { hasProperty, finishAt, workLabel, needsRepair, fuelEmpty, workId, repairId } = useTownWork();
  const progress = useTownProgress();
  const nextTask = daily?.find(task => !completed?.includes(task.id));
  const cityEmpty = useGameStore(state => Object.keys(state.cityPlots ?? {}).length === 0 && !(state.cityBuilds ?? []).some(b => b.kind === 'place'));
  const [buildRequest, setBuildRequest] = useState(0);
  const compact = viewport.height > 0 && viewport.height < 600;

  // 'City' = an action on this map itself (open the Build menu), not another screen.
  let action: { destination: TownDestination | 'City'; title: string; detail?: string; route?: TownWorkRoute } | undefined;
  if (guide && guide.destination !== 'Empire') action = { destination: guide.destination, title: guide.label };
  else if (onWork && !guide && legalOpen && (progress.legalDebt || progress.hasCase)) {
    action = { destination: 'Legal', title: progress.legalDebt ? 'Pay judgment debt' : 'Respond to your inquiry',
      detail: progress.legalDebt ? 'Review the balance and choose a payment.' : 'Review your deadline and response options.',
      route: { kind: 'tab', tab: 'Legal', focus: 'casework' } };
  } else if (!guide && fuelEmpty) {
    action = { destination: 'Transport', title: 'Refuel your fleet', detail: 'Restore income from your vehicles.' };
  } else if (!guide && hasProperty && cityEmpty && !workLabel && !needsRepair) {
    action = { destination: 'City', title: 'Place your first building', detail: 'Tap an empty plot around your HQ.' };
  } else if (workLabel || needsRepair || !hasProperty || guide) {
    const propertyId = workId ?? repairId ?? (!hasProperty ? 'apartment' : undefined);
    action = { destination: 'Empire', title: workLabel ?? (needsRepair ? 'Needs refurbishment' : 'Build your first apartment'),
      detail: workLabel ? undefined : needsRepair ? 'Restore the income lost to wear.' : 'Rent starts when construction finishes.',
      route: !guide && propertyId && onWork ? { kind: 'property', id: propertyId } : undefined };
  }
  // Goals belong to the Boss's Order (pinned in the header) and the Quests tab.
  // This card carries only what is urgent or already in progress, then the
  // daily challenge, so the screen never shows two different "next steps".
  const destination = action?.destination;
  const actionTitle = action?.title ?? nextTask?.description ?? nextTask?.title ?? (daily?.length ? 'Completed' : 'Daily challenges');
  const actionLabel = action?.detail ?? (destination ? TOWN_BUILDINGS.find(building => building.destination === destination)?.label : 'Daily challenges');
  useRegisterCoachmark(focused ? guide?.coachmark : null, guideRef);

  const open = useCallback((id: TownDestination) => { haptics.tap(); onOpen(id); }, [onOpen]);
  const measure = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    const width = Math.round(layout.width), height = Math.round(layout.height);
    setViewport(previous => previous.width === width && previous.height === height ? previous : { width, height });
  }, []);
  const sideRail: RailButton[] = [
    ...(onWorld ? [{ key: 'world', label: 'World', emblem: 'map' as const, onPress: onWorld, testID: 'town-world-map' }] : []),
    ...(onChat ? [{ key: 'chat', label: 'Chat', icon: chatRailIcon, onPress: onChat, testID: 'town-chat' }] : []),
  ];
  const functionBar: RailButton[] = [
    ...(onInventory ? [{ key: 'items', label: 'Items', emblem: 'chest' as const, onPress: onInventory, testID: 'town-inventory' }] : []),
    ...(onRewards ? [{ key: 'rewards', label: 'Rewards', emblem: 'coins' as const, onPress: onRewards, testID: 'town-rewards' }] : []),
    ...(onEvents ? [{ key: 'events', label: 'Events', emblem: 'star' as const, badge: hasEvent ? 1 : undefined, onPress: onEvents, testID: 'town-events' }] : []),
    ...(onInbox ? [{ key: 'mail', label: 'Mail', emblem: 'mail' as const, badge: inbox || undefined, onPress: onInbox, testID: 'town-inbox' }] : []),
  ];

  return <View {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.root, { backgroundColor: CITY_GROUND[themeName === 'dark' ? 'dark' : 'light'].grassBottom }])} testID="town-hub">
    <View {...directionProps('ltr', s.stage)} onLayout={measure} testID="town-scene">
      <CityBuilder width={viewport.width} height={viewport.height} topInset={hudHeight} bottomInset={dockHeight}
        onOpenHQ={() => onOpenHQ?.()} onWorld={() => onWorld?.()} onMarket={() => onMarket ? onMarket() : open('Markets')}
        onLandmark={open} buildRequest={buildRequest} />
    </View>

    <View pointerEvents="box-none" onLayout={event => setHudHeight(Math.ceil(event.nativeEvent.layout.height))} style={s.topOverlay}>
      <LinearGradient pointerEvents="none" style={s.topShade}
        colors={['#4B624E','rgba(63,88,67,.66)','rgba(57,77,56,0)']} locations={[0,.43,1]} />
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
        {(destination || onDaily) && <Pressable ref={guideRef} accessibilityRole="button"
          accessibilityLabel={translateLabel(actionTitle)} accessibilityHint={actionLabel ? t(actionLabel) : undefined}
          testID="town-next-action" onPress={() => destination === 'City' ? setBuildRequest(n => n + 1) : action?.route && onWork ? onWork(action.route) : destination ? open(destination) : onDaily?.()}
          style={({ pressed }) => [GLASS, s.task, compact && s.taskCompact, pressed && s.pressed]}>
          <View style={s.taskIcon}>
            {destination === 'City' ? <Icon3D name="hammer" material="gold" size={20} flat /> : destination === 'Empire' ? <Building2 size={19} color="#F4D08E"/> : destination === 'Transport' ? <Fuel size={18} color="#F4D08E"/>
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
