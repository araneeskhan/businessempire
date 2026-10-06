/**
 * Toast — canonical notification system.
 *
 * Variants:  success | error | warning | info
 * Anatomy:   icon medallion + title + optional subtitle + optional amount
 * Behaviour: slides in from top, auto-dismisses (1.5 s default), stacks max 2,
 *            swipe right/up past threshold to dismiss early,
 *            haptic on show (success/error fire notification haptics, others light).
 *
 * Usage:
 *   Wrap root with <ToastProvider>.
 *   const { show } = useToast();
 *   show({ variant: 'success', title: 'Goal Claimed!', subtitle: '+100 XP', amount: 5000 });
 *
 * Rule: toasts are fire-and-forget feedback only.
 * Anything requiring a user decision must use EventModal / ConfirmDialog instead.
 */
import React, {
  createContext, useContext, useCallback, useRef, useState, useEffect,
} from 'react';
import {
  View, StyleSheet, PanResponder, Animated, Pressable,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icons } from '../../theme/icons';
import { space } from '../../theme/tokens';
import { duration, swipeThreshold } from '../../theme/motion';
import { haptics } from '../../theme/haptics';
import { playSfx } from '../../lib/audio';
// ⚠️ Imported from the source FILES, not the '../ui3d' barrel. Modal3D now
// imports ToastPortal from this module, so going through the barrel would close
// a require cycle (ui3d/index → Modal3D → ui/Toast → ui3d/index) and hand this
// module a half-initialised exports object.
import { Surface3D } from '../ui3d/Surface3D';
import { T3D, Value } from '../ui3d/T3D';
import { fmtDelta } from '../../theme/tokens';
import type { MaterialName } from '../../theme/skin';

// ─── types ────────────────────────────────────────────────────────────────────

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastPayload {
  variant: ToastVariant;
  title: string;
  subtitle?: string;
  amount?: number;
  /** ms before auto-dismiss; default 1500; 0 = never auto-dismiss */
  dismissAfter?: number;
}

interface ToastItem extends ToastPayload {
  id: string;
}

interface ToastContextValue {
  show: (payload: ToastPayload) => void;
  dismiss: (id: string) => void;
}

// ─── config ───────────────────────────────────────────────────────────────────

const MAX_STACK = 2;
const DEFAULT_DURATION_MS = 1500;

const VARIANT_CONFIG: Record<ToastVariant, {
  icon: React.ComponentType<{ size: number; color: string }>;
  material: MaterialName;
  haptic: () => void;
}> = {
  success: { icon: Icons.success, material: 'green', haptic: haptics.success },
  error:   { icon: Icons.error,   material: 'red',   haptic: haptics.error },
  warning: { icon: Icons.warning, material: 'gold',  haptic: haptics.warning },
  info:    { icon: Icons.info,    material: 'blue',  haptic: haptics.tap },
};

// ─── imperative escape hatch (for use outside React, e.g. async sync functions) ──

let _imperativeShow: ((payload: ToastPayload) => void) | null = null;

/** Call this from non-React code (hooks, async functions) when `useToast` is unavailable. */
export function showToastImperative(payload: ToastPayload) {
  _imperativeShow?.(payload);
}

// ─── context ──────────────────────────────────────────────────────────────────

