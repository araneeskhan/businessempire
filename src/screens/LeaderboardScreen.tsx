import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, ScrollView, Animated as RNAnimated } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useGameStore } from '../store/gameStore';
import { formatMoney } from '../utils/formatMoney';
import { colors, spacing, fontSize, borderRadius, gradients } from '../theme';
import { Icons } from '../theme/icons';
import { EmojiIcon } from '../components/ui';
import { GameBackground } from '../components/ui/GameBackground';
import { GameButton } from '../components/ui/GameButton';
import { Typography } from '../theme/Typography';
import { Shadow } from 'react-native-shadow-2';

interface Rival {
  id: string; name: string; flag: string; netWorth: number; prestige: number; emoji: string;
}

const RIVALS: Rival[] = [
  { id: 'r1',  name: 'Musk Jr.',  flag: '🇺🇸', netWorth: 5_000_000_000_000, prestige: 12, emoji: '🚀' },
  { id: 'r2',  name: 'Li Wei',          flag: '🇨🇳', netWorth: 2_500_000_000_000, prestige: 10, emoji: '🐉' },
  { id: 'r3',  name: 'Sofia Ricci',     flag: '🇮🇹', netWorth: 1_200_000_000_000, prestige: 9,  emoji: '👸' },
  { id: 'r4',  name: 'Omar Al-Rashid',  flag: '🇦🇪', netWorth: 600_000_000_000,   prestige: 8,  emoji: '🛢️' },
  { id: 'r5',  name: 'Priya Sharma',    flag: '🇮🇳', netWorth: 280_000_000_000,   prestige: 7,  emoji: '💎' },
  { id: 'r6',  name: 'Jake Thornton',   flag: '🇬🇧', netWorth: 120_000_000_000,   prestige: 6,  emoji: '🏦' },
  { id: 'r7',  name: 'Yuki Tanaka',     flag: '🇯🇵', netWorth: 55_000_000_000,    prestige: 5,  emoji: '🎌' },
  { id: 'r8',  name: 'Marie Dupont',    flag: '🇫🇷', netWorth: 22_000_000_000,    prestige: 4,  emoji: '🗼' },
  { id: 'r9',  name: 'Carlos Vega',     flag: '🇲🇽', netWorth: 8_500_000_000,     prestige: 3,  emoji: '🌵' },
  { id: 'r10', name: 'Nadia Petrov',    flag: '🇷🇺', netWorth: 3_000_000_000,     prestige: 3,  emoji: '🌟' },
  { id: 'r11', name: 'Tom Bridger',     flag: '🇦🇺', netWorth: 900_000_000,       prestige: 2,  emoji: '🦘' },
  { id: 'r12', name: 'Amara Okonkwo',   flag: '🇳🇬', netWorth: 300_000_000,       prestige: 2,  emoji: '💫' },
  { id: 'r13', name: 'Lars Hansen',     flag: '🇸🇪', netWorth: 80_000_000,        prestige: 1,  emoji: '❄️' },
  { id: 'r14', name: 'Mei Chen',        flag: '🇹🇼', netWorth: 20_000_000,        prestige: 1,  emoji: '🌸' },
  { id: 'r15', name: 'Raj Patel',       flag: '🇬🇧', netWorth: 5_000_000,         prestige: 0,  emoji: '🏏' },
  { id: 'r16', name: 'Ana Souza',       flag: '🇧🇷', netWorth: 1_000_000,         prestige: 0,  emoji: '🌺' },
  { id: 'r17', name: 'Kevin Müller',    flag: '🇩🇪', netWorth: 200_000,           prestige: 0,  emoji: '🍺' },
  { id: 'r18', name: 'Lena Volkov',     flag: '🇺🇦', netWorth: 30_000,            prestige: 0,  emoji: '🌻' },
  { id: 'r19', name: 'Mo Williams',     flag: '🇺🇸', netWorth: 5_000,             prestige: 0,  emoji: '🎸' },
  { id: 'r20', name: 'Sam Park',        flag: '🇰🇷', netWorth: 500,               prestige: 0,  emoji: '🎮' },
];

function getTier(rank: number): { label: string; color: string; badge: string } {
  if (rank === 1)  return { label: 'LEGEND',   color: colors.gold,    badge: '👑' };
  if (rank <= 3)   return { label: 'ELITE',    color: '#FF6B35',      badge: '💎' };
  if (rank <= 5)   return { label: 'DIAMOND',  color: '#67E8F9',      badge: '💠' };
  if (rank <= 10)  return { label: 'PLATINUM', color: '#E2E8F0',      badge: '⚡' };
  if (rank <= 15)  return { label: 'GOLD',     color: colors.gold,    badge: '🥇' };
  if (rank <= 18)  return { label: 'SILVER',   color: '#CBD5E1',      badge: '🥈' };
  return                  { label: 'BRONZE',   color: '#B45309',      badge: '🥉' };
}

