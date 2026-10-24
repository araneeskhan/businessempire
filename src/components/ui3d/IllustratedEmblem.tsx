import React from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { emblemCell, type EmblemName } from '../../data/illustratedSkin';
import { directionProps } from '../../i18n/layoutDirection';

const atlas = require('../../../assets/town/game-emblems.webp');

/** A shared atlas keeps illustrated icon weight and padding consistent across the game. */
export const IllustratedEmblem = React.memo(function IllustratedEmblem({ name, size = 32, style }: {
  name: EmblemName; size?: number; style?: StyleProp<ViewStyle>;
}) {
  const { column, row } = emblemCell(name);
  return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
    {...directionProps('ltr', [s.clip, { width: size, height: size }, style])} testID={`emblem-${name}`}>
    <Image accessible={false} source={atlas} resizeMode="stretch" fadeDuration={0}
      style={{ position: 'absolute', width: size * 4, height: size * 4, left: -column * size, top: -row * size }} />
  </View>;
});

const s = StyleSheet.create({ clip: { overflow: 'hidden', flexShrink: 0 } });
