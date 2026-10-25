import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Caption } from '../ui3d';
import { SceneUtilityIcon } from './SceneUtilityIcon';
import { hubUtility, type HubPlace } from '../../data/hubNavigation';
import { t, useLanguage } from '../../i18n';

/** Screen-space controls: deliberately outside every scene/gesture layer. */
export function FixedUtilityRail({ scope, places, onOpen, top, maxHeight, prefix }: {
  scope: string; places: readonly HubPlace[]; onOpen: (id: string) => void;
  top: number; maxHeight: number; prefix: string;
}) {
  const language = useLanguage();
  const utilities = places.flatMap(place => {
    const icon = hubUtility(scope, place.id);
    return icon ? [{ place, icon }] : [];
  });
  if (!utilities.length) return null;
  return <View pointerEvents="box-none" testID={`${prefix}-utility-rail`} style={[styles.rail, { top, maxHeight: Math.max(0, maxHeight) }]}>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.items} showsVerticalScrollIndicator={false}>
      {utilities.map(({ place, icon }) => <Pressable key={place.id} testID={`${prefix}-utility-button-${place.id}`}
        accessibilityRole="button" accessibilityLabel={t(place.title)}
        accessibilityHint={place.attention ? `${t(place.description)} · ${place.attention} ${t('Needs attention')}` : t(place.description)}
        onPress={() => onOpen(place.id)} style={({ pressed }) => [styles.item, pressed && { opacity: .7 }]}>
        <SceneUtilityIcon icon={icon} attention={place.attention} testID={`${prefix}-utility-${place.id}`} />
        <Caption localize size={10} color="#FFF2D1" align="center" numberOfLines={2}
          style={[styles.label, { writingDirection: language.rtl ? 'rtl' : 'ltr' }]}>{place.title}</Caption>
      </Pressable>)}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  rail: { position: 'absolute', left: 8, width: 78 },
  scroll: { flexGrow: 0, flexShrink: 1 }, items: { gap: 4, paddingVertical: 4 },
  item: { alignItems: 'center', gap: 3, paddingVertical: 2, minHeight: 62 },
  label: { width: '100%', lineHeight: 13, fontFamily: 'Nunito_800ExtraBold',
    textShadowColor: '#102C22', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
});
