import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Minus, Plus, Scan, SlidersHorizontal } from 'lucide-react-native';
import { IconBtn3D } from '../ui3d';

export function SceneCameraTools({ onZoom, onReset, horizontal = false, size = 36 }: {
  onZoom: (amount: number) => void; onReset: () => void; horizontal?: boolean; size?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  return <View pointerEvents="box-none" style={[s.root, horizontal && s.horizontal]} testID="scene-camera-controls">
    <IconBtn3D size={size} material="steel" shape="circle" accessibilityLabel="Reset view"
      icon={<Scan size={17} color="#FFF1D4" />} onPress={onReset} />
    <IconBtn3D size={size} material="steel" shape="circle" accessibilityLabel={expanded ? 'Hide zoom controls' : 'Show zoom controls'}
      icon={<SlidersHorizontal size={17} color="#FFF1D4" />} onPress={() => setExpanded(value => !value)} />
    {expanded && <>
      <IconBtn3D size={size} material="steel" shape="circle" accessibilityLabel="Zoom in"
        icon={<Plus size={17} color="#FFF1D4" />} onPress={() => onZoom(.25)} />
      <IconBtn3D size={size} material="steel" shape="circle" accessibilityLabel="Zoom out"
        icon={<Minus size={17} color="#FFF1D4" />} onPress={() => onZoom(-.25)} />
    </>}
  </View>;
}
const s = StyleSheet.create({ root: { gap: 6 }, horizontal: { flexDirection: 'row' } });
