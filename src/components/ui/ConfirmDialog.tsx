/**
 * ConfirmDialog — lightweight in-tree centered dialog for destructive / irreversible actions.
 *
 * ── Why this is an in-tree overlay rather than a native <Modal> ──────────────
 * Previously wrapped in `Modal3D` (which wraps React Native's `<Modal>`).
 * On Android, React Native's `<Modal>` allocates a full OS-level `android.app.Dialog`
 * window. When called from a screen that is already inside a modal (SettingsScreen,
 * PropertyDetailModal, ProfileModal), this resulted in a native Dialog ON TOP OF a
 * native Dialog. That caused:
 *   1. Android WindowManagerService focus contention locking the UI thread for 1–2s.
 *   2. Synchronous window destruction freezing the app on dismiss.
 *
 * This implementation renders as an in-tree overlay (`StyleSheet.absoluteFillObject`
 * with `zIndex: 99999`). It renders in 0ms, dismisses in 0ms, runs buttery-smooth
 * spring animations on the UI thread, and never locks the Android window manager.
 */
import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react-native';
import { BackHandler, View, StyleSheet, Pressable,ScrollView,useWindowDimensions } from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {t,useLanguage} from '../../i18n';
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, withTiming, Easing,
} from 'react-native-reanimated';
import { Icons } from '../../theme/icons';
import { haptics } from '../../theme/haptics';
import { Panel, Slot3D, Btn3D, IconBtn3D, Body, T3D } from '../ui3d';
import { press as PRESS, type MaterialName } from '../../theme/skin';
import { useSkinTheme } from '../../theme/skinTheme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useBannerBlocker } from '../../hooks/useBannerPlacement';

export interface ConfirmDialogProps {
  visible: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning';
}

const VARIANT_MATERIAL: Record<'danger' | 'warning', MaterialName> = {
  danger: 'red',
  warning: 'orange',
};

const EXIT_MS = 140;

export function ConfirmDialog({
  visible,
  onConfirm,
  onCancel,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel  = 'Cancel',
  variant = 'danger',
}: ConfirmDialogProps) {
  const reduced = useReducedMotion();
  useLanguage();
  const window=useWindowDimensions(),insets=useSafeAreaInsets();
  const { canvas } = useSkinTheme();
  const p = useSharedValue(0);

  const [mounted, setMounted] = useState(visible);
  useBannerBlocker(visible || mounted, true);
  useEffect(() => {
    if (!visible) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { onCancel(); return true; });
    return () => listener.remove();
  }, [visible, onCancel]);

  useEffect(() => {
    if (visible) {
      haptics.warning();
      setMounted(true);
      return;
    }
    const t = setTimeout(() => setMounted(false), EXIT_MS + 20);
    return () => clearTimeout(t);
  }, [visible]);

  useEffect(() => {
    if (reduced) {
      p.value = visible ? 1 : 0;
      return;
    }
    p.value = visible
      ? withSpring(1, PRESS.up)
      : withTiming(0, { duration: EXIT_MS, easing: Easing.in(Easing.quad) });
  }, [visible, reduced, p]);

  const panelStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.6),
    transform: [
      { scale: 0.90 + p.value * 0.10 },
      { translateY: (1 - p.value) * 14 },
    ],
  }));

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.4),
  }));

  if (!mounted) return null;

  const material = VARIANT_MATERIAL[variant];
  const IconComp = variant === 'danger' ? Icons.error : Icons.warning;

  return (
    <View style={s.overlayRoot} pointerEvents={visible ? 'auto' : 'none'} accessibilityViewIsModal onAccessibilityEscape={onCancel}>
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: canvas.scrim }, scrimStyle]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={t('Cancel')}
        />
      </Animated.View>

      <Animated.View style={[s.panelWrap, {maxHeight:window.height-insets.top-insets.bottom-40},panelStyle]} pointerEvents="box-none">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:8}} showsVerticalScrollIndicator={false}>
        <Panel
          title={title}
          titleIcon={<IconComp size={18} color="#FFFFFF" />}
          headerTone={material}
          elevation="lg"
          flush
          titleRight={
            <IconBtn3D
              icon={<X size={17} color="#FFFFFF" />}
              onPress={onCancel}
              material="steel"
              size={36}
              shape="circle"
              depth={3}
              accessibilityLabel="Cancel"
            />
          }
        >
          <View style={s.body}>
            <View style={s.iconWrap}>
              <Slot3D size={56} material={material} icon={<IconComp size={26} color="#FFFFFF" />} />
            </View>
            <Body localize align="center" size={14}>{description}</Body>
          </View>
          <View style={s.footer}>
            <View style={s.actions}>
              <Btn3D label={cancelLabel} material="slate" fullWidth onPress={onCancel} style={s.flex1} />
              <Btn3D label={confirmLabel} material={material} fullWidth onPress={onConfirm} style={s.flex1} />
            </View>
          </View>
        </Panel>
        </ScrollView>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    zIndex: 99999,
    elevation: 99999,
  },
  panelWrap: {
    width: '100%',
    maxWidth: 360,
  },
  body: {
    padding: 16,
    gap: 12,
  },
  iconWrap: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  footer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  flex1: {
    flex: 1,
  },
});

export default ConfirmDialog;
