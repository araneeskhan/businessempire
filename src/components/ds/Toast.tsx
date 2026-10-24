/**
 * Toast — slide-from-top notifications. Four severities.
 * Auto-dismiss: info/success = 3.5s, warning = 5s, danger = tap to dismiss.
 * Max 3 stacked. Never overlaps the header.
 *
 * Usage (via ToastProvider context):
 *   const { showToast } = useToast();
 *   showToast({ severity: 'success', title: 'Goal Claimed!', body: '+$5,000 · +100 XP' });
 *
 * Render <ToastContainer /> once inside the root layout.
 */
import React, { createContext, useContext, useCallback, useRef, useState } from 'react';
import {
  View, Text, Animated, StyleSheet, Pressable, ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { semantic, text, type, radius, space, border, surface } from '../../theme/tokens';
import { playSfx } from '../../lib/audio';

type Severity = 'info' | 'success' | 'warning' | 'danger';

interface ToastItem {
  id: string;
  severity: Severity;
  title: string;
  body?: string;
}

interface ToastContextValue {
  showToast: (t: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });
export const useToast = () => useContext(ToastContext);

const SEVERITY_COLORS: Record<Severity, { bg: string; border: string; accent: string; icon: string }> = {
  info:    { bg: surface.bg2, border: semantic.info    + '80', accent: semantic.info,    icon: 'ℹ️'  },
  success: { bg: surface.bg2, border: semantic.success + '80', accent: semantic.success, icon: '✅'  },
  warning: { bg: surface.bg2, border: semantic.warning + '80', accent: semantic.warning, icon: '⚠️' },
  danger:  { bg: surface.bg2, border: semantic.danger  + '80', accent: semantic.danger,  icon: '🚨' },
};

const DISMISS_MS: Record<Severity, number | null> = {
  info:    3500,
  success: 3500,
  warning: 5000,
  danger:  null, // tap to dismiss
};

function ToastEntry({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const translateY = useRef(new Animated.Value(-80)).current;
  const opacity    = useRef(new Animated.Value(0)).current;
  const dismissRef = useRef(onDismiss); dismissRef.current = onDismiss;
  const { severity, title, body } = item;
  const { bg, border: bd, accent, icon } = SEVERITY_COLORS[severity];

  React.useEffect(() => {
    playSfx('notification');
    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, speed: 20 }),
      Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
    ]).start();

    const ms = DISMISS_MS[severity];
    if (ms !== null) {
      const t = setTimeout(() => dismissRef.current(), ms);
      return () => { clearTimeout(t); translateY.stopAnimation(); opacity.stopAnimation(); };
    }
  }, [severity, opacity, translateY]);

  return (
    <Animated.View style={[styles.toast, { backgroundColor: bg, borderColor: bd }, { transform: [{ translateY }], opacity }]}>
      {/* Colored left accent bar */}
      <View style={[styles.accentBar, { backgroundColor: accent }]} />
      <Pressable onPress={onDismiss} style={styles.toastInner}>
        <Text style={styles.toastIcon}>{icon}</Text>
        <View style={styles.toastText}>
          <Text style={styles.toastTitle}>{title}</Text>
          {body && <Text style={styles.toastBody}>{body}</Text>}
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Math.random().toString(36).slice(2);
    setToasts(prev => [...prev.slice(-2), { ...t, id }]); // max 3
  }, []);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastContainer({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: string) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.container, { top: insets.top + 8 }]} pointerEvents="box-none">
      {toasts.map(t => (
        <ToastEntry key={t.id} item={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </View>
  );
}

// Stub export to satisfy ds/index.ts — actual use is via ToastProvider + useToast
export const Toast = ToastProvider;

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9999,
    gap: 6,
    pointerEvents: 'box-none',
  },
  toast: {
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 12,
  },
  accentBar: {
    width: 4,
    alignSelf: 'stretch',
  },
  toastInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2] + 2,
    paddingVertical: space[3],
    paddingHorizontal: space[3],
  },
  toastIcon: { fontSize: 20 },
  toastText: { flex: 1, gap: 2 },
  toastTitle: { fontSize: type.body, fontWeight: type.w700, color: text.primary },
  toastBody:  { fontSize: type.caption, fontWeight: type.w500, color: text.secondary },
});
