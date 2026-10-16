/**
 * EventModal — centered modal for game events.
 *
 * This is the ONLY component for:
 *   CEO events · Power Card draws · Market event announcements
 *   Milestone celebrations · Prestige confirmation · Offline earning summary (brief)
 *
 * Anatomy:  backdrop · card · icon/illustration slot · title · description · 1–2 action buttons
 *
 * All modals share the same backdrop opacity (0.72) and animation timing.
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Pressable } from 'react-native';
import { GameModal as Modal } from "../GameModal";
import { LinearGradient } from 'expo-linear-gradient';
import {
  bg, border, text, typography, radius, space, surface, semantic,
} from '../../theme/tokens';
import { duration, spring } from '../../theme/motion';
import { ToastPortal } from './Toast';
import { haptics } from '../../theme/haptics';
import { GameButton } from './GameButton';
import type { ButtonVariant } from './Button';

const BACKDROP_OPACITY = 0.72;

export interface EventModalAction {
  label: string;
  variant?: ButtonVariant;
  accentColor?: string;
  accentGradient?: [string, string];
  onPress: () => void;
}

interface EventModalProps {
  visible: boolean;
  onClose?: () => void;
  icon?: string | React.ReactElement;
  iconBgColors?: [string, string];
  title: string;
  description: string;
  actions: EventModalAction[];
  accentColor?: string;
}

export function EventModal({
  visible, onClose, icon, iconBgColors, title, description, actions, accentColor,
}: EventModalProps) {
  const scale   = useRef(new Animated.Value(0.88)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const backdrop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      haptics.tap();
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1, useNativeDriver: true,
          damping: spring.gentle.damping, stiffness: spring.gentle.stiffness,
        }),
        Animated.timing(opacity, {
          toValue: 1, duration: duration.base, useNativeDriver: true,
        }),
        Animated.timing(backdrop, {
          toValue: BACKDROP_OPACITY, duration: duration.base, useNativeDriver: true,
        }),
      ]).start();
    } else {
      scale.setValue(0.88);
      opacity.setValue(0);
      backdrop.setValue(0);
    }
  }, [visible]);

  const defaultClose = () => onClose?.();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={defaultClose}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={defaultClose} accessibilityRole="button" accessibilityLabel="Close">
        <Animated.View style={[s.backdrop, { opacity: backdrop }]} />
      </Pressable>

      <View style={s.center} pointerEvents="box-none">
        <Animated.View style={[s.card, { transform: [{ scale }], opacity }]}>
          {/* Colored Header */}
          {!!accentColor && (
            <View style={[s.accentHeader, { backgroundColor: accentColor }]}>
              {!!title && <Text style={s.headerTitle}>{title}</Text>}
            </View>
          )}

          <View style={s.content}>
            {/* Icon */}
            {icon !== undefined && (
              <View style={s.iconArea}>
                {iconBgColors ? (
                  <LinearGradient
                    colors={iconBgColors}
                    style={s.iconGradient}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  >
                    {typeof icon === 'string'
                      ? <Text style={s.iconEmoji}>{icon}</Text>
                      : icon}
                  </LinearGradient>
                ) : (
                  <View style={s.iconPlain}>
                    {typeof icon === 'string'
                      ? <Text style={s.iconEmoji}>{icon}</Text>
                      : icon}
                  </View>
                )}
              </View>
            )}

            {/* Title (if no accent color, show here) */}
            {!accentColor && <Text style={s.title}>{title}</Text>}
            <Text style={s.description}>{description}</Text>

            {/* Actions */}
            <View style={s.actions}>
              {actions.map((a, i) => {
                let btnColor: 'blue' | 'green' | 'red' | 'gray' = 'blue';
                const c = a.accentColor || accentColor;
                if (c === '#F87171' || c === semantic.negative || c === '#FBBF24' || c === semantic.warning) btnColor = 'red';
                else if (c === '#4ADE80' || c === semantic.positive) btnColor = 'green';
                
                return (
                  <View key={i} style={{ width: '100%' }}>
                    <GameButton
                      label={a.label}
                      color={btnColor}
                      onPress={() => { a.onPress(); }}
                    />
                  </View>
                );
              })}
            </View>
          </View>
        </Animated.View>
      </View>

      {/* Toasts render in THIS native window while the dialog is up. */}
      <ToastPortal />
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#FFF5E4',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderBottomWidth: 4,
    borderBottomColor: '#1E293B',
    overflow: 'hidden',
  },
  accentHeader: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 3,
    borderBottomColor: '#1E293B',
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: 'Nunito_900Black',
    fontSize: 16,
    color: '#FFFFFF',
    textTransform: 'uppercase',
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  content: {
    padding: space.lg,
    alignItems: 'center',
  },
  iconArea: {
    marginBottom: space.base,
  },
  iconGradient: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPlain: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(0,0,0,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEmoji: {
    fontSize: 40,
  },
  title: {
    fontFamily: 'Nunito_900Black',
    fontSize: 20,
    color: '#1E293B',
    textAlign: 'center',
    marginBottom: space.xs,
  },
  description: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: space.lg,
    lineHeight: 22,
  },
  actions: {
    alignSelf: 'stretch',
    gap: space.sm,
  },
});
