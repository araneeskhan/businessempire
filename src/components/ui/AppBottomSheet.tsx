/**
 * AppBottomSheet — standard bottom sheet for detail views, breakdowns, settings.
 *
 * Anatomy:  drag handle · title row · ✕ button · scrollable content · optional sticky footer
 * Animation: slides up from bottom over duration.slow, backdrop fades in.
 * Dismiss:   tap backdrop | tap ✕ | swipe down past threshold.
 *
 * All modals/sheets share:
 *   backdrop: rgba(0,0,0,0.72)
 *   top radius: radius.lg (16)
 *   animation: duration.slow (400 ms)
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, Pressable, StyleSheet, Animated, ScrollView, PanResponder, ViewStyle, Dimensions } from 'react-native';
import { GameModal as Modal } from "../GameModal";
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icons } from '../../theme/icons';
import { ToastPortal } from './Toast';
import {
  bg, border, text, typography, radius, space, surface,
} from '../../theme/tokens';
import { duration, swipeThreshold, spring } from '../../theme/motion';
import { haptics } from '../../theme/haptics';

const BACKDROP_OPACITY = 0.72;
const { height: SW_HEIGHT } = Dimensions.get('window');

interface AppBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /** Rendered inside a sticky footer below the scroll area */
  footer?: React.ReactNode;
  /** Max height as fraction of screen height (0–1). Default 0.90 */
  maxHeightFraction?: number;
  contentStyle?: ViewStyle;
  backgroundColor?: string;
}

export function AppBottomSheet({
  visible, onClose, title, children, footer,
  maxHeightFraction = 0.90, contentStyle, backgroundColor = '#FFF5E4',
}: AppBottomSheetProps) {
  const insets     = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(800)).current;
  const backdrop   = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0, duration: duration.slow,
          useNativeDriver: true,
        }),
        Animated.timing(backdrop, {
          toValue: BACKDROP_OPACITY, duration: duration.base,
          useNativeDriver: true,
        }),
      ]).start();
    }
    return () => { translateY.stopAnimation(); backdrop.stopAnimation(); };
  }, [visible, translateY, backdrop]);

  function animateClose(cb: () => void) {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: 800, duration: duration.base, useNativeDriver: true,
      }),
      Animated.timing(backdrop, {
        toValue: 0, duration: duration.base, useNativeDriver: true,
      }),
    ]).start(cb);
  }

  function handleClose() {
    haptics.tap();
    animateClose(onClose);
  }

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => g.dy > 8,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) translateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > swipeThreshold || g.vy > 0.5) {
          animateClose(onClose);
        } else {
          Animated.spring(translateY, {
            toValue: 0, useNativeDriver: true,
            damping: spring.smooth.damping, stiffness: spring.smooth.stiffness,
          }).start();
        }
      },
    }),
  ).current;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      {/* Backdrop */}
      <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} accessibilityRole="button" accessibilityLabel="Close">
        <Animated.View style={[s.backdrop, { opacity: backdrop }]} />
      </Pressable>

      {/* Sheet */}
      <Animated.View
        style={[
          s.sheet,
          { backgroundColor },
          {
            paddingBottom: insets.bottom,
            maxHeight: SW_HEIGHT * maxHeightFraction,
          },
          { transform: [{ translateY }] },
        ]}
      >
        {/* Drag handle */}
        <View style={s.handleArea} {...panResponder.panHandlers}>
          <View style={s.handle} />
        </View>

        {/* Title row */}
        <View style={s.titleRow}>
          <Text style={s.title} numberOfLines={1}>{title}</Text>
          <Pressable onPress={handleClose} hitSlop={12} style={s.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
            <View style={[s.iconWell]}>
              <Icons.close size={20} color={'#475569'} />
            </View>
          </Pressable>
        </View>

        {/* Divider */}
        <View style={s.divider} />

        {/* Content */}
        <ScrollView
          contentContainerStyle={[s.content, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>

        {/* Sticky footer */}
        {!!footer && (
          <>
            <View style={s.divider} />
            <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, space.base) }]}>
              {footer}
            </View>
          </>
        )}
      </Animated.View>

      {/* Toasts render in THIS native window while the sheet is up. */}
      <ToastPortal />
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000',
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFF5E4',
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: '#1E293B',
    overflow: 'hidden',
  },
  handleArea: {
    alignItems: 'center',
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  handle: {
    width: 48,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#D4C5B0',
    borderBottomWidth: 1,
    borderBottomColor: '#BCAFA0',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.base,
    paddingVertical: space.sm,
  },
  title: {
    fontFamily: 'Nunito_900Black',
    fontSize: 20,
    color: '#1E293B',
    flex: 1,
  },
  closeBtn: {
    padding: space.xs,
  },
  iconWell: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#47556918',
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 3,
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
  content: {
    padding: space.base,
  },
  footer: {
    paddingHorizontal: space.base,
    paddingTop: space.sm,
    gap: space.sm,
  },
});
