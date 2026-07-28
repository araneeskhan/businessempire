import React, { useMemo } from 'react';
import { Dimensions, StyleSheet, View } from 'react-native';

const { width: W, height: H } = Dimensions.get('window');

// Static nebula blobs only — zero animations, zero overhead
const NEBULAS = [
  { left: W * 0.80 - 60, top: H * 0.05 - 60, size: 120, color: 'rgba(168,85,247,0.04)' },
  { left: W * 0.10 - 50, top: H * 0.45 - 50, size: 100, color: 'rgba(45,212,191,0.03)' },
  { left: W * 0.85 - 55, top: H * 0.75 - 55, size: 110, color: 'rgba(250,204,21,0.03)' },
];

export function ParticleBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {NEBULAS.map((n, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: n.left, top: n.top,
            width: n.size, height: n.size,
            borderRadius: n.size / 2,
            backgroundColor: n.color,
          }}
        />
      ))}
    </View>
  );
}
