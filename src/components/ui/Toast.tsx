/**
 * Toast — canonical notification system.
 *
 * Variants:  success | error | warning | info
 * Anatomy:   icon medallion + title + optional subtitle + optional amount
 * Behaviour: slides in from top, auto-dismisses (3 s default), stacks max 2,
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
import { Surface3D, T3D, Value } from '../ui3d';
import { fmtDelta } from '../../theme/tokens';
import type { MaterialName } from '../../theme/skin';

// ─── types ────────────────────────────────────────────────────────────────────

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

export interface ToastPayload {
  variant: ToastVariant;
  title: string;
  subtitle?: string;
  amount?: number;
  /** ms before auto-dismiss; default 3000; 0 = never auto-dismiss */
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
const DEFAULT_DURATION_MS = 3000;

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
      const timer = setTimeout(animateOut, ms);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function animateOut() {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -72, duration: duration.base, useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0, duration: duration.base, useNativeDriver: true,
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
      <Surface3D material={cfg.material} radius={16} depth={4} stroke={2} grow={false} contentStyle={s.body}>
        {/* Icon medallion — neutral steel so it reads against every variant colour. */}
        <View style={s.iconWrap}>
          <Icon size={17} color="#FFFFFF" />
        </View>

        <View style={s.textBlock}>
          <Value size={14} numberOfLines={2}>{item.title}</Value>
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
              size={12}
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
          <T3D variant="value" size={15} ink={item.amount >= 0 ? 'money' : 'bad'} style={s.amount}>
            {fmtDelta(item.amount)}
          </T3D>
        )}

        <Pressable onPress={animateOut} hitSlop={10} style={s.closeBtn} accessibilityRole="button" accessibilityLabel="Dismiss notification">
          <Icons.close size={14} color="rgba(255,255,255,0.75)" />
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

  return (
    <ToastContext.Provider value={{ show, dismiss }}>
      {children}
      <ToastLayer toasts={toasts} onDismiss={dismiss} />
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
    pointerEvents: 'box-none',
  },
  wrap: {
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
    gap: space.sm,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
    padding: space.xs,
    flexShrink: 0,
  },
});
