/**
 * The ONE bottom bar: City · Business · Army · Quests · Alliance
 * (data/mainTabs.ts). Shown on every screen, including the town and the district
 * maps, so a player always knows where they are and can reach any part of the
 * game in one tap.
 *
 * Colour is the selection: idle tabs share one calm ink, the active tab sits on a
 * raised pill. A tab the HQ has not opened yet shows a lock and the HQ level it
 * needs, and explains itself on tap instead of doing nothing.
 */
import React, { memo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { ChevronRight } from 'lucide-react-native';
import { Icon3D, T3D } from '../components/ui3d';
import { useSkinTheme } from '../theme/skinTheme';
import { useGameStore } from '../store/gameStore';
import { useTabBadges, type TabBadges } from '../hooks/useTabBadges';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { townDestinationRoute, townTutorialDestination } from '../data/town';
import { requestFocus } from '../lib/navFocus';
import { t, useLanguage } from '../i18n';
import { haptics } from '../theme/haptics';
import { directionProps } from '../i18n/layoutDirection';
import { featureUnlockLevel, isFeatureUnlocked } from '../data/empireHQ';
import { showToastImperative } from '../lib/toastDispatch';
import { track } from '../lib/analytics';
import { featureBucket } from '../data/telemetry';
import { MAIN_TABS, mainTabForRoute, type MainTab } from '../data/mainTabs';
import { useAuthStore } from '../store/authStore';
import { useAllianceHelpBadge } from '../hooks/useAllianceHelpBadge';

/** Badge dots per tab: the sum of the routes that live under it. */
export function tabBadgeCount(tab: MainTab, badges: TabBadges, allianceHelp = 0): number {
  switch (tab) {
    case 'alliance': return allianceHelp;
    case 'home': return badges.Dashboard + badges.HQ + badges.Crime + badges.Legal;
    case 'business': return badges.Empire;
    case 'army': return badges.Army;
    case 'quests': return badges.Portfolio;
    default: return 0;
  }
}

export const MainTabBar = memo(function MainTabBar({ state, navigation }: BottomTabBarProps) {
  const language = useLanguage(), theme = useSkinTheme(), dark = theme.name === 'dark';
  const badges = useTabBadges();
  const signedIn = useAuthStore(s => !!s.user?.id);
  const allianceHelp = useAllianceHelpBadge(signedIn);
  const hqLevel = useGameStore(s => s.hqLevel);
  const hqLegacy = useGameStore(s => s.hqLegacyAccess);
  const step = useGameStore(s => s.tutorialStep);
  const nextRef = useRef<View>(null);
  const current = state.routes[state.index].name;
  const active = mainTabForRoute(current);
  const next = townTutorialDestination(step);
  const showNext = !!next && next.destination !== current && next.destination !== 'Overview';
  useRegisterCoachmark(showNext ? next!.coachmark : null, nextRef);

  const ink = dark ? '#B9CDBE' : '#56705F', activeInk = dark ? '#FFF3D6' : '#1E4A37';
  const go = (route: string, params?: object) => { haptics.tap(); navigation.navigate(route, params); };
  const goTutorial = () => {
    if (!next || next.destination === 'Overview') return;
    const target = townDestinationRoute(next.destination);
    requestFocus({ tab: target.tab, focus: target.focus });
    go(target.tab, target.tab === 'Empire' && target.focus ? { townEntry: target.focus } : undefined);
  };

  return <View {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.wrap, { backgroundColor: dark ? '#1B332B' : '#F6F1DE', borderTopColor: dark ? '#3E5A4B' : '#D9CFAE' }])} testID="main-tab-bar">
    {showNext && <Pressable ref={nextRef} accessibilityRole="button" accessibilityLabel={t(next!.label)} onPress={goTutorial} style={s.next}>
      <Icon3D name={next!.glyph} material="blue" size={18} flat />
      <T3D localize variant="buttonSm" size={12} stroke={0}>{next!.label}</T3D>
      <ChevronRight size={14} color={ink} style={language.rtl ? { transform: [{ rotate: '180deg' }] } : undefined} />
    </Pressable>}
    <View style={s.row} accessibilityRole="tablist">
      {MAIN_TABS.map(tab => {
        const selected = tab.id === active;
        const locked = !!tab.feature && !isFeatureUnlocked(hqLevel, tab.feature, hqLegacy);
        const badge = locked ? 0 : tabBadgeCount(tab.id, badges, allianceHelp);
        const onPress = locked && tab.feature ? () => {
          haptics.tap();
          track('hq_locked_view', { bucket: featureBucket(tab.feature!) });
          showToastImperative({ variant: 'info', title: t(tab.label), subtitle: t('Upgrade your HQ to level {{v1}} to open this', { v1: featureUnlockLevel(tab.feature!) }) });
        } : () => {
          // Tapping the tab you are on returns to its front page (the town for Home);
          // screens with a drill-down listen for this `tabPress` and close it.
          if (current === tab.route) navigation.emit({ type: 'tabPress', target: state.routes[state.index].key, canPreventDefault: true });
          go(tab.route, tab.id === 'home' ? { view: 'town' } : undefined);
        };
        return <Pressable key={tab.id} onPress={onPress} accessibilityRole="tab"
          accessibilityLabel={locked ? `${t(tab.label)}, ${t('Locked')}` : t(tab.label)}
          accessibilityState={{ selected, disabled: locked }} testID={`main-tab-${tab.id}`}
          style={({ pressed }) => [s.item, pressed && s.pressed]}>
          <View style={[s.pill, selected && { backgroundColor: dark ? '#35614E' : '#E3EBD2', borderColor: dark ? '#6E9A80' : '#B8C9A2' }]}>
            {/* A locked tab keeps its own icon and name (so "Army" still reads as Army); a small
                lock chip says which HQ level opens it. It used to replace both with a padlock and "HQ 2". */}
            <View style={locked ? s.lockedGlyph : undefined}><Icon3D name={tab.glyph} material={selected ? 'paper' : 'slate'} size={22} /></View>
            {locked && tab.feature && <View style={[s.lock, { backgroundColor: dark ? '#2B4237' : '#5E6B5B' }]} testID={`main-tab-lock-${tab.id}`}>
              <Icon3D name="locked" material="paper" size={9} flat />
              <T3D variant="caption" size={8.5} stroke={0} color="#FFFFFF" style={s.lockText}>{`HQ ${featureUnlockLevel(tab.feature)}`}</T3D>
            </View>}
            {badge > 0 && <View style={s.badge} />}
          </View>
          <T3D localize variant="caption" size={10.5} stroke={0} color={selected ? activeInk : ink} numberOfLines={1} align="center"
            style={selected ? s.labelActive : s.label}>
            {tab.label}
          </T3D>
        </Pressable>;
      })}
    </View>
  </View>;
});

const s = StyleSheet.create({
  wrap: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 4, paddingHorizontal: 6, alignItems: 'center' },
  row: { width: '100%', maxWidth: 640, flexDirection: 'row', alignItems: 'stretch' },
  item: { flex: 1, minWidth: 0, minHeight: 54, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 3 },
  pill: { width: 48, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(0,0,0,0)' },
  badge: { position: 'absolute', top: 3, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#E2603C', borderWidth: 1.5, borderColor: '#FFF' },
  label: { fontFamily: 'Nunito_700Bold' },
  labelActive: { fontFamily: 'Nunito_800ExtraBold' },
  pressed: { opacity: 0.75 },
  lockedGlyph: { opacity: 0.45 },
  lock: { position: 'absolute', top: -4, right: -2, flexDirection: 'row', alignItems: 'center', gap: 1, paddingHorizontal: 3, paddingVertical: 1, borderRadius: 6 },
  lockText: { fontFamily: 'Nunito_800ExtraBold', lineHeight: 11 },
  next: { minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10 },
});