function getPlayerTitle(netWorth: number): string {
  if (netWorth >= 1_000_000_000_000) return 'Trillionaire 🚀';
  if (netWorth >= 100_000_000_000)   return 'Mega Billionaire 💎';
  if (netWorth >= 10_000_000_000)    return 'Billionaire 🏆';
  if (netWorth >= 1_000_000_000)     return 'Near Billionaire';
  if (netWorth >= 100_000_000)       return 'Millionaire Club';
  if (netWorth >= 1_000_000)         return 'Self-Made';
  if (netWorth >= 100_000)           return 'Rising Star';
  return 'Aspiring Tycoon';
}

function RankRow({ rank, name, flag, emoji, netWorth, prestige, isPlayer, delay }: {
  rank: number; name: string; flag: string; emoji: string;
  netWorth: number; prestige: number; isPlayer: boolean; delay: number;
}) {
  const tier       = getTier(rank);
  const opacity    = useRef(new RNAnimated.Value(0)).current;
  const slideX     = useRef(new RNAnimated.Value(isPlayer ? -20 : 20)).current;

  useEffect(() => {
    RNAnimated.parallel([
      RNAnimated.timing(opacity, { toValue: 1, duration: 300, delay, useNativeDriver: true }),
      RNAnimated.spring(slideX,  { toValue: 0, delay, useNativeDriver: true, bounciness: 5 }),
    ]).start();
  }, []);

  const isTop3   = rank <= 3;
  const rowColor = isPlayer ? colors.primary : isTop3 ? tier.color : colors.border;

  return (
    <RNAnimated.View style={{ opacity, transform: [{ translateX: slideX }] }}>
      <View style={[
        styles.rankRow,
        isPlayer ? { borderColor: colors.primary, borderBottomColor: colors.primary } : isTop3 ? { borderColor: tier.color, borderBottomColor: tier.color } : {}
      ]}>
        <View style={styles.rankRowGrad}>
          {/* Rank # */}
          <View style={[styles.rankNumWrap, isTop3 && { backgroundColor: tier.color + '20' }]}>
            <Text style={[styles.rankNum, { color: isTop3 ? tier.color : colors.textSecondary }]}>
              {isTop3 ? tier.badge : `#${rank}`}
            </Text>
          </View>

          {/* Avatar */}
          <View style={styles.avatarWrap}>
            {isPlayer
              ? <Icons.gamepad size={20} color={colors.primary} />
              : <EmojiIcon emoji={emoji} size={20} color={tier.color} fallback="user" />
            }
            <Text style={styles.avatarFlag}>{flag}</Text>
          </View>

          {/* Name + tier */}
          <View style={styles.nameBlock}>
            <Text style={[styles.rankName, isPlayer && { color: colors.primary }]} numberOfLines={1}>
              {isPlayer ? 'YOU' : name}
            </Text>
            <View style={styles.tierRow}>
              <View style={[styles.tierPill, { backgroundColor: tier.color + '18', borderColor: tier.color + '45' }]}>
                <Text style={[styles.tierText, { color: tier.color }]}>{tier.label}</Text>
              </View>
              {prestige > 0 && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <Icons.star size={10} color={colors.gold} />
                  <Text style={styles.prestigeStar}>{prestige}</Text>
                </View>
              )}
            </View>
          </View>

          {/* Worth */}
          <View style={styles.worthBlock}>
            <Text style={[styles.worthVal, { color: isPlayer ? colors.primary : isTop3 ? tier.color : colors.text }]}>
              {formatMoney(netWorth)}
            </Text>
            <Text style={styles.worthLabel}>net worth</Text>
          </View>
        </View>
      </View>
    </RNAnimated.View>
  );
}

