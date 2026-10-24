import React, { useEffect } from 'react';
import { View, StyleSheet, ViewStyle, Dimensions } from 'react-native';
import Animated, {
  useSharedValue, useAnimatedStyle,
  cancelAnimation, withRepeat, withTiming, Easing,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useAnimationActivity } from '../../hooks/useAnimationActivity';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const { width } = Dimensions.get('window');

interface Props {
  style?: ViewStyle;
  children?: React.ReactNode;
  /** Shimmer highlight colour — defaults to white */
  color?: string;
  duration?: number;
}

export function Shimmer({ style, children, color = '#FFFFFF', duration = 2200 }: Props) {
  const translateX = useSharedValue(-width);
  const active = useAnimationActivity(), reduced = useReducedMotion();

  useEffect(() => {
    if (!active || reduced) { cancelAnimation(translateX); translateX.value = -width; return; }
    translateX.value = withRepeat(
      withTiming(width, { duration, easing: Easing.linear }),
      -1, false
    );
    return () => cancelAnimation(translateX);
  }, [active, reduced, duration, translateX]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      {children}
      <Animated.View style={[StyleSheet.absoluteFill, animStyle]} pointerEvents="none">
        <LinearGradient
          colors={['transparent', color, color, 'transparent']}
          locations={[0, 0.35, 0.65, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}
