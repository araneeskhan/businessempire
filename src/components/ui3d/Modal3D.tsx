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
import { t, useLanguage } from '../../i18n';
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
  const window=useWindowDimensions(),insets=useSafeAreaInsets();
  const [footerHeight,setFooterHeight]=useState(footer?80:0),[bodyHeight,setBodyHeight]=useState(0),[headerHeight,setHeaderHeight]=useState(64);
  const bodyLimit=dialogBodyLimit(window.height,maxBodyHeight,footer?footerHeight:0,insets.top,insets.bottom,headerHeight);
  const footerLimit=Math.max(72,Math.floor((window.height-insets.top-insets.bottom-40-headerHeight-24)*.42));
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

  // A plain View ignores contentContainerStyle, so the padding has to move to
  // `style` when we're not scrolling.
  const bodyContent=<View style={[s.body,bodyStyle]} onLayout={event=>setBodyHeight(Math.round(event.nativeEvent.layout.height))}>{children}</View>;
  const body = scrollable||bodyHeight>bodyLimit ? <ScrollView style={[s.scroll,{maxHeight:bodyLimit}]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{bodyContent}</ScrollView>
    : <View style={{maxHeight:bodyLimit,flexShrink:1,overflow:'hidden'}}>{bodyContent}</View>;

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={dismissible?onClose:ignoreClose}>
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} {...directionProps(language.rtl ? 'rtl' : 'ltr', [s.root,{paddingTop:20+insets.top,paddingBottom:20+insets.bottom,paddingHorizontal:window.width<360?12:20}])}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: canvas.scrim }, scrimStyle]}>
          {canDismissBackdrop && (
            <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Close')} />
          )}
        </Animated.View>

        <Animated.View accessibilityViewIsModal onAccessibilityEscape={dismissible?onClose:undefined} style={[s.panelWrap, { maxWidth,maxHeight:window.height-insets.top-insets.bottom-40 }, panelStyle, style]} pointerEvents="box-none">
          <Panel
            tone={tone ?? theme.panel}
            title={title}
            onHeaderLayout={event=>setHeaderHeight(Math.round(event.nativeEvent.layout.height))}
            titleIcon={titleIcon ?? (title && screenEmblem(title) ? <IllustratedEmblem name={screenEmblem(title)!} size={28} /> : undefined)}
            headerTone={headerTone}
            elevation="lg"
            depth={6}
            stroke={1.5}
            ornament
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
                    size={36}
                    depth={3}
                    accessibilityLabel="Close"
                  />
                )}
              </>
            }
          >
            {body}
            {!!footer && <ScrollView testID="dialog-actions" onLayout={event=>setFooterHeight(Math.round(event.nativeEvent.layout.height))} style={{maxHeight:footerLimit,borderTopWidth:1,borderTopColor:theme.name==='light'?'#D5DECC':'#455B4D'}} contentContainerStyle={s.footer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{footer}</ScrollView>}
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
  scroll: { maxHeight: 460 },
  body: { padding: 16, gap: 12 },
  footer: { paddingHorizontal: 16, paddingBottom: 16, paddingTop: 14 },
});

export default Modal3D;
