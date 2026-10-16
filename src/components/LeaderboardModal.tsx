import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { View, StyleSheet, ScrollView, ActivityIndicator, Pressable, RefreshControl } from 'react-native';
import {
  Modal3D, Panel, Well, Btn3D, IconBtn3D, Slot3D, Icon3D, Tabs3D,
  T3D, Title, Value, ValueSm, BodyBold, Caption, Label, glyphOn,
  AvatarCircle, type Tab3DItem, type MaterialName,
} from './ui3d';
import { Icons } from '../theme/icons';
import { fmt } from '../theme/tokens';
import { useGameStore, RIVAL_CATALOG, getRivalNW } from '../store/gameStore';
import { useAuthStore } from '../store/authStore';
import { usePlayerName } from '../hooks/usePlayerProfile';
import { currentPlayerName } from '../store/playerProfileStore';
import { fetchLeaderboard, fetchMyRank, getCachedLeaderboard, type LeaderboardRow } from '../hooks/useCloudSync';
import { resolveAvatarId } from '../data/avatars';
import { haptics } from '../theme/haptics';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


type TabKey = 'net_worth' | 'total_earned' | 'prestige';

interface LeaderboardEntry {
  id: string;
  username: string;
  empireName: string;
  avatarId: string;
  net_worth: number;
  total_earned: number;
  prestige_count: number;
  isPlayer: boolean;
}

const TABS: Tab3DItem[] = [
  { key: 'net_worth', label: 'Net Worth', glyph: 'money' },
  { key: 'total_earned', label: 'Total Cash', glyph: 'coins' },
  { key: 'prestige', label: 'Prestige', glyph: 'crown' },
];

const rankMaterial = (rank: number): MaterialName =>
  rank === 1 ? 'gold' : rank === 2 ? 'slate' : rank === 3 ? 'orange' : 'steel';

