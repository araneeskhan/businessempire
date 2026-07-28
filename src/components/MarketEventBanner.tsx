import { useEffect, useState, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { EmojiIcon } from './ui';

export function MarketEventBanner() {
  const marketEvent = useGameStore(s => s.marketEvent);
  const [timeLeft, setTimeLeft] = useState(0);
  const slideAnim = useRef(new Animated.Value(-100)).current;
  const prevEventId = useRef<string | null>(null);

  useEffect(() => {
    if (marketEvent && marketEvent.def.id !== prevEventId.current) {
      prevEventId.current = marketEvent.def.id;
      slideAnim.setValue(-100);
      Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 80, friction: 12 }).start();
    }
    if (!marketEvent && prevEventId.current) {
      prevEventId.current = null;
      Animated.timing(slideAnim, { toValue: -100, duration: 250, useNativeDriver: true }).start();
    }
  }, [marketEvent?.def.id]);

  useEffect(() => {
    if (!marketEvent) return;
    const interval = setInterval(() => {
      setTimeLeft(Math.max(0, marketEvent.expiresAt - Date.now()));
    }, 1000);
    return () => clearInterval(interval);
  }, [marketEvent]);

  if (!marketEvent) return null;

  const { def } = marketEvent;
  const isPositive = def.isPositive;
  const tint = isPositive ? '#16A34A' : '#DC2626';
  const headerColor = isPositive ? '#4ADE80' : '#F87171';
  const progress = timeLeft / def.durationMs;

  const mm = Math.floor(timeLeft / 60_000);
  const ss = Math.floor((timeLeft % 60_000) / 1000);
  const hh = Math.floor(mm / 60);
  const timeStr = hh > 0
    ? `${String(hh).padStart(2,'0')}:${String(mm % 60).padStart(2,'0')}:${String(ss).padStart(2,'0')}`
    : `${String(mm).padStart(2,'0')}:${String(ss).padStart(2,'0')}`;

  return (
    <Animated.View style={{ transform: [{ translateY: slideAnim }] }}>
      <View style={styles.card}>
        <View style={[styles.headerBar, { backgroundColor: headerColor }]}>
          <Text style={styles.headerTitle}>MARKET EVENT</Text>
        </View>
        <View style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: tint + '18' }]}>
            <EmojiIcon emoji={def.emoji} size={24} color={tint} fallback="income" />
          </View>
          <View style={styles.info}>
            <Text style={[styles.eventName, { color: tint }]}>{def.name}</Text>
            <Text style={styles.eventDesc}>{def.description}</Text>
          </View>
          <View style={styles.timerWrap}>
            <Text style={styles.timerLabel}>TIME LEFT</Text>
            <Text style={[styles.timer, { color: tint }]}>{timeStr}</Text>
          </View>
        </View>
        <View style={styles.progressBg}>
          <Animated.View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: headerColor }]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFF5E4',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderBottomWidth: 4,
    borderBottomColor: '#1E293B',
    overflow: 'hidden',
  },
  headerBar: {
    paddingVertical: 6,
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'rgba(0,0,0,0.15)',
  },
  headerTitle: {
    fontFamily: 'Nunito_900Black',
    fontSize: 10,
    color: '#FFFFFF',
    letterSpacing: 2,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    paddingBottom: 12,
    gap: 12,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1 },
  eventName: { fontFamily: 'Nunito_900Black', fontSize: 14 },
  eventDesc: { fontFamily: 'Nunito_600SemiBold', fontSize: 11, color: '#64748B', marginTop: 2 },
  timerWrap: { alignItems: 'flex-end', backgroundColor: '#FFFFFF', padding: 8, borderRadius: 8, borderWidth: 1.5, borderColor: '#E2E8F0', borderBottomWidth: 3, borderBottomColor: '#CBD5E1' },
  timerLabel: { fontFamily: 'Nunito_800ExtraBold', fontSize: 9, color: '#94A3B8', letterSpacing: 1 },
  timer: { fontFamily: 'Nunito_900Black', fontSize: 14, fontVariant: ['tabular-nums'], marginTop: 2 },
  progressBg: { 
    height: 12, 
    marginHorizontal: 16, 
    marginBottom: 16, 
    borderRadius: 6, 
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    borderTopColor: '#1E293B',
    borderLeftColor: '#1E293B',
    backgroundColor: '#F1F5F9',
  },
  progressFill: { height: '100%', borderRadius: 6 },
});
