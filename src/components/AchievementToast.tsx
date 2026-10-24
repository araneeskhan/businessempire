/**
 * The achievement unlock toast.
 *
 * ⚠️ This was the last pre-skin card in the app — the same defect
 * `MarketEventBanner` documents. It painted a `#FFF5E4` cream rectangle with a
 * `#F59E0B` band, raw `<Text>` on hard-coded `Nunito_900Black`, a hand-rolled
 * inset/outset border on the reward chip, and hex text colours (`#1E293B`,
 * `#64748B`, `#16A34A`) — so it ignored the theme completely and slid a flat
 * card over lit panels. Every surface is a `Material` now, so the toast is lit
 * from the same key light as everything under it and flips with the theme.
 *
 * The medallion is `Icon3D`, not `EmojiIcon`. `EmojiIcon` resolves an emoji to a
 * `theme/icons` key — mostly `createImageGameIcon` bitmaps, which fit their PNG
 * at 2.4× the requested size inside an unclipped box and ignore the `color`
 * prop, so a `size={24} color="#F59E0B"` request drew a 58px picture in its own
 * palette, straddling the 48px disc that was supposed to contain it.
 *
 * Position, timing and the spring/timing animation are unchanged, and all motion
 * is still a transform (`translateY` + `scale`), never a layout property.
 */
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, Pressable } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { formatMoney } from '../utils/formatMoney';
import { Surface3D, Slot3D, Icon3D, T3D, Value, Caption, Label, glyphOn } from './ui3d';

/** The toast's identity colour. Gold is the achievements tab's own accent. */
const MATERIAL = 'gold' as const;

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

    return () => { clearTimeout(timerRef.current); translateY.stopAnimation(); opacity.stopAnimation(); scale.stopAnimation(); };
  }, [achievement, dismiss, translateY, opacity, scale]);

  if (!achievement) return null;

  return (
    <Animated.View style={[styles.container, { transform: [{ translateY }, { scale }], opacity }]}>
      <Pressable onPress={dismiss} accessibilityRole="button" accessibilityLabel="Dismiss achievement">
        <Surface3D material={MATERIAL} radius={16} depth={5} stroke={2} grow={false} contentStyle={styles.body}>
          {/* Steel, so the badge reads as an object sitting ON the gold card
              rather than dissolving into it — the same reason Toast.tsx gives
              its medallion a neutral fill. */}
          <Slot3D
            size={48}
            material="steel"
            icon={<Icon3D name={achievement.glyph} size={24} material={glyphOn('steel')} />}
          />

          <View style={styles.info}>
            <Label localize size={9}>ACHIEVEMENT UNLOCKED</Label>
            <Value localize size={16} numberOfLines={1}>{achievement.name}</Value>
            <Caption localize size={12} numberOfLines={1}>{achievement.description}</Caption>
          </View>

          {achievement.reward > 0 && (
            <View style={styles.rewardWrap}>
              <Label localize size={9}>BONUS</Label>
              {/* `money` ink, not a hard-coded green: on the light gold face
                  `T3D` resolves it to a shade that actually reads, where
                  `#16A34A` on `#F1F5F9` was tuned for a dark panel. */}
              <T3D variant="value" size={14} ink="money">+{formatMoney(achievement.reward)}</T3D>
            </View>
          )}
        </Surface3D>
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
    // A toast floats over arbitrary content, so it carries a heavier cast
    // shadow than a panel does — same reasoning as Toast.tsx's `wrap`.
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 10,
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  // `minWidth: 0` is what lets `numberOfLines` actually truncate instead of
  // pushing the reward block off the card: without it the flex child sizes to
  // its content, and "Real Estate Empire" + a $500.00K bonus overflows 360dp.
  info: { flex: 1, minWidth: 0, gap: 1 },
  rewardWrap: { alignItems: 'flex-end', flexShrink: 0 },
});