export default function LeaderboardScreen() {
  const netWorth      = useGameStore(s => s.netWorth)();
  const prestige      = useGameStore(s => s.prestigeMultiplier);
  const prestigeCount = useGameStore(s => s.prestigeCount);

  const allEntries = [
    ...RIVALS.map(r => ({ ...r, isPlayer: false })),
    { id: 'player', name: 'YOU', flag: '', netWorth, prestige: prestigeCount, emoji: '⭐', isPlayer: true },
  ].sort((a, b) => b.netWorth - a.netWorth);

  const playerIndex = allEntries.findIndex(e => e.id === 'player');
  const playerRank  = playerIndex + 1;
  const playerTier  = getTier(playerRank);
  const nextEntry   = playerIndex > 0 ? allEntries[playerIndex - 1] : null;
  const gapToNext   = nextEntry ? nextEntry.netWorth - netWorth : 0;
  const title       = getPlayerTitle(netWorth);

  const startIdx = Math.max(0, playerIndex - 5);
  const endIdx   = Math.min(allEntries.length - 1, playerIndex + 5);
  const visible  = allEntries.slice(startIdx, endIdx + 1);

  return (
    <GameBackground>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.header}>
        <Text style={styles.headerTitle}>Rich List</Text>
        <Text style={styles.headerSub}>Global Net Worth Rankings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Player hero card */}
        <View style={[styles.heroCard, { borderColor: playerTier.color, borderBottomColor: playerTier.color }]}>
          <View style={styles.heroGrad}>
            <View style={[styles.heroTopStrip, { backgroundColor: playerTier.color }]} />
            <Text style={styles.heroRankLabel}>YOUR RANK</Text>
            <Text style={[styles.heroRank, { color: playerTier.color }]}>{playerTier.badge} #{playerRank}</Text>
            <View style={[styles.heroTierBadge, { backgroundColor: playerTier.color + '20', borderColor: playerTier.color + '50' }]}>
              <Text style={[styles.heroTierText, { color: playerTier.color }]}>{playerTier.label}</Text>
            </View>
            <Text style={styles.heroTitle}>{title}</Text>
            <Text style={styles.heroWorth}>{formatMoney(netWorth)}</Text>

            {nextEntry && (
              <View style={styles.nextRankWrap}>
                <View style={styles.nextRankRow}>
                  <Text style={styles.nextRankLabel}>Next: #{playerRank - 1} {nextEntry.name}</Text>
                  <Text style={[styles.nextRankGap, { color: colors.warning }]}>+{formatMoney(gapToNext)}</Text>
                </View>
                <View style={styles.nextProgressTrack}>
                  <LinearGradient
                    colors={[playerTier.color, playerTier.color + '60']}
                    style={[styles.nextProgressFill, { width: `${Math.min(99, (netWorth / nextEntry.netWorth) * 100)}%` }]}
                    start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  />
                </View>
              </View>
            )}
          </View>
        </View>

        {/* Tier legend */}
        <View style={styles.tierLegend}>
          {[
            { b: '👑', l: 'Legend',   c: colors.gold  },
            { b: '💎', l: 'Elite',    c: '#FF6B35'     },
            { b: '💠', l: 'Diamond',  c: '#67E8F9'     },
            { b: '⚡', l: 'Platinum', c: '#E2E8F0'     },
            { b: '🥇', l: 'Gold',     c: colors.gold  },
          ].map(({ b, l, c }) => (
            <View key={l} style={styles.tierLegendItem}>
              <Text style={{ fontSize: 16 }}>{b}</Text>
              <Text style={[styles.tierLegendLabel, { color: c }]}>{l}</Text>
            </View>
          ))}
        </View>

        {/* Ranking rows */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>
            {startIdx > 0 ? `SHOWING #${startIdx + 1}–#${endIdx + 1}` : `TOP #${endIdx + 1}`} OF {allEntries.length}
          </Text>
          {visible.map((entry, i) => (
            <RankRow
              key={entry.id}
              rank={startIdx + i + 1}
              name={entry.name}
              flag={entry.flag}
              emoji={entry.emoji}
              netWorth={entry.netWorth}
              prestige={entry.prestige}
              isPlayer={entry.isPlayer}
              delay={i * 40}
            />
          ))}
        </View>

        {/* Top 3 podium */}
        {playerRank > 3 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>THE ELITE TOP 3</Text>
            {allEntries.slice(0, 3).map((entry, i) => {
              const t = getTier(i + 1);
              return (
                <View key={entry.id} style={[styles.rankRow, { borderColor: t.color, borderBottomColor: t.color }]}>
                  <View style={styles.rankRowGrad}>
                    <View style={[styles.rankNumWrap, { backgroundColor: t.color + '25' }]}>
                      <Text style={[styles.rankNum, { color: t.color }]}>{t.badge}</Text>
                    </View>
                    <EmojiIcon emoji={entry.emoji} size={20} color={t.color} fallback="user" />
                    <View style={styles.nameBlock}>
                      <Text style={[styles.rankName, { color: t.color }]}>{entry.name}</Text>
                      {entry.prestige > 0 && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                        <Icons.star size={10} color={colors.gold} />
                        <Text style={styles.prestigeStar}>{entry.prestige}</Text>
                      </View>
                    )}
                    </View>
                    <View style={styles.worthBlock}>
                      <Text style={[styles.worthVal, { color: t.color }]}>{formatMoney(entry.netWorth)}</Text>
                    </View>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {prestige > 1 && (
          <View style={styles.prestigeCard}>
            <View style={styles.prestigeGrad}>
              <Icons.star size={26} color={colors.gold} />
              <View style={{ flex: 1 }}>
                <Text style={styles.prestigeTitle}>Prestige Bonus Active: {prestige}×</Text>
                <Text style={styles.prestigeSub}>Your income is boosted. Keep climbing!</Text>
              </View>
            </View>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
    </GameBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  header: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: 12, borderBottomWidth: 1.5, borderBottomColor: '#E2E8F0' },
  headerTitle: { ...Typography.gameTitle, color: '#FFFFFF' },
  headerSub: { ...Typography.cardLabel, color: '#CBD5E1', marginTop: 2 },

  content: { padding: spacing.md, gap: spacing.md },

  heroCard: { backgroundColor: '#FFF5E4', borderRadius: 16, borderWidth: 1.5, borderColor: '#1E293B', borderBottomWidth: 4, borderBottomColor: '#1E293B', overflow: 'hidden' },
  heroGrad: { alignItems: 'center', paddingBottom: spacing.lg, paddingHorizontal: spacing.lg },
  heroTopStrip: { height: 3, alignSelf: 'stretch', marginHorizontal: -spacing.lg, marginBottom: spacing.lg },
  heroRankLabel: { ...Typography.cardLabel, fontSize: 10, letterSpacing: 2 },
  heroRank: { ...Typography.gameTitle, fontSize: 52, lineHeight: 60 },
  heroTierBadge: { borderRadius: 8, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 5, marginTop: 4 },
  heroTierText: { ...Typography.cardLabel, fontSize: 11, letterSpacing: 2 },
  heroTitle: { ...Typography.cardLabel, color: '#64748B', marginTop: 6 },
  heroWorth: { ...Typography.currency, fontSize: fontSize.xl, color: '#1E293B', marginTop: 4 },
  nextRankWrap: { width: '100%', marginTop: spacing.md, gap: 6 },
  nextRankRow: { flexDirection: 'row', justifyContent: 'space-between' },
  nextRankLabel: { ...Typography.cardLabel, fontSize: fontSize.xs, color: '#64748B' },
  nextRankGap: { ...Typography.currency, fontSize: fontSize.xs },
  nextProgressTrack: { height: 6, backgroundColor: colors.surface, borderRadius: 3, overflow: 'hidden' },
  nextProgressFill: { height: 6, borderRadius: 3 },

  tierLegend: { flexDirection: 'row', justifyContent: 'space-around', backgroundColor: '#FFF5E4', borderRadius: 12, padding: spacing.sm, borderWidth: 1.5, borderColor: '#1E293B', borderBottomWidth: 4, borderBottomColor: '#1E293B' },
  tierLegendItem: { alignItems: 'center', gap: 3 },
  tierLegendLabel: { ...Typography.cardLabel, fontSize: 8, letterSpacing: 0.3 },

  section: { gap: spacing.sm },
  sectionLabel: { ...Typography.sectionHeader, fontSize: 10, color: '#FFFFFF', letterSpacing: 2 },

  rankRow: { backgroundColor: '#FFF5E4', borderRadius: 12, overflow: 'hidden', borderWidth: 1.5, borderColor: '#1E293B', borderBottomWidth: 4, borderBottomColor: '#1E293B' },
  rankRowGrad: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: spacing.sm, gap: spacing.sm },
  rankNumWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  rankNum: { ...Typography.sectionHeader, fontSize: 14 },
  avatarWrap: { alignItems: 'center', width: 36 },
  avatarEmoji: { fontSize: 22 },
  avatarFlag: { fontSize: 10, marginTop: -2 },
  nameBlock: { flex: 1, gap: 3 },
  rankName: { ...Typography.sectionHeader, fontSize: fontSize.sm, color: '#1E293B' },
  tierRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  tierPill: { borderRadius: 8, borderWidth: 1.5, paddingHorizontal: 7, paddingVertical: 2 },
  tierText: { ...Typography.cardLabel, fontSize: 8, letterSpacing: 0.5 },
  prestigeStar: { ...Typography.cardLabel, fontSize: 10, color: '#64748B' },
  worthBlock: { alignItems: 'flex-end', minWidth: 80 },
  worthVal: { ...Typography.currency, fontSize: fontSize.sm },
  worthLabel: { ...Typography.cardLabel, fontSize: 9, color: '#64748B' },

  prestigeCard: { backgroundColor: '#FFF5E4', borderRadius: 12, overflow: 'hidden', borderWidth: 1.5, borderColor: '#1E293B', borderBottomWidth: 4, borderBottomColor: '#1E293B' },
  prestigeGrad: { flexDirection: 'row', alignItems: 'center', padding: spacing.md, gap: spacing.sm },
  prestigeTitle: { ...Typography.sectionHeader, fontSize: fontSize.sm, color: colors.gold },
  prestigeSub: { ...Typography.cardLabel, fontSize: fontSize.xs, color: '#64748B', marginTop: 2 },
});
