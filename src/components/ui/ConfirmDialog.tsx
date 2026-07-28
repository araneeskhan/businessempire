/**
 * ConfirmDialog — small centered modal for destructive / irreversible actions.
 *
 * Use for: prestige reset · firing crew · taking loans · selling assets at a loss.
 * NOT for game events (use EventModal) or info display (use AppBottomSheet).
 *
 * Anatomy: title · description · [Cancel] [Confirm] buttons
 * Variant 'danger' = red confirm button.
 * Variant 'warning' = amber confirm button.
 */
import React, { useEffect, useRef } from 'react';
import {
  Modal, View, Text, StyleSheet, Animated, Pressable,
} from 'react-native';
import { Icons } from '../../theme/icons';
import {
  bg, border, text, typography, radius, space, semantic,
} from '../../theme/tokens';
import { duration, spring } from '../../theme/motion';
import { haptics } from '../../theme/haptics';
import { GameButton } from './GameButton';

const BACKDROP_OPACITY = 0.72;

interface ConfirmDialogProps {
  visible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
}

export function ConfirmDialog({
  visible, onConfirm, onCancel,
  title, description,
  confirmLabel = 'Confirm',
  cancelLabel  = 'Cancel',
  variant = 'danger',
}: ConfirmDialogProps) {
  const scale    = useRef(new Animated.Value(0.88)).current;
  const opacity  = useRef(new Animated.Value(0)).current;
  const backdrop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      haptics.warning();
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1, useNativeDriver: true,
          damping: spring.snappy.damping, stiffness: spring.snappy.stiffness,
        }),
        Animated.timing(opacity, {
          toValue: 1, duration: duration.fast, useNativeDriver: true,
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

  const accentColor = variant === 'danger' ? semantic.negative : semantic.warning;
  const IconComp = variant === 'danger' ? Icons.error : Icons.warning;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={onCancel}>
        <Animated.View style={[s.backdrop, { opacity: backdrop }]} />
      </Pressable>

      <View style={s.center} pointerEvents="box-none">
        <Animated.View style={[s.card, { transform: [{ scale }], opacity }]}>
          {/* Top accent header */}
          <View style={[s.accentHeader, { backgroundColor: accentColor }]}>
            <Text style={s.headerTitle}>{title}</Text>
          </View>

          {/* Content */}
          <View style={s.content}>
            <View style={[s.iconWrap, { backgroundColor: accentColor + '18' }]}>
              <IconComp size={32} color={accentColor} />
            </View>

            <Text style={s.description}>{description}</Text>

            {/* Buttons */}
            <View style={s.actions}>
              <View style={{ flex: 1 }}>
                <GameButton
                  label={cancelLabel}
                  color="gray"
                  onPress={onCancel}
                />
              </View>
              <View style={{ flex: 1 }}>
                <GameButton
                  label={confirmLabel}
                  color={variant === 'danger' ? 'red' : 'red'}
                  onPress={onConfirm}
                />
              </View>
            </View>
          </View>
        </Animated.View>
      </View>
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
    maxWidth: 320,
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
    padding: space.base,
    alignItems: 'center',
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  description: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: space.lg,
    lineHeight: 20,
  },
  actions: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    gap: space.sm,
  },
});
