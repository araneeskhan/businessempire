import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View, Pressable } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { formatMoney } from '../utils/formatMoney';
import { EmojiIcon } from './ui';

export function AchievementToast() {
  const achievement = useGameStore(s => s.pendingAchievement);
  const dismiss     = useGameStore(s => s.dismissAchievement);

  const translateY = useRef(new Animated.Value(-140)).current;
  const opacity    = useRef(new Animated.Value(0)).current;
  const scale      = useRef(new Animated.Value(0.92)).current;
  const timerRef   = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (!achievement) return;

    clearTimeout(timerRef.current);
    translateY.setValue(-140);
    opacity.setValue(0);
    scale.setValue(0.92);

    Animated.parallel([
      Animated.spring(translateY, { toValue: 0, useNativeDriver: true, tension: 80, friction: 11 }),
      Animated.timing(opacity,    { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.spring(scale,      { toValue: 1, useNativeDriver: true, tension: 120, friction: 10 }),
    ]).start();

    timerRef.current = setTimeout(() => {
      Animated.parallel([
        Animated.timing(translateY, { toValue: -140, duration: 280, useNativeDriver: true }),
        Animated.timing(opacity,    { toValue: 0,    duration: 280, useNativeDriver: true }),
      ]).start(() => dismiss());
    }, 3500);

    return () => clearTimeout(timerRef.current);
  }, [achievement?.id]);

  if (!achievement) return null;

  return (
    <Animated.View style={[styles.container, { transform: [{ translateY }, { scale }], opacity }]}>
      <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel="Dismiss achievement">
        <View style={styles.toast}>
          <View style={styles.headerBar}>
            <Text style={styles.headerTitle}>ACHIEVEMENT UNLOCKED</Text>
          </View>
          
          <View style={styles.toastBg}>
            <View style={styles.emojiWrap}>
              <EmojiIcon emoji={achievement.emoji} size={24} color="#F59E0B" fallback="trophy" />
            </View>

            <View style={styles.info}>
              <Text style={styles.name}>{achievement.name}</Text>
              <Text style={styles.desc} numberOfLines={1}>{achievement.description}</Text>
            </View>

            {achievement.reward > 0 && (
              <View style={styles.rewardWrap}>
                <Text style={styles.rewardLabel}>BONUS</Text>
                <Text style={styles.rewardAmount}>+{formatMoney(achievement.reward)}</Text>
              </View>
            )}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 54,
    left: 16,
    right: 16,
    zIndex: 9999,
  },
  toast: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderBottomWidth: 4,
    borderBottomColor: '#1E293B',
    overflow: 'hidden',
    backgroundColor: '#FFF5E4',
  },
  headerBar: {
    paddingVertical: 6,
    alignItems: 'center',
    backgroundColor: '#F59E0B',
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
  toastBg: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  emojiWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F59E0B18',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1 },
  name: {
    fontFamily: 'Nunito_900Black',
    fontSize: 16,
    color: '#1E293B',
  },
  desc: {
    fontFamily: 'Nunito_600SemiBold',
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  rewardWrap: {
    alignItems: 'flex-end',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'transparent',
    borderTopColor: '#1E293B',
    borderLeftColor: '#1E293B',
    borderBottomColor: '#FFFFFF',
    borderRightColor: '#FFFFFF',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  rewardLabel: {
    fontFamily: 'Nunito_800ExtraBold',
    fontSize: 9,
    color: '#94A3B8',
    letterSpacing: 1,
  },
  rewardAmount: {
    fontFamily: 'Nunito_900Black',
    fontSize: 13,
    color: '#16A34A',
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
});
