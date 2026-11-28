/**
 * The single choke point for HQ-gated TABS.
 *
 * The tab bar already refuses taps on a locked tab, but tabs are also reached
 * programmatically — town buildings, notification rows, Boss's-Order buttons,
 * the Dashboard's own shortcuts. Guarding each call site would leave the next
 * new link open. Instead the gated screen itself is wrapped: whatever route a
 * player takes into Army / Crime / Legal before their HQ opens it, they land on
 * this panel, which says what opens it and sends them back to the order.
 *
 * Cheap: one boolean selector; the real screen does not mount at all while
 * locked (a 245 KB ArmyScreen costs nothing until the player can use it).
 */
import React, { useEffect, type ComponentType } from 'react';
import { StyleSheet, View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { featureUnlockLevel, hqLevelDef, isFeatureUnlocked, type HQFeature } from '../data/empireHQ';
import { Panel, Btn3D, T3D, Caption, Icon3D, Bar3D } from './ui3d';
import { t, translateLabel } from '../i18n';
import { track } from '../lib/analytics';
import { featureBucket } from '../data/telemetry';

const FEATURE_LABEL: Record<HQFeature, string> = {
  army: 'Army', crime: 'Crime', legal: 'Legal', ventures: 'Ventures', blackMarket: 'Black Market', auctions: 'Auction House',
};

export function HQLockedScreen({ feature, onBack }: { feature: HQFeature; onBack: () => void }) {
  const hqLevel = useGameStore(s => s.hqLevel);
  const needed = featureUnlockLevel(feature);
  // Funnel count: which locked screens players run into before their HQ opens them.
  useEffect(() => { track('hq_locked_view', { bucket: featureBucket(feature) }); }, [feature]);
  return <View style={s.root} testID={`hq-locked-${feature}`}>
    <Panel padding={20} radius={10}>
      <View style={s.center}>
        <Icon3D name="locked" size={40} material="slate" />
        <T3D variant="title" size={20} align="center">{t(FEATURE_LABEL[feature])}</T3D>
        <Caption size={13} align="center">{t('Opens at HQ level {{v1}} · {{v2}}', { v1: needed, v2: translateLabel(hqLevelDef(needed).title) })}</Caption>
        <Bar3D value={Math.min(1, Math.max(0, (hqLevel - 1) / Math.max(1, needed - 1)))} material="gold" height={12} style={s.bar}
          label={t('Your HQ: level {{v1}}', { v1: hqLevel })} />
        <Caption localize size={12} align="center" ink="soft">Follow your Boss's Orders to upgrade your HQ.</Caption>
        <Btn3D label="See my orders" material="teal" fullWidth onPress={onBack} />
      </View>
    </Panel>
  </View>;
}

type TabScreenProps = { navigation: { navigate: (name: string, params?: object) => void } };

/** Wraps a tab screen so it renders the locked panel until the HQ opens `feature`. */
export function withHQGate<P extends object>(feature: HQFeature, Screen: ComponentType<P>): ComponentType<P> {
  const Gated = (props: P) => {
    const open = useGameStore(st => isFeatureUnlocked(st.hqLevel, feature, st.hqLegacyAccess));
    if (open) return <Screen {...props} />;
    const nav = (props as unknown as TabScreenProps).navigation;
    return <HQLockedScreen feature={feature} onBack={() => nav?.navigate('Dashboard')} />;
  };
  Gated.displayName = `HQGate(${feature})`;
  return Gated;
}

const s = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 16 },
  center: { alignItems: 'center', gap: 12 },
  bar: { alignSelf: 'stretch' },
});