const ToastContext = createContext<ToastContextValue>({
  show: () => {},
  dismiss: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

/**
 * ⚠️ THE NATIVE-WINDOW RULE — why a second context exists.
 *
 * `ToastProvider` sits at the app root and renders `ToastLayer` as an absolutely
 * positioned sibling of the navigator, at `zIndex: 9999`. That is enough to
 * float a toast over any SCREEN, and it is not enough to float one over a
 * MODAL: React Native's `<Modal>` is not a view in this tree, it is a separate
 * native window (a `UIWindow` on iOS, a `Dialog` on Android). `zIndex` does not
 * order across windows, so the root layer is unreachably BELOW every open
 * modal, whatever number it carries.
 *
 * The symptom was reported from the Profile sheet, which is itself a raw
 * `<Modal>`: pressing "Save to Cloud" fired a toast into the window underneath,
 * so the only way to learn whether the save reached the server was to close the
 * sheet — by which time auto-dismiss had usually eaten it. It looked like
 * "toasts only work on the Dashboard" because the Dashboard is the one surface
 * that is NOT a modal.
 *
 * ⚠️ Being a "screen" is not the exemption it looks like. `SettingsScreen` has
 * its own Save to Cloud button and is presented ONLY through the `<Modal>` at
 * DashboardScreen's `settingsOpen` branch — so it was trapped too, and
 * `LegalDocumentScreen` with it (an early-return swap inside Settings, sharing
 * the same window). The test is "is there a `<Modal>` anywhere above me", not
 * "am I called a screen". Every raw `<Modal>` in the app therefore mounts a
 * portal: Modal3D · ProfileModal · GuestUpgradeModal · RewardsModal ·
 * AppBottomSheet · EventModal · ReportModal · the Settings shell.
 *
 * The fix is to render the SAME live toast list a second time, inside whichever
 * native window is currently on top. `ToastRenderContext` publishes that list
 * plus a claim/release pair; `ToastPortal` is what a modal drops in to claim it.
 * Exactly one layer ever draws — verified in the running app: with a modal up,
 * zero toast nodes in the root tree; with none, five in the root tree and none
 * anywhere else.
 */
interface ToastRenderValue {
  toasts: ToastItem[];
  dismiss: (id: string) => void;
  claim: (id: number) => void;
  release: (id: number) => void;
  /** The most recently mounted portal, or null when the root layer should draw. */
  top: number | null;
}

const ToastRenderContext = createContext<ToastRenderValue>({
  toasts: [], dismiss: () => {}, claim: () => {}, release: () => {}, top: null,
});

let _portalSeq = 0;

/**
 * Drop this inside any React Native `<Modal>` so toasts appear in ITS window.
 *
 * Only the most recently mounted portal renders — with nested modals (a
 * `Modal3D` confirm opened from inside the Profile sheet) every portal below the
 * top one is occluded anyway, and drawing into all of them would run the
 * entrance animation several times over for one toast.
 *
 * Safe to mount unconditionally: it renders nothing unless it is the top
 * claimant AND there is something to show.
 */
import { useGameStore } from '../../store/gameStore';

export function ToastPortal() {
  const { toasts, dismiss, claim, release, top } = useContext(ToastRenderContext);
  const { show } = useContext(ToastContext);
  
  const chronicleLength = useGameStore(s => s.chronicle?.length || 0);
  const latestEvent = useGameStore(s => s.chronicle?.[0]);
  const lastLenRef = useRef(chronicleLength);

  useEffect(() => {
    if (chronicleLength > lastLenRef.current && latestEvent) {
      haptics.success();
      show({
        variant: 'info',
        title: 'Chronicle Updated',
        subtitle: latestEvent.message,
      });
    }
    lastLenRef.current = chronicleLength;
  }, [chronicleLength, latestEvent, show]);

  const idRef = useRef<number>(0);
  if (idRef.current === 0) idRef.current = ++_portalSeq;

  useEffect(() => {
    const id = idRef.current;
    claim(id);
    return () => release(id);
  }, [claim, release]);

  if (top !== idRef.current || toasts.length === 0) return null;
  return <ToastLayer toasts={toasts} onDismiss={dismiss} />;
}

// ─── single toast entry ───────────────────────────────────────────────────────

function ToastEntry({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const cfg  = VARIANT_CONFIG[item.variant];
  const Icon = cfg.icon;

  // entrance / exit animation
  const translateY = useRef(new Animated.Value(-72)).current;
  const opacity    = useRef(new Animated.Value(0)).current;
  // swipe-to-dismiss
  const translateX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    cfg.haptic();
    playSfx('notification');

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0, useNativeDriver: true,
        damping: 18, stiffness: 220,
      }),
      Animated.timing(opacity, {
        toValue: 1, duration: duration.fast, useNativeDriver: true,
      }),
    ]).start();

    const ms = item.dismissAfter ?? DEFAULT_DURATION_MS;
    if (ms > 0) {
      const timer = setTimeout(animateOut, Math.max(0, ms - duration.fast));
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function animateOut() {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -72, duration: duration.fast, useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0, duration: duration.fast, useNativeDriver: true,
      }),
    ]).start(onDismiss);
  }

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 || g.dy < -8,
      onPanResponderMove: (_, g) => {
        translateX.setValue(g.dx);
        if (g.dy < 0) translateY.setValue(g.dy * 0.4);
      },
      onPanResponderRelease: (_, g) => {
        const swipedFar = Math.abs(g.dx) > swipeThreshold || g.dy < -swipeThreshold * 0.6;
        if (swipedFar) {
          Animated.parallel([
            Animated.timing(translateX, { toValue: g.dx > 0 ? 400 : -400, duration: duration.fast, useNativeDriver: true }),
            Animated.timing(opacity,    { toValue: 0, duration: duration.fast, useNativeDriver: true }),
          ]).start(onDismiss);
        } else {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 300 }).start();
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 300 }).start();
        }
      },
    }),
  ).current;

  return (
    <Animated.View
      style={[s.wrap, { transform: [{ translateY }, { translateX }], opacity }]}
      {...panResponder.panHandlers}
    >
      <Surface3D material={cfg.material} radius={8} depth={3} stroke={1.5} grow={false} contentStyle={s.body}>
        {/* Icon medallion — neutral steel so it reads against every variant colour. */}
        <View style={s.iconWrap}>
          <Icon size={14} color="#FFFFFF" />
        </View>

        <View style={s.textBlock}>
          <Value size={12} numberOfLines={2}>{item.title}</Value>
          {/* Caption is stroke-0 by design (sub-pixel at this size, relies on
              the drop shadow instead) — but the shadow only turns on when
              strokeW > 0, so it silently got neither. On a neutral steel panel
              that's fine; here the card itself IS the bright saturated colour
              (gold/green tops especially), so a muted fill had nothing to
              read against. Give it its own thin outline instead of leaning on
              ink/shadow assumptions tuned for dark navy panels. */}
          {!!item.subtitle && (
            <T3D
              variant="caption"
              size={11}
              color="rgba(255,255,255,0.85)"
              stroke={1}
              strokeColor="rgba(0,0,0,0.45)"
              numberOfLines={1}
            >
              {item.subtitle}
            </T3D>
          )}
        </View>

        {item.amount !== undefined && (
          <T3D variant="value" size={12} ink={item.amount >= 0 ? 'money' : 'bad'} style={s.amount}>
            {fmtDelta(item.amount)}
          </T3D>
        )}

        <Pressable onPress={animateOut} hitSlop={10} style={s.closeBtn} accessibilityRole="button" accessibilityLabel="Dismiss notification">
          <Icons.close size={12} color="rgba(255,255,255,0.75)" />
        </Pressable>
      </Surface3D>
    </Animated.View>
  );
}