export function LeaderboardModal({ visible, onClose, onOpenComms, onContact }: {
  visible: boolean; onClose: () => void; onOpenComms?: () => void;
  onContact?: (username: string) => void;
}) {
  const [tab, setTab] = useState<TabKey>('net_worth');
  const [cloudBoard, setCloudBoard] = useState<LeaderboardRow[]>(() => getCachedLeaderboard());
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [trueRank, setTrueRank] = useState<number | null>(null);

  const user = useAuthStore(st => st.user);
  const nw = useGameStore(st => st.netWorth)();
  const totalEarned = useGameStore(st => st.totalEarned).toNumber();
  const prestigeCount = useGameStore(st => st.prestigeCount);
  const lastPrestigeAt = useGameStore(st => st.lastPrestigeAt);
  const myAvatarId = useGameStore(st => st.avatarId) ?? 'don';
  const myEmpireName = useGameStore(st => st.empireNamee) || 'Empire';
  const playerUsername = usePlayerName();

  const loadData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(false);
    setTrueRank(null);

    try {
      const { rows, error: fetchErr } = await fetchLeaderboard();
      if (fetchErr) {
        setError(true);
      } else {
        setCloudBoard(rows);
        const currentUName = currentPlayerName();
        const inWindow = rows.some(r => r.username === currentUName);
        const currentNW = useGameStore.getState().netWorth();
        if (!inWindow && currentNW > 0) {
          fetchMyRank(currentNW).then(setTrueRank);
        }
      }
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      loadData();
    }
  }, [visible, loadData]);

  // Transform into entries and sort based on tab
  const entries = useMemo<LeaderboardEntry[]>(() => {
    const isCloudMode = cloudBoard.length > 0;

    let base: LeaderboardEntry[];
    if (isCloudMode) {
      base = cloudBoard.map((row, idx) => ({
        id: `cloud_${idx}`,
        username: row.username ?? 'Anonymous',
        empireName: row.empire_name || (row.username ? `${row.username}'s Empire` : 'Business Empire'),
        avatarId: resolveAvatarId(row.avatar_id, row.username),
        net_worth: row.net_worth,
        total_earned: row.total_earned,
        prestige_count: row.prestige_count ?? 0,
        isPlayer: row.username === playerUsername,
      }));

      const alreadyIn = base.some(e => e.isPlayer);
      if (!alreadyIn) {
        base.push({
          id: 'player',
          username: playerUsername,
          empireName: myEmpireName,
          avatarId: myAvatarId,
          net_worth: nw,
          total_earned: totalEarned,
          prestige_count: prestigeCount,
          isPlayer: true,
        });
      }
    } else if (error) {
      // ONLY fallback to simulated rivals if cloud request errored (offline mode)
      const rivals: LeaderboardEntry[] = RIVAL_CATALOG.map(r => ({
        id: r.id,
        username: r.name,
        empireName: r.title,
        avatarId: resolveAvatarId(null, r.name),
        net_worth: getRivalNW(r, lastPrestigeAt),
        total_earned: getRivalNW(r, lastPrestigeAt) * 1.5,
        prestige_count: 0,
        isPlayer: false,
      }));

      base = [
        ...rivals,
        {
          id: 'player',
          username: playerUsername,
          empireName: myEmpireName,
          avatarId: myAvatarId,
          net_worth: nw,
          total_earned: totalEarned,
          prestige_count: prestigeCount,
          isPlayer: true,
        },
      ];
    } else {
      // In-flight initial load: empty array so the loading spinner renders instead of fake data
      base = [];
    }

    // Sort according to active tab
    return base.sort((a, b) => {
      if (tab === 'net_worth') return b.net_worth - a.net_worth;
      if (tab === 'total_earned') return b.total_earned - a.total_earned;
      if (tab === 'prestige') {
        if (b.prestige_count !== a.prestige_count) return b.prestige_count - a.prestige_count;
        return b.net_worth - a.net_worth;
      }
      return 0;
    });
  }, [cloudBoard, error, tab, playerUsername, myEmpireName, myAvatarId, nw, totalEarned, prestigeCount, lastPrestigeAt]);

  const playerIdx = entries.findIndex(e => e.isPlayer);
  const playerEntry = playerIdx >= 0 ? entries[playerIdx] : null;
  const playerRank = playerIdx >= 0 ? (tab === 'net_worth' && trueRank !== null ? trueRank : playerIdx + 1) : null;

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title="Rankings"
      titleIcon={<Icon3D name="trophy" size={20} material="gold" flat />}
      headerTone="gold"
      tone="paper"
      maxWidth={460}
      titleRight={
        <IconBtn3D
          icon={<Icons.refresh size={15} color="#FFFFFF" />}
          material="steel"
          size={30}
          shape="squircle"
          accessibilityLabel="Refresh leaderboard"
          onPress={() => {
            haptics.tap();
            loadData(true);
          }}
        />
      }
      footer={<View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn3D label="Close" material="steel" size="md" style={{ flex: 1 }} onPress={onClose} />
        {onOpenComms && <Btn3D label="Comms" material="teal" size="md" style={{ flex: 1 }} onPress={onOpenComms} />}
      </View>}
    >
      <View style={s.body}>
        {/* Metric Selector Tabs */}
        <Tabs3D
          tabs={TABS}
          active={tab}
          onChange={(k) => {
            haptics.tap();
            setTab(k as TabKey);
          }}
          material="gold"
          style={s.tabsWrap}
        />
        <Caption localize size={10} style={s.sourceLabel}>
          {cloudBoard.length > 0
            ? 'Community rankings · player-reported progress'
            : error ? 'Offline rivals · simulated standings' : 'Loading community rankings'}
        </Caption>

        {/* Current Player Standing Header Card */}
        {playerEntry && playerRank !== null && (
          <Panel padding={12} elevation="md" style={s.playerCard}>
            <View style={s.playerCardRow}>
              <Slot3D
                size={48}
                material={rankMaterial(playerRank)}
                icon={<T3D variant="value" size={16}>#{playerRank}</T3D>}
              />
              <AvatarCircle avatarId={playerEntry.avatarId} size={44} />
              <View style={s.shrink}>
                <View style={s.nameBadgeRow}>
                  <ValueSm size={15} numberOfLines={1}>{playerEntry.username}</ValueSm>
                  <View style={s.youBadge}>
                    <Caption localize size={10} ink="money">YOU</Caption>
                  </View>
                </View>
                <Caption size={11} numberOfLines={1}>
                  {playerEntry.empireName}
                </Caption>
              </View>
              <View style={s.alignEnd}>
                <Label localize size={9}>
                  {tab === 'net_worth' ? 'Net Worth' : tab === 'total_earned' ? 'Total Cash' : 'Prestige'}
                </Label>
                <ValueSm size={15} ink="good">
                  {tab === 'net_worth'
                    ? fmt(playerEntry.net_worth)
                    : tab === 'total_earned'
                    ? fmt(playerEntry.total_earned)
                    : `${playerEntry.prestige_count} Runs`}
                </ValueSm>
              </View>
            </View>
          </Panel>
        )}

        {/* Status / Cloud Alert */}
        {error && (
          <Well style={s.infoWell}>
            <View style={s.itemRow}>
              <Icons.warning size={16} color="#F59E0B" />
              <Caption localize size={11} style={s.infoText}>
                Showing cached/simulated rankings. Tap refresh to retry connection.
              </Caption>
            </View>
          </Well>
        )}

        {/* Board Rows Container */}
        {loading && !refreshing && entries.length === 0 ? (
          <View style={s.loadingContainer}>
            <ActivityIndicator size="large" color="#E5C158" />
            <Caption localize size={12} style={s.loadingText}>Fetching global rankings…</Caption>
          </View>
        ) : (
          <ScrollView
            style={s.listScroll}
            contentContainerStyle={s.listContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadData(true)}
                tintColor="#E5C158"
              />
            }
          >
            <Panel flush>
              {entries.map((entry, idx) => {
                const rank = idx + 1;
                const isPlayer = entry.isPlayer;
                const mat: MaterialName = rankMaterial(rank);

                return (
                  <Panel.Row key={entry.id} first={idx === 0} style={isPlayer ? s.playerRowHighlight : undefined}>
                    <Pressable
                      style={s.boardRow}
                      disabled={!onContact || isPlayer || error || cloudBoard.length === 0}
                      onPress={() => onContact?.(entry.username)}
                      accessibilityRole={!isPlayer && onContact && !error && cloudBoard.length > 0 ? 'button' : undefined}
                      accessibilityLabel={`Contact ${entry.username}`}
                    >
                      {/* Rank badge */}
                      <Slot3D
                        size={32}
                        material={mat}
                        icon={
                          rank === 1 ? (
                            <Icon3D name="crown" size={16} material={glyphOn('gold')} flat />
                          ) : (
                            <T3D variant="value" size={13}>#{rank}</T3D>
                          )
                        }
                      />

                      {/* Character Avatar */}
                      <AvatarCircle avatarId={entry.avatarId} size={38} />

                      {/* Player name & empire */}
                      <View style={s.shrink}>
                        <View style={s.nameBadgeRow}>
                          <ValueSm size={14} numberOfLines={1} ink={isPlayer ? 'good' : 'primary'}>
                            {entry.username}
                          </ValueSm>
                          {isPlayer && (
                            <View style={s.youMiniBadge}>
                              <Caption localize size={9} ink="money">YOU</Caption>
                            </View>
                          )}
                        </View>
                        <Caption size={11} numberOfLines={1}>
                          {entry.empireName}
                          {entry.prestige_count > 0 && tab !== 'prestige' ? ` · ×${entry.prestige_count} 👑` : ''}
                        </Caption>
                      </View>

                      {/* Wealth / Score value */}
                      <View style={s.alignEnd}>
                        <ValueSm size={13} ink={isPlayer ? 'good' : 'money'}>
                          {tab === 'net_worth'
                            ? fmt(entry.net_worth)
                            : tab === 'total_earned'
                            ? fmt(entry.total_earned)
                            : `${entry.prestige_count} Runs`}
                        </ValueSm>
                        {tab === 'prestige' && (
                          <Caption localize size={10} ink="muted"><GameLocalizedMessage message={"{{v1}} NW"} values={{v1: (fmt(entry.net_worth))}} /></Caption>
                        )}
                      </View>
                      {!isPlayer && onContact && !error && cloudBoard.length > 0 && (
                        <Icon3D name="speech" size={15} material="teal" flat />
                      )}
                    </Pressable>
                  </Panel.Row>
                );
              })}
            </Panel>
          </ScrollView>
        )}
      </View>
    </Modal3D>
  );
}

const s = StyleSheet.create({
  body: {
    paddingTop: 8,
    maxHeight: 520,
  },
  tabsWrap: {
    marginBottom: 6,
  },
  sourceLabel: { marginBottom: 10 },
  playerCard: {
    marginBottom: 10,
  },
  playerCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  youBadge: {
    backgroundColor: 'rgba(229, 193, 88, 0.18)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(229, 193, 88, 0.4)',
  },
  youMiniBadge: {
    backgroundColor: 'rgba(52, 211, 153, 0.18)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  shrink: {
    flex: 1,
    minWidth: 0,
  },
  alignEnd: {
    alignItems: 'flex-end',
  },
  infoWell: {
    marginBottom: 8,
    padding: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  infoText: {
    flex: 1,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#9CA3AF',
  },
  listScroll: {
    maxHeight: 360,
  },
  listContent: {
    paddingBottom: 6,
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    gap: 10,
  },
  playerRowHighlight: {
    backgroundColor: 'rgba(229, 193, 88, 0.08)',
  },
});
