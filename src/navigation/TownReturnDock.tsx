import React, { useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import {
  ChevronRight, House, Building2, Shield, Eye, Scale, BriefcaseBusiness, Landmark, Lock
} from 'lucide-react-native';
import { T3D, Icon3D } from '../components/ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { useGameStore } from '../store/gameStore';
import { useTabBadges, type TabBadges } from '../hooks/useTabBadges';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { townDestinationRoute, townTutorialDestination } from '../data/town';
import { requestFocus } from '../lib/navFocus';
import { t, useLanguage } from '../i18n';
import { haptics } from '../theme/haptics';
import { DISTRICT_COLORS } from '../data/townDistricts';
import type { TownDestination } from '../data/town';
import { directionProps } from '../i18n/layoutDirection';
import { featureUnlockLevel, isFeatureUnlocked, type HQFeature } from '../data/empireHQ';
import { showToastImperative } from '../lib/toastDispatch';
import { track } from '../lib/analytics';
import { featureBucket } from '../data/telemetry';

/** Shortcuts gated by the Empire HQ. The screens themselves are also wrapped by withHQGate. */
const HUB_FEATURE: Partial<Record<HubShortcut['route'], HQFeature>> = { Army: 'army', Crime: 'crime', Legal: 'legal' };

export function hasTownReturn(state: BottomTabBarProps['state']): boolean {
  const route = state.routes[state.index];
  const params = route.params as { immersiveProperties?: boolean; immersiveTransport?: boolean; immersiveIndustry?: boolean; immersiveCapital?: boolean; immersiveHub?: boolean; immersiveCity?: boolean } | undefined;
  if (['Crime', 'Army', 'Legal', 'Portfolio', 'HQ'].includes(route.name) && params?.immersiveHub) return false;
  if (route.name === 'Empire' && (params?.immersiveProperties || params?.immersiveTransport || params?.immersiveIndustry || params?.immersiveCapital || params?.immersiveCity)) return false;
  return route.name !== 'Dashboard' || (route.params as { view?: string } | undefined)?.view === 'overview';
}

interface HubShortcut {
  route: Exclude<keyof TabBadges, 'Dashboard'>;
  label: string;
  icon: typeof Building2;
}

const HUB_SHORTCUTS: readonly HubShortcut[] = [
  { route: 'Empire', label: 'Empire', icon: Building2 },
  { route: 'Army', label: 'Army', icon: Shield },
  { route: 'Crime', label: 'Crime', icon: Eye },
  { route: 'Legal', label: 'Legal', icon: Scale },
  { route: 'Portfolio', label: 'Portfolio', icon: BriefcaseBusiness },
  { route: 'HQ', label: 'HQ', icon: Landmark },
];

export function TownReturnDock({ state, navigation }: BottomTabBarProps) {
  const language = useLanguage();
  const theme = useSkinTheme();
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 520;
  const scrollShortcuts = width < 340 || fontScale > 1.2;
  const badges = useTabBadges();
  const step = useGameStore(s => s.tutorialStep);
  const hqLevel = useGameStore(s => s.hqLevel);
  const hqLegacy = useGameStore(s => s.hqLegacyAccess);
  const ref = useRef<View>(null);
  const current = state.routes[state.index].name;
  const next = townTutorialDestination(step);
  const visible = hasTownReturn(state);
  const showNext = visible && next && next.destination !== current;
  useRegisterCoachmark(showNext ? next.coachmark : null, ref);

  if (!visible) return null;
  const dark = theme.name === 'dark';
  const color = dark ? '#D3EBED' : '#345565';

  const go = (route: string, params?: object) => {
    haptics.tap();
    navigation.navigate(route, params);
  };

  const goTutorial = () => {
    if (!next || next.destination === 'Overview') return;
    const target = townDestinationRoute(next.destination);
    requestFocus({ tab: target.tab, focus: target.focus });
    go(target.tab, target.tab === 'Empire' && target.focus ? { townEntry: target.focus } : undefined);
  };

  const district = current in DISTRICT_COLORS ? current as TownDestination : 'Overview';

  const shortcuts = HUB_SHORTCUTS.map(hub => {
    const isActive = current === hub.route;
    const feature = HUB_FEATURE[hub.route];
    const locked = !!feature && !isFeatureUnlocked(hqLevel, feature, hqLegacy);
    const Icon = locked ? Lock : hub.icon;
    const badgeCount = locked ? 0 : badges[hub.route];
    const onPress = locked && feature
      ? () => {
        haptics.tap();
        track('hq_locked_view', { bucket: featureBucket(feature) });
        showToastImperative({ variant: 'info', title: t(hub.label),
          subtitle: t('Upgrade your HQ to level {{v1}} to open this', { v1: featureUnlockLevel(feature) }) });
      }
      : () => go(hub.route);

    return (
      <Pressable
        key={hub.route}
        accessibilityRole="button"
        accessibilityLabel={locked ? `${t(hub.label)}, ${t('Locked')}` : t(hub.label)}
        accessibilityState={{ selected: isActive, disabled: locked }}
        onPress={onPress}
        style={({ pressed }) => [
          s.hubButton,
          scrollShortcuts && s.scrollingItem,
          isActive && (dark ? s.hubButtonActiveDark : s.hubButtonActiveLight),
          pressed && { opacity: 0.7 },
        ]}
      >
        <View style={s.hubIconBox}>
          <Icon
            size={18}
            color={isActive ? (dark ? '#8CEBB5' : '#1D6246') : (dark ? '#ADC5B6' : '#557264')}
            strokeWidth={isActive ? 2.5 : 2}
          />
          {badgeCount > 0 && <View style={s.hubBadge} />}
        </View>
        <T3D
          localize
          variant="caption"
          size={compact ? 10 : 11}
          stroke={0}
          color={isActive ? (dark ? '#8CEBB5' : '#1D6246') : (dark ? '#ADC5B6' : '#557264')}
          numberOfLines={2}
          align="center"
        >
          {locked && feature ? `HQ ${featureUnlockLevel(feature)}` : hub.label}
        </T3D>
      </Pressable>
    );
  });

  return (
    <View
      {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.dock, { backgroundColor: DISTRICT_COLORS[district][dark ? 1 : 0] }])}
      testID="town-return-dock"
    >
      <View style={s.navigationRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Return to town')}
          onPress={() => go('Dashboard', { view: 'town' })}
          style={({ pressed }) => [
            s.home,
            compact && s.compactHome,
            {
              backgroundColor: dark ? '#244A3C' : '#F3F6E9',
              borderColor: dark ? '#68806A' : '#AEC1A4',
              opacity: pressed ? 0.78 : 1,
            },
          ]}
        >
          <View style={s.homeIcon}>
            <House size={18} color="#F8EECF" />
          </View>
          {!compact && <T3D localize variant="buttonSm" size={12} stroke={0} color={dark ? '#EBF0DB' : '#294D3E'} containerStyle={s.homeLabel} numberOfLines={2}>
            Return to town
          </T3D>}
        </Pressable>

        {scrollShortcuts ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.hubScroll}
          contentContainerStyle={s.hubStrip}>{shortcuts}</ScrollView>
          : <View style={s.hubStrip}>{shortcuts}</View>}
      </View>

      {showNext ? (
        <Pressable
          ref={ref}
          accessibilityRole="button"
          accessibilityLabel={t(next.label)}
          onPress={goTutorial}
          style={s.next}
        >
          <Icon3D name={next.glyph} material="blue" size={19} flat />
          <T3D localize variant="buttonSm" size={12} stroke={0}>{next.label}</T3D>
          <ChevronRight size={14} color={color} style={language.rtl ? { transform: [{ rotate: '180deg' }] } : undefined} />
        </Pressable>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  dock: {
    paddingHorizontal: 8, paddingVertical: 6, gap: 5, alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#7F97764D'
  },
  navigationRow: {
    width: '100%', maxWidth: 936, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6
  },
  home: {
    minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 7,
    paddingStart: 6, paddingEnd: 10, paddingVertical: 4,
    borderWidth: 1, borderBottomWidth: 3, borderRadius: 23,
    flexShrink: 0,
  },
  compactHome: { width: 46, paddingHorizontal: 0, justifyContent: 'center' },
  homeIcon: {
    width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#286553', borderWidth: 1, borderColor: '#548D71', borderBottomWidth: 3
  },
  homeLabel: { flexShrink: 1 },

  hubScroll: { flex: 1, minWidth: 0 },
  hubStrip: {
    flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', minWidth: 0,
    paddingHorizontal: 2,
  },
  hubButton: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 4, paddingHorizontal: 4,
    flex: 1, minWidth: 42, minHeight: 46, borderRadius: 10,
  },
  scrollingItem: { flex: 0, minWidth: 64, paddingHorizontal: 7 },
  hubButtonActiveDark: {
    backgroundColor: 'rgba(140, 235, 181, 0.16)', borderWidth: StyleSheet.hairlineWidth, borderColor: '#8CEBB5'
  },
  hubButtonActiveLight: {
    backgroundColor: 'rgba(29, 98, 70, 0.12)', borderWidth: StyleSheet.hairlineWidth, borderColor: '#1D6246'
  },
  hubIconBox: { position: 'relative', width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  hubBadge: {
    position: 'absolute', top: -1, right: -3, width: 6, height: 6, borderRadius: 3,
    backgroundColor: '#ED8361', borderWidth: 1, borderColor: '#FFF'
  },

  next: {
    minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, alignSelf: 'center', flexShrink: 0
  },
});
