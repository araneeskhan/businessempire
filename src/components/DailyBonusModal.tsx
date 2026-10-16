import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useGameStore } from '../store/gameStore';
import { Icons } from '../theme/icons';
import { getDailyReward } from '../data/goals';
import { useNow } from '../context/ClockContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useSkinTheme } from '../theme/skinTheme';
import { DAILY_COOLDOWN_MS, nextDailyStreak, rewardCountdown } from '../data/rewardTiming';
import { formatMoney } from '../utils/formatMoney';
import { haptics } from '../theme/haptics';
import { playSfx } from '../lib/audio';
import {
  Modal3D, Surface3D, Well, Btn3D, Chip3D, Icon3D, SurfaceProvider,
  T3D, Caption, Label, resolveMaterial,
  type GlyphName, type MaterialName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



interface Props {
  visible: boolean;
  onClose: () => void;
}

/** Days per streak cycle. The reward table in `getDailyReward` is this long. */
const CYCLE = 7;

/**
 * Icon per day of the cycle, matching the reward table's own escalation
 * (gift → cash → gem → trophy → crown). Indexed by cycle day, so it cannot
 * drift out of alignment with `getDailyReward`'s 7-entry table the way the
 * old per-reward emoji strings could.
 */
const DAY_GLYPH: GlyphName[] = ['gift', 'money', 'coins', 'money', 'gem', 'trophy', 'crown'];

/**
 * Accent per day of the cycle — indexed identically to `DAY_GLYPH` for the
 * same anti-drift reason.
 *
 * The calendar used to render every unclaimed day in ONE material (`dim`),
 * which did two bad things at once. It made the week read as a row of
 * identical grey boxes with nothing to look forward to — the opposite of what
 * a reward calendar is for — and `dim` is defined in `skin.ts` as
 * "locked / unaffordable", the same misuse the action-button rule documents.
 * Worse, a `dim` glyph inside a `dim` container is nearly invisible: that is
 * exactly why days 2–4 rendered as blank slabs.
 *
 * Upcoming days now escalate through real accents toward gold at day 7, so the
 * grid shows a ladder you are climbing rather than a wall of grey.
 */
const DAY_MATERIAL: MaterialName[] = ['teal', 'green', 'green', 'blue', 'purple', 'orange', 'gold'];

type DayState = 'past' | 'next' | 'future';

interface DayCardProps {
  day: number;
  glyph: GlyphName;
  cash: number;
  state: DayState;
  accent: MaterialName;
  /** Day 7 spans the full row as the cycle's grand prize. */
  wide?: boolean;
  /** Idle bob, applied to the claimable day's art only. */
  floatY?: Animated.AnimatedInterpolation<number>;
}

/**
 * One day of the calendar: an accent band naming the day over a light card
 * holding the reward art and its value.
 *
 * This replaced a 38px `Slot3D` per day. A slot is a single square with an
 * icon in it — at seven-across it left no room to print what the reward
 * actually IS, so the entire week was seven anonymous squares and the player
 * had to claim a day to discover its value. The card carries the amount, which
 * is the only thing that makes an unclaimed day worth looking at.
 *
 * Built from `Surface3D` rather than `Panel` because `Panel`'s header band has
 * a 46px minimum — over half the height of a card in a three-across grid.
 */
function DayCard({ day, glyph, cash, state, accent, wide = false, floatY }: DayCardProps) {
  // A claimed day is DONE, not disabled — it keeps a neutral band and trades
  // its art for a check, the way the reference calendar greys a collected day
  // while leaving it perfectly readable.
  const theme = useSkinTheme();
  const bandMat = resolveMaterial(state === 'past' ? 'slate' : accent);
  const artSize = wide ? 40 : 30;

  const art = state === 'past'
    ? <Icons.success size={artSize} color={resolveMaterial('green').edge} />
    : <Icon3D name={glyph} size={artSize} material={accent} />;

  return (
    <Surface3D
      material={theme.panel}
      radius={8}
      depth={3}
      stroke={state === 'next' ? 3 : 2}
      grow={false}
      style={[
        s.card,
        wide && s.cardWide,
        // The claimable day is the only white-outlined thing in the grid —
        // same "colour IS the selection" device the tab bar uses.
        state === 'next' && { borderColor: resolveMaterial(accent).edge },
      ]}
      contentStyle={s.cardFace}
    >
      <View style={[s.band, { borderBottomColor: bandMat.stroke }]}>
        <LinearGradient
          colors={bandMat.face}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={[`rgba(255,255,255,${bandMat.gloss})`, 'rgba(255,255,255,0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[StyleSheet.absoluteFill, { bottom: '45%' }]}
          pointerEvents="none"
        />
        {/* The band is its own material, so its label inks against the band
            rather than against the light card below it. */}
        <SurfaceProvider material={bandMat}>
          <T3D localize variant="label" size={9} align="center" numberOfLines={1}>
            {wide ? <GameLocalizedMessage message={"DAY {{v1}} · GRAND PRIZE"} values={{v1: (day)}} /> : <GameLocalizedMessage message={"DAY {{v1}}"} values={{v1: (day)}} />}
          </T3D>
        </SurfaceProvider>
      </View>

      <View style={[s.cardBody, wide && s.cardBodyWide]}>
        {floatY && state === 'next'
          ? <Animated.View style={{ transform: [{ translateY: floatY }] }}>{art}</Animated.View>
          : art}
        <T3D
          variant="valueSm"
          size={wide ? 17 : 12}
          ink={state === 'past' ? 'muted' : 'money'}
          align="center"
          numberOfLines={1}
        >
          {formatMoney(cash)}
        </T3D>
      </View>
    </Surface3D>
  );
}

export function DailyBonusModal({ visible, onClose }: Props) {
  const dailyStreak       = useGameStore(s => s.dailyStreak);
  const lastDailyBonus    = useGameStore(s => s.lastDailyBonus);
  const isDailyBonusReady = useGameStore(s => s.isDailyBonusReady);
  const claimDailyBonus   = useGameStore(s => s.claimDailyBonus);
  const [claimed, setClaimed]             = useState(false);
  const [claimedAmount, setClaimedAmount] = useState(0);
  const [claimedStreak, setClaimedStreak] = useState(0);
  const now = useNow(1000, visible);
  const reduced = useReducedMotion();

  // Idle motion only runs while this calendar is visible.
  const floatAnim = useRef(new Animated.Value(0)).current;

  const isReady = now - lastDailyBonus >= DAILY_COOLDOWN_MS;
  const nextStreak = nextDailyStreak(dailyStreak, lastDailyBonus, now);
  const todayReward = getDailyReward(nextStreak);
  const nextClaimMs = Math.max(0, (lastDailyBonus + DAILY_COOLDOWN_MS) - now);

  /**
   * Position in the current 7-day cycle.
   *
   * `claimedInCycle` is how many days of THIS cycle are already banked (0–6),
   * and `nextDay` is the one you'd collect next (1–7). Both the header label
   * and the day grid derive from these two numbers, so they cannot disagree.
   *
   * The previous version computed `(dailyStreak % 7) || 7`, which had two
   * bugs. The `|| 7` turned a brand-new player's 0 into 7, so someone who had
   * never claimed anything saw all seven days rendered as already collected.
   * And when the bonus was already claimed for the day it highlighted the day
   * you'd just taken rather than the next one, so the header read "Day 3"
   * while the strip lit up D2 — the two halves of the same panel describing
   * different days.
   */
  const previewStreak = claimed ? claimedStreak : nextStreak;
  const cycleBase = Math.floor((previewStreak - 1) / CYCLE) * CYCLE;
  const claimedInCycle = previewStreak - cycleBase - (claimed ? 0 : 1);
  const nextDay = ((previewStreak - 1) % CYCLE) + 1;
  /** Cycle multiplier from getDailyReward — surfaced so the ×N is explicable. */
  const cycleMult      = Math.min(5, 1 + Math.floor((nextStreak - 1) / CYCLE) * 0.5);

  const weekDays = Array.from({ length: CYCLE }, (_, i) => {
    const day = i + 1;
    const isPast = day <= claimedInCycle;
    const isNext = !claimed && day === nextDay;
    return {
      day,
      cash:   getDailyReward(cycleBase + day).cash,
      glyph:  DAY_GLYPH[i],
      accent: DAY_MATERIAL[i],
      state:  (isPast ? 'past' : isNext ? 'next' : 'future') as DayState,
    };
  });

  useEffect(() => {
    if (!visible) { setClaimed(false); return; }
    if (reduced || claimed) return;
    const bob = Animated.loop(Animated.sequence([
      Animated.timing(floatAnim, { toValue: 1, duration: 1100, useNativeDriver: true }),
      Animated.timing(floatAnim, { toValue: 0, duration: 1100, useNativeDriver: true }),
    ]));
    bob.start();
    return () => { bob.stop(); floatAnim.setValue(0); };
  }, [visible, reduced, claimed, floatAnim]);

  const handleClaim = () => {
    if (claimed || !isDailyBonusReady()) return;
    const earned = claimDailyBonus();
    if (earned > 0) {
      setClaimedAmount(earned);
      setClaimedStreak(useGameStore.getState().dailyStreak);
      setClaimed(true);
      haptics.success();
      playSfx('success');
    }
  };

  // Keep the bob inside each reward tile.
  const floatY = floatAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -4] });

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title="Daily Bonus"
      titleIcon={<Icon3D name="gift" size={20} material="gold" />}
      headerTone="gold"
      scrollable
      titleRight={
        <Chip3D
          icon={<Icons.heat size={12} color="#FFFFFF" />}
          iconTone="red"
          value={`${dailyStreak}`}
          suffix={dailyStreak === 1 ? ' day' : ' days'}
          height={26}
        />
      }
      maxWidth={400}
      footer={
        claimed ? (
          <Btn3D label="Continue" material="blue" size="md" fullWidth onPress={onClose} />
        ) : isReady ? (
          <View>
            <Btn3D
              label={`Claim ${formatMoney(todayReward.cash)}`}
              material="green"
              size="lg"
              fullWidth
              glow
              haptic="success"
              onPress={handleClaim}
            />
          </View>
        ) : (
          <Btn3D label="Close" material="slate" size="lg" fullWidth onPress={onClose} />
        )
      }
    >
      {/* Status strip — one line answering "what am I getting, and when".
          The reference calendar puts the countdown directly under its title
          for the same reason: it's the question the player opened this for. */}
      {claimed ? (
        <Well contentStyle={s.statusWell}>
          <Label localize>You Collected</Label>
          <T3D variant="hero" size={28} ink="money" numberOfLines={1} adjustsFontSizeToFit>{formatMoney(claimedAmount)}</T3D>
          <Caption localize ink="good"><GameLocalizedMessage message={"+{{v1}} XP"} values={{v1: (100 * claimedStreak)}} /></Caption>
          <Caption localize align="center"><GameLocalizedMessage2 message={"Next reward: Day {{v1}}"} values={{v1: ((claimedStreak % CYCLE) + 1)}} /></Caption>
        </Well>
      ) : (
        <Well contentStyle={s.statusRow}>
          <View style={s.statusLeft}>
            <Label localize numberOfLines={1}>{isReady ? 'Ready to collect' : 'Next reward'}</Label>
            <T3D variant="hero" size={26} ink="money" numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(todayReward.cash)}
            </T3D>
          </View>
          <View style={s.statusRight}>
            <Caption localize ink="good"><GameLocalizedMessage message={"+{{v1}} XP"} values={{v1: (100 * nextStreak)}} /></Caption>
            {cycleMult > 1 && (
              <Chip3D
                icon={<Icon3D name="sparkle" size={11} material="gold" />}
                iconTone="gold"
                value={`×${cycleMult.toFixed(1)}`}
                suffix=" cycle"
                tone="well"
                height={22}
              />
            )}
            <Caption localize size={12} align="right">
              {isReady ? <GameLocalizedMessage message={"Day {{v1}} unlocked"} values={{v1: (nextDay)}} /> : <GameLocalizedMessage message={"Opens in {{v1}}"} values={{v1: (rewardCountdown(nextClaimMs))}} />}
            </Caption>
          </View>
        </Well>
      )}

      {/* The 7-day calendar. A GRID of priced cards, not a strip of anonymous
          slots — day 7 spans the row because the cycle builds toward it. */}
      <View style={s.grid}>
        {weekDays.slice(0, CYCLE - 1).map(d => (
          <DayCard key={d.day} {...d} floatY={floatY} />
        ))}
        <DayCard {...weekDays[CYCLE - 1]} wide floatY={floatY} />
      </View>
    </Modal3D>
  );
}

const s = StyleSheet.create({
  statusWell: { alignItems: 'center', paddingVertical: 14, paddingHorizontal: 12, gap: 5 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 10,
  },
  statusLeft:  { flexShrink: 1 },
  statusRight: { alignItems: 'flex-end', flexShrink: 1, gap: 4 },


  // `flexBasis: '28%'` + `flexGrow` is what pins this to exactly three per row:
  // a fourth card at 28% cannot fit alongside three plus gaps, and grow then
  // shares the remainder evenly. Fixed pixel widths would not survive the
  // modal's `maxWidth` being reached on a narrow phone.
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { flexGrow: 1, flexBasis: '28%' },
  cardWide: { flexBasis: '100%' },

  cardFace: { overflow: 'hidden' },
  band: {
    minHeight: 19,
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderBottomWidth: 1.5,
  },
  cardBody: { alignItems: 'center', justifyContent: 'center', paddingVertical: 9, paddingHorizontal: 4, gap: 4 },
  cardBodyWide: { flexDirection: 'row', gap: 12, paddingVertical: 11 },
});
