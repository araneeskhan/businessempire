/**
 * FloatingNumbersContext.tsx — Reanimated edition
 *
 * Changes vs. original:
 *  1. Uses react-native-reanimated so animations run on the UI thread and
 *     are never blocked by JS-thread work (game tick, store updates, etc.).
 *  2. Hard cap of MAX_FLOATS concurrent bubbles.  When the player farms
 *     quickly the oldest entry is evicted instead of letting the list grow
 *     without bound.
 *  3. `FloatBubble` is a dedicated memoised component so each bubble owns its
 *     own shared values — required by the Reanimated hooks model.
 *  4. Removed the setTimeout cleanup; the animation completion callback
 *     (`runOnJS(onDone)`) handles removal on the JS side.
 */
import React, { createContext, useContext, useState, useCallback } from 'react';
import { StyleSheet, View, Dimensions } from 'react-native';
import { T3D } from '../components/ui3d';
import Animated, {
  cancelAnimation,
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSequence,
  withDelay,
  runOnJS,
} from 'react-native-reanimated';
import { colors, fontSize } from '../theme';
import { formatMoney } from '../utils/formatMoney';

// ─── constants ────────────────────────────────────────────────────────────────

/** Drop the oldest bubble once we reach this many concurrent floats. */
const MAX_FLOATS = 5;
const RISE_DURATION  = 1_400; // ms the bubble travels upward
const FADE_START     =   700; // ms before fade-out begins
const FADE_DURATION  =   700; // ms fade-out lasts

// ─── types ───────────────────────────────────────────────────────────────────

interface FloatItem {
  id: number;
  amount: number;
  x: number;
}

interface FloatingNumbersCtx {
  addFloat: (amount: number, x?: number) => void;
}

// ─── context ─────────────────────────────────────────────────────────────────

const FloatingNumbersContext = createContext<FloatingNumbersCtx>({
  addFloat: () => {},
});

export function useFloatingNumbers() {
  return useContext(FloatingNumbersContext);
}

// ─── helpers ─────────────────────────────────────────────────────────────────

const { width } = Dimensions.get('window');
let nextId = 0;

// ─── individual bubble ───────────────────────────────────────────────────────

/**
 * Each FloatBubble owns its own Reanimated shared values so the hooks rules
 * are satisfied and animations run entirely on the UI thread.
 */
const FloatBubble = React.memo(function FloatBubble({
  amount,
  x,
  onDone,
}: {
  amount: number;
  x: number;
  onDone: () => void;
}) {
  const translateY = useSharedValue(0);
  const opacity    = useSharedValue(1);

  // Kick off on mount.  Effect deps are intentionally empty — the animation
  // is a one-shot triggered at creation time; the values are stable refs.
  React.useEffect(() => {
    translateY.value = withTiming(-120, { duration: RISE_DURATION });
    opacity.value = withSequence(
      withTiming(1, { duration: 100 }),
      withDelay(
        FADE_START,
        withTiming(0, { duration: FADE_DURATION }, (finished) => {
          // runOnJS bridges back to the JS thread to remove this item from state.
          if (finished) runOnJS(onDone)();
        }),
      ),
    );
    return () => { cancelAnimation(translateY); cancelAnimation(opacity); };
    // The bubble is a one-shot; its identity and completion callback are fixed at mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity:   opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={[ss.float, { left: x }, animStyle]}>
      <T3D ink="ambient" size={14} style={ss.floatText}>+{formatMoney(amount)}</T3D>
    </Animated.View>
  );
});

// ─── provider ────────────────────────────────────────────────────────────────

export function FloatingNumbersProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [floats, setFloats] = useState<FloatItem[]>([]);

  /** Called by the UI-thread animation via runOnJS when a bubble fades out. */
  const remove = useCallback((id: number) => {
    setFloats(prev => prev.filter(f => f.id !== id));
  }, []);

  const addFloat = useCallback((amount: number, x?: number) => {
    const id   = nextId++;
    const xPos = x ?? width / 2 - 40;
    setFloats(prev => [
      // Evict the oldest entry when we're at capacity.
      ...(prev.length >= MAX_FLOATS ? prev.slice(1) : prev),
      { id, amount, x: xPos },
    ]);
  }, []);

  return (
    <FloatingNumbersContext.Provider value={{ addFloat }}>
      {children}
      {/* absoluteFill overlay, non-interactive — sits above all screen content */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {floats.map(f => (
          <FloatBubble
            key={f.id}
            amount={f.amount}
            x={f.x}
            onDone={() => remove(f.id)}
          />
        ))}
      </View>
    </FloatingNumbersContext.Provider>
  );
}

// ─── styles ──────────────────────────────────────────────────────────────────

const ss = StyleSheet.create({
  float: {
    position:          'absolute',
    bottom:            300,
    backgroundColor:   'rgba(0,212,170,0.15)',
    borderRadius:      20,
    paddingHorizontal: 12,
    paddingVertical:   4,
    borderWidth:       1,
    borderColor:       colors.accent,
  },
  floatText: {
    color:      colors.accent,
    fontSize:   fontSize.md,
    fontWeight: '800',
  },
});
