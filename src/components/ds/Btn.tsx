/**
 * Btn — the only button in the app.
 *
 * Variants: primary (brand gradient) | secondary (surface+border) | ghost | danger
 * Sizes:    sm | md | lg
 * Full-width via fullWidth prop.
 *
 * Usage:
 *   <Btn variant="primary" label="Buy ×1 · $934" onPress={...} />
 *   <Btn variant="danger"  label="Abandon" size="sm" onPress={...} />
 *   <Btn variant="secondary" label="Cancel" fullWidth onPress={...} />
 */
import React, { useRef } from 'react';
import {
  Pressable, Text, StyleSheet, Animated, ActivityIndicator,
  ViewStyle, TextStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import {
  brand, semantic, surface, text, type, radius, space, border,
  gradients, elevation,
} from '../../theme/tokens';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size    = 'sm' | 'md' | 'lg';

interface BtnProps {
  variant?: Variant;
  size?: Size;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  icon?: React.ReactNode;
}

const SIZE_PV: Record<Size, number> = { sm: 8, md: 13, lg: 16 };
const SIZE_PH: Record<Size, number> = { sm: 12, md: 20, lg: 28 };
const SIZE_FS: Record<Size, number> = { sm: type.caption, md: type.body, lg: type.h3 };
const MIN_H:  Record<Size, number>  = { sm: 36, md: 44, lg: 52 };

export function Btn({
  variant = 'primary', size = 'md', label, onPress, disabled, loading,
  fullWidth, style, textStyle, icon,
}: BtnProps) {
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.spring(scale, { toValue: 0.96, useNativeDriver: true, speed: 50 }).start();
  };
  const handlePressOut = () => {
    Animated.spring(scale, { toValue: 1, useNativeDriver: true, speed: 50 }).start();
  };

  const isPrimary = variant === 'primary';
  const isDanger  = variant === 'danger';

  const containerStyle: ViewStyle = {
    borderRadius: radius.md,
    overflow: 'hidden',
    alignSelf: fullWidth ? 'stretch' : 'flex-start',
    minHeight: MIN_H[size],
    opacity: disabled ? 0.45 : 1,
    ...(variant === 'secondary' ? elevation.e1 : isPrimary ? elevation.e2 : {}),
  };

  const innerStyle: ViewStyle = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1] + 2,
    paddingVertical: SIZE_PV[size],
    paddingHorizontal: SIZE_PH[size],
    minHeight: MIN_H[size],
  };

  const labelStyle: TextStyle = {
    fontSize: SIZE_FS[size],
    fontWeight: type.w700,
    letterSpacing: 0.2,
  };

  const content = loading
    ? <ActivityIndicator size="small" color={isPrimary ? text.inverse : brand[300]} />
    : (
      <>
        {icon}
        <Text style={[labelStyle, { color: isPrimary || isDanger ? text.inverse : text.primary }, textStyle]}>
          {label}
        </Text>
      </>
    );

  return (
    <Animated.View style={[containerStyle, style, { transform: [{ scale }] }]}>
      <Pressable
        onPress={disabled || loading ? undefined : onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
      >
        {isPrimary ? (
          <LinearGradient
            colors={gradients.brand}
            style={innerStyle}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          >
            {content}
          </LinearGradient>
        ) : isDanger ? (
          <LinearGradient
            colors={[semantic.danger, '#C53030']}
            style={innerStyle}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          >
            {content}
          </LinearGradient>
        ) : (
          <Animated.View style={[
            innerStyle,
            variant === 'secondary' && {
              backgroundColor: surface.bg2,
              borderWidth: 1,
              borderColor: border.default,
              borderRadius: radius.md,
            },
            variant === 'ghost' && { backgroundColor: 'transparent' },
          ]}>
            {content}
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({});
