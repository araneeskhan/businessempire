/**
 * Modal3D — the centred dialog.
 *
 * Scrim + a theme-aware Panel with a blue title bar and a circular close button.
 * Enters with a short scale-up and a settle, which is what makes reward and
 * "welcome back" moments feel like a payoff rather than a page load.
 */

import React, { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { GameModal as Modal } from "../GameModal";
import Animated, {
  useSharedValue, useAnimatedStyle, withSpring, withTiming, Easing,
} from 'react-native-reanimated';
import { Panel } from './Panel';
import { IconBtn3D } from './IconBtn3D';
import { press as PRESS, type Material, type MaterialName } from '../../theme/skin';
import { useSkinTheme } from '../../theme/skinTheme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { ToastPortal } from '../ui/Toast';
import { useLanguage } from '../../i18n';
import { directionProps } from '../../i18n/layoutDirection';
import { screenEmblem } from '../../data/illustratedSkin';
import { IllustratedEmblem } from './IllustratedEmblem';
import { dialogBodyLimit } from './dialogLayout';

/** Exit animation duration; the mount gate waits this out before unmounting. */
const EXIT_MS = 140;
const ignoreClose=()=>{};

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
  /** Search and filters that stay available while the dialog body scrolls. */
  headerContent?: React.ReactNode;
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
  headerContent,
  scrollable = false,
  maxWidth = 420,
  maxBodyHeight,
  children,
  style,
  bodyStyle,
}: Modal3DProps) {
  const reduced = useReducedMotion();
  const language = useLanguage();
  const theme = useSkinTheme();
  const { canvas } = theme;
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const compact = window.width < 380 || window.height < 580;
  const margin = compact ? 10 : 20;
  const availableHeight = window.height - insets.top - insets.bottom - margin * 2;
  const [footerHeight, setFooterHeight] = useState(footer ? 72 : 0);
  const [bodyHeight, setBodyHeight] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(56);
  const [headerContentHeight, setHeaderContentHeight] = useState(headerContent ? 72 : 0);
  const pinnedHeight = headerContent ? headerContentHeight : 0;
  const requestedHeight = maxBodyHeight ?? (compact ? 480 : 560);
  const bodyLimit = dialogBodyLimit(window.height, Math.max(48, requestedHeight - pinnedHeight), footer ? footerHeight : 0,
    insets.top, insets.bottom, headerHeight + pinnedHeight, margin * 2);
  const footerLimit = Math.max(56, Math.floor((availableHeight - headerHeight - 24) * 0.40));
  const divider = theme.name === 'light' ? '#D9D1B9' : '#455B4D';
  const actionSurface = theme.name === 'light' ? '#F1ECD9' : '#20382E';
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
  const canDismissBackdrop = !!onClose && (backdropDismiss ?? dismissible);

  if (!mounted) return null;

  // Keep input focus, form state and inner list positions when the content crosses the height limit.
  const body = <ScrollView testID="dialog-body" style={{ maxHeight: bodyLimit, flexShrink: 1 }}
    contentContainerStyle={[s.body, compact && s.compactBody, bodyStyle]}
    onContentSizeChange={(_, height) => setBodyHeight(Math.round(height))}
    scrollEnabled={scrollable || bodyHeight > bodyLimit}
    nestedScrollEnabled keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{children}</ScrollView>;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismissible?onClose:ignoreClose}>
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.root,{paddingTop:margin+insets.top,paddingBottom:margin+insets.bottom,paddingHorizontal:compact?10:24}])}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: canvas.scrim }, scrimStyle]}>
          {canDismissBackdrop && (
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} importantForAccessibility="no" />
          )}
        </Animated.View>

        <Animated.View accessibilityViewIsModal onAccessibilityEscape={dismissible?onClose:undefined} style={[s.panelWrap, { maxWidth,maxHeight:Math.max(0,availableHeight) }, panelStyle, style]} pointerEvents="box-none">
          <Panel
            tone={tone ?? theme.panel}
            title={title}
            onHeaderLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}
            titleIcon={titleIcon ?? (title && screenEmblem(title) ? <IllustratedEmblem name={screenEmblem(title)!} size={28} /> : undefined)}
            headerTone={headerTone}
            elevation="lg"
            depth={2}
            stroke={1}
            radius={compact ? 16 : 20}
            flush
            titleRight={
              <>
                {titleRight}
                {dismissible && onClose && (
                  <IconBtn3D
                    icon={<X size={18} color={theme.name==='light'?'#2C4336':'#E9F1E4'} />}
                    onPress={onClose}
                    material={theme.panel}
                    shape="circle"
                    size={40}
                    depth={3}
                    accessibilityLabel="Close"
                  />
                )}
              </>
            }
          >
            {!!headerContent && <ScrollView testID="dialog-header-content"
              onLayout={event => setHeaderContentHeight(Math.round(event.nativeEvent.layout.height))}
              style={{ maxHeight: Math.max(48, (availableHeight - headerHeight) * 0.28), flexShrink: 0 }}
              contentContainerStyle={[s.headerContent, compact && s.compactBody, { borderBottomColor: divider }]}
              nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
              {headerContent}
            </ScrollView>}
            {body}
            {!!footer && <ScrollView testID="dialog-actions" onLayout={event => setFooterHeight(Math.round(event.nativeEvent.layout.height))}
              style={{ maxHeight: footerLimit, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider, backgroundColor: actionSurface }}
              contentContainerStyle={[s.footer, compact && s.compactFooter]} keyboardShouldPersistTaps="handled"
              nestedScrollEnabled showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
              {footer}
            </ScrollView>}
          </Panel>
        </Animated.View>

        {/* A toast fired from inside a dialog has to appear in the DIALOG's
            native window — the root layer is in the window underneath and can
            never paint above it. See the native-window rule in ui/Toast.tsx. */}
        <ToastPortal />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  panelWrap: { width: '100%',flexShrink:1 },
  body: { padding: 16, gap: 12 },
  compactBody: { padding: 12, gap: 10 },
  headerContent:{padding:16,paddingBottom:12,gap:12,borderBottomWidth:StyleSheet.hairlineWidth},
  footer: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 10, gap: 8 },
  compactFooter: { paddingHorizontal: 12, paddingBottom: 10, paddingTop: 8 },
});

export default Modal3D;
