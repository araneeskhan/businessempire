import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';

/** Decorative only: the existing 44px scene label owns taps and drag gestures. */
export function SceneEntryMarker({ color }: { color: string }) {
  return <View pointerEvents="none" accessible={false} style={[s.marker, { borderColor: color }]}>
    <ChevronRight size={13} color={color} strokeWidth={2.5} />
  </View>;
}
const s = StyleSheet.create({
  marker: { width: 22, height: 22, marginTop: 3, borderRadius: 11, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#183D32E8',
    shadowColor: '#102C22', shadowOpacity: .22, shadowRadius: 2, shadowOffset: { width: 0, height: 2 } },
});
