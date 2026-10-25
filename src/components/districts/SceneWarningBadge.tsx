import React from 'react';
import { StyleSheet, View } from 'react-native';
import { TriangleAlert } from 'lucide-react-native';
import { t, useLanguage } from '../../i18n';

/** Decorative status only: touching this badge must not block the map gesture. */
export function SceneWarningBadge({ label, testID }: { label: string; testID: string }) {
  useLanguage();
  return <View pointerEvents="none" testID={testID} accessibilityRole="image" accessibilityLabel={t(label)} style={styles.badge}>
    <TriangleAlert size={14} color="#FFE3A1" strokeWidth={2.5} />
  </View>;
}

const styles = StyleSheet.create({
  badge: { position: 'absolute', top: -22, alignSelf: 'center', width: 23, height: 23, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#6B3C18', borderWidth: 1.5, borderColor: '#F4C56A',
    shadowColor: '#142C22', shadowOpacity: .3, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
});
