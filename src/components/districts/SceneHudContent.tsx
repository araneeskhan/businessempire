import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/** Limit the width of HUD controls while leaving the scene and its shade full-bleed. */
export function SceneHudContent({ children }: { children: ReactNode }) {
  return <View pointerEvents="box-none" style={s.content}>{children}</View>;
}

const s = StyleSheet.create({
  content: { width: '100%', maxWidth: 880, alignSelf: 'center', gap: 10 },
});

