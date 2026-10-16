/**
 * Modal3D — the centred dialog.
 *
 * Scrim + a theme-aware Panel with a blue title bar and a circular close button.
 * Enters with a short scale-up and a settle, which is what makes reward and
 * "welcome back" moments feel like a payoff rather than a page load.
 */

import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { GameModal as Modal } from "../GameModal";
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, withTiming, Easing,
} from 'react-native-reanimated';
import { Panel } from './Panel';
import { IconBtn3D } from './IconBtn3D';
import { T3D } from './T3D';
import { press as PRESS, type Material, type MaterialName } from '../../theme/skin';
import { useSkinTheme } from '../../theme/skinTheme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { ToastPortal } from '../ui/Toast';
import { t, useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';

/** Exit animation duration; the mount gate waits this out before unmounting. */
const EXIT_MS = 140;

export interface Modal3DProps {
  visible: boolean;
  onClose?: () => void;
  title?: string;
  titleIcon?: React.ReactNode;
  /** Extra content in the header band, left of the ✕. */
  titleRight?: React.ReactNode;
  headerTone?: MaterialName | Material;
  tone?: MaterialName | Material;
  /** Hide the ✕. Use for modals the player must resolve with a button. */
  dismissible?: boolean;
  /** Tapping the scrim closes. Defaults to `dismissible`. */
  backdropDismiss?: boolean;
  /** Pinned to the bottom of the panel, outside the scroll area. */
  footer?: React.ReactNode;
  /** Cap the body height and scroll past it. */
  scrollable?: boolean;
  maxWidth?: number;
  maxBodyHeight?: number;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  bodyStyle?: StyleProp<ViewStyle>;
}

export function Modal3D({
  visible,
  onClose,
  title,
  titleIcon,
  titleRight,
  headerTone = 'blue',
  tone,
  dismissible = true,
  backdropDismiss,
  footer,
  scrollable = false,
  maxWidth = 420,
  maxBodyHeight = 460,
  children,
  style,
  bodyStyle,
}: Modal3DProps) {
  const reduced = useReducedMotion();
  const language = useLanguage();
  const theme = useSkinTheme();
  const { canvas } = theme;
  const p = useSharedValue(0);

  /**
   * Mount gate. A closed modal used to render its entire body — and modal
   * bodies here are big (Profile, PropertyDetail). Rendering nothing while
   * closed is the win; the delay on close is only so the exit animation can
   * finish before the tree goes away.
   */
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) { setMounted(true); return; }
    const t = setTimeout(() => setMounted(false), EXIT_MS + 60);
    return () => clearTimeout(t);
  }, [visible]);

  useEffect(() => {
    if (reduced) { p.value = visible ? 1 : 0; return; }
    p.value = visible
      ? withSpring(1, PRESS.up)
      : withTiming(0, { duration: EXIT_MS, easing: Easing.in(Easing.quad) });
  }, [visible, reduced, p]);

  const panelStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.6),
    transform: [{ scale: 0.88 + p.value * 0.12 }, { translateY: (1 - p.value) * 18 }],
  }));

  const scrimStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 1.4) }));
  const canDismissBackdrop = backdropDismiss ?? dismissible;

  if (!mounted) return null;

  // A plain View ignores contentContainerStyle, so the padding has to move to
  // `style` when we're not scrolling.
  const body = scrollable ? (
    <ScrollView style={[s.scroll, { maxHeight: maxBodyHeight }]} contentContainerStyle={[s.body, bodyStyle]} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={[s.body, bodyStyle]}>{children}</View>
  );

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View {...directionProps(language.rtl ? 'rtl' : 'ltr', s.root)}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: canvas.scrim }, scrimStyle]}>
          {canDismissBackdrop && (
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
          )}
        </Animated.View>

        <Animated.View style={[s.panelWrap, { maxWidth }, panelStyle, style]} pointerEvents="box-none">
          <Panel
            tone={tone ?? theme.panel}
            title={title}
            titleIcon={titleIcon}
            headerTone={headerTone}
            elevation="lg"
            flush
            titleRight={
              <>
                {titleRight}
                {dismissible && onClose && (
                  <IconBtn3D
                    icon={<T3D variant="button" size={16}>✕</T3D>}
                    onPress={onClose}
                    material="blue"
                    size={30}
                    depth={3}
                    accessibilityLabel="Close"
                  />
                )}
              </>
            }
          >
            {body}
            {!!footer && <View style={s.footer}>{footer}</View>}
          </Panel>
        </Animated.View>

        {/* A toast fired from inside a dialog has to appear in the DIALOG's
            native window — the root layer is in the window underneath and can
            never paint above it. See the native-window rule in ui/Toast.tsx. */}
        <ToastPortal />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  panelWrap: { width: '100%' },
  scroll: { maxHeight: 460 },
  body: { padding: 16, gap: 12 },
  footer: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 4 },
});

export default Modal3D;