// ─── provider ─────────────────────────────────────────────────────────────────

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const show = useCallback((payload: ToastPayload) => {
    const id = Math.random().toString(36).slice(2);
    // keep max MAX_STACK newest
    setToasts(prev => [...prev.slice(-(MAX_STACK - 1)), { ...payload, id }]);
  }, []);

  // Wire up imperative escape hatch so async functions (e.g. useCloudSync) can show toasts.
  React.useEffect(() => {
    _imperativeShow = show;
    return () => { _imperativeShow = null; };
  }, [show]);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // A stack rather than a bare counter: modals do not always unmount in the
  // order they mounted (closing the Profile sheet while a Modal3D opened from
  // inside it is still animating out), so "the newest id still registered" is
  // the only reading of "on top" that survives that.
  const [portals, setPortals] = useState<number[]>([]);
  const claim   = useCallback((id: number) => setPortals(p => (p.includes(id) ? p : [...p, id])), []);
  const release = useCallback((id: number) => setPortals(p => p.filter(x => x !== id)), []);
  const top = portals.length ? portals[portals.length - 1] : null;

  const renderValue = React.useMemo(
    () => ({ toasts, dismiss, claim, release, top }),
    [toasts, dismiss, claim, release, top],
  );

  return (
    <ToastContext.Provider value={{ show, dismiss }}>
      <ToastRenderContext.Provider value={renderValue}>
        {children}
        {/* The root layer stands down while a modal window is on top — the
            portal up there is drawing the same list, and running both would
            play the spring twice for one toast. */}
        {top === null && <ToastLayer toasts={toasts} onDismiss={dismiss} />}
      </ToastRenderContext.Provider>
    </ToastContext.Provider>
  );
}

function ToastLayer({
  toasts, onDismiss,
}: { toasts: ToastItem[]; onDismiss: (id: string) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[s.layer, { top: insets.top + space.sm }]}
      pointerEvents="box-none"
    >
      {toasts.map(t => (
        <ToastEntry key={t.id} item={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </View>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: space.base,
    right: space.base,
    zIndex: 9999,
    gap: space.sm,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  wrap: {
    width: '94%',
    maxWidth: 340,
    // Surface3D provides its own cast shadow via the caller; toasts want a
    // slightly stronger one since they float over arbitrary content.
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  iconWrap: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    backgroundColor: 'rgba(255,255,255,0.20)',
  },
  textBlock: {
    flex: 1,
    gap: 2,
  },
  amount: {
    flexShrink: 0,
  },
  closeBtn: {
    padding: 3,
    flexShrink: 0,
  },
});
