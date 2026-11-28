import React, { useCallback, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import {Building2} from 'lucide-react-native';
import {Caption,useInk} from '../ui3d';
import { PropertyScene } from './PropertyScene';
import { useSkinTheme } from '../../theme/skinTheme';
import type { PropertyLot } from '../../data/propertyDistrict';

const ignore = () => {};
export function PropertyPreview({ lot, compact=false }: { lot: PropertyLot; compact?: boolean }) {
  const theme = useSkinTheme(), [width, setWidth] = useState(0), [failed, setFailed] = useState(false);
  const {height:windowHeight}=useWindowDimensions(),ink=useInk(),height=compact?(windowHeight<600?92:120):(windowHeight<600?118:190);
  const fail = useCallback(() => setFailed(true), []);
  if (failed) return <View style={styles.fallback}><Building2 size={28} color={ink.soft}/><Caption localize>3D view unavailable</Caption></View>;
  return <View testID="property-model-preview" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.stage,{height}]} onLayout={event => setWidth(Math.round(event.nativeEvent.layout.width))}>
    {width > 0 && <PropertyScene width={width} height={height} dark={theme.name === 'dark'} active preview locked lots={[lot]} onSelect={ignore} onMarkers={ignore} onFailure={fail} />}
  </View>;
}
const styles = StyleSheet.create({ stage: { width: '100%',borderRadius:8, overflow: 'hidden' },fallback:{padding:16,gap:8,alignItems:'center'} });
