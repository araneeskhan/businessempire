import React from 'react';
import { View, ViewStyle, Image, ImageSourcePropType } from 'react-native';
import FontAwesome5 from '@expo/vector-icons/FontAwesome5';

export interface GameIconProps {
  size?: number;
  color?: string;
  style?: ViewStyle;
  scaleMultiplier?: number;
}

/**
 * Creates a 3D-extruded icon component using FontAwesome5 Solid.
 * It renders the icon in multiple layers to create a side-extrusion
 * and a soft drop shadow, giving a tactile game-feel to any icon.
 */
export function createGameIcon(name: string) {
  return function GameIcon({ size = 24, color = '#FFFFFF', style }: GameIconProps) {
    return (
      <View style={[{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }, style]}>
        {/* 1. Soft Drop Shadow */}
        <View style={{ position: 'absolute', top: 3 }}>
          <FontAwesome5 name={name} size={size} color="rgba(0,0,0,0.15)" solid />
        </View>
        
        {/* 2. Side Extrusion (Base color) */}
        <View style={{ position: 'absolute', top: 2 }}>
          <FontAwesome5 name={name} size={size} color={color} solid />
        </View>
        {/* 3. Side Extrusion Darkening Overlay */}
        <View style={{ position: 'absolute', top: 2 }}>
          <FontAwesome5 name={name} size={size} color="rgba(0,0,0,0.25)" solid />
        </View>

        {/* 4. Top Face (Bright) */}
        <View style={{ position: 'absolute', top: 0 }}>
          <FontAwesome5 name={name} size={size} color={color} solid />
        </View>
      </View>
    );
  };
}

/**
 * Creates an icon component that renders a local custom image asset.
 * Takes the same props as a normal GameIcon but ignores color (since 3D images have baked-in colors).
 * We slightly scale up the image size (e.g. size * 1.2) to match visually with the padded FontAwesome icons.
 */
export function createImageGameIcon(imageSource: ImageSourcePropType) {
  return function GameIcon({ size = 24, style, scaleMultiplier = 2.4 }: GameIconProps) {
    return (
      <View style={[{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }, style]}>
        <Image 
          source={imageSource} 
          style={{ width: size * scaleMultiplier, height: size * scaleMultiplier }} 
          resizeMode="contain" 
        />
      </View>
    );
  };
}
