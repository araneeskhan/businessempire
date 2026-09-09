import React, { createContext, useContext, useRef, useState, useCallback } from 'react';
import { Animated, StyleSheet, Text, View, Dimensions } from 'react-native';
import { colors, fontSize } from '../theme';
import { formatMoney } from '../utils/formatMoney';

interface FloatItem {
  id: number;
  amount: number;
  x: number;
  translateY: Animated.Value;
  opacity: Animated.Value;
}

interface FloatingNumbersCtx {
  addFloat: (amount: number, x?: number) => void;
}

const FloatingNumbersContext = createContext<FloatingNumbersCtx>({ addFloat: () => {} });

export function useFloatingNumbers() {
  return useContext(FloatingNumbersContext);
}

const { width } = Dimensions.get('window');

let nextId = 0;

export function FloatingNumbersProvider({ children }: { children: React.ReactNode }) {
  const [floats, setFloats] = useState<FloatItem[]>([]);
  const timeoutsRef = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const addFloat = useCallback((amount: number, x?: number) => {
    const id = nextId++;
    const translateY = new Animated.Value(0);
    const opacity = new Animated.Value(1);
    const xPos = x ?? width / 2 - 40;

    const item: FloatItem = { id, amount, x: xPos, translateY, opacity };
    setFloats(prev => [...prev, item]);

    Animated.parallel([
      Animated.timing(translateY, { toValue: -120, duration: 1400, useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(700),
        Animated.timing(opacity, { toValue: 0, duration: 700, useNativeDriver: true }),
      ]),
    ]).start();

    timeoutsRef.current[id] = setTimeout(() => {
      setFloats(prev => prev.filter(f => f.id !== id));
      delete timeoutsRef.current[id];
    }, 1500);
  }, []);

  return (
    <FloatingNumbersContext.Provider value={{ addFloat }}>
      {children}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {floats.map(f => (
          <Animated.View
            key={f.id}
            style={[
              styles.float,
              { left: f.x, transform: [{ translateY: f.translateY }], opacity: f.opacity },
            ]}
          >
            <Text style={styles.floatText}>+{formatMoney(f.amount)}</Text>
          </Animated.View>
        ))}
      </View>
    </FloatingNumbersContext.Provider>
  );
}

const styles = StyleSheet.create({
  float: {
    position: 'absolute',
    bottom: 300,
    backgroundColor: 'rgba(0,212,170,0.15)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  floatText: {
    color: colors.accent,
    fontSize: fontSize.md,
    fontWeight: '800',
  },
});
