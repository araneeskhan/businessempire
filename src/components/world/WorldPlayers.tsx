import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Pressable, StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';
import { ChevronLeft, ChevronRight, RefreshCw, Users, X } from 'lucide-react-native';
import { Caption, IconBtn3D, Label, Tabs3D, ValueSm, useInk } from '../ui3d';
import { readAtlasPlayers, readWorldPlayers, WorldUnavailableError } from '../../lib/world';
import { estateArchitecture, publishedWealth, recentlyActive } from '../../data/worldMap';
import type { WorldAccount, WorldAtlasCursor, WorldEstate } from '../../data/world';
import { raidBlockReason } from '../../data/worldRaidEligibility';
import { useScreenNow } from '../../context/ClockContext';
import { EstateArt } from './EstateArt';
import { useSkinThemeName } from '../../theme/skinTheme';
import { t, useLanguage } from '../../i18n';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { userMessage } from '../../lib/userMessage';


export const WorldPlayers = memo(function WorldPlayers({ owner, worldId, active, offset: serverOffset, maxHeight, onSelect, onClose, account, power = 0, global = false }: {
  owner: string; worldId: number; active: boolean; offset: number; maxHeight: number;
  global?: boolean; account?: WorldAccount; power?: number;
  onSelect: (estate: WorldEstate) => void; onClose: () => void;
}) {
  const language = useLanguage();
  const ink = useInk(), now = useScreenNow(10_000) + serverOffset;
  const [page, setPage] = useState(0), [refresh, setRefresh] = useState(0);
  const [rows, setRows] = useState<WorldEstate[]>([]);
  const [hasMore, setHasMore] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const cursors = useRef<Record<number,WorldAtlasCursor | null>>({ 0: null });
  const [filter, setFilter] = useState('all');
  const [globalScope, setGlobalScope] = useState(false);
  const scope = `${owner}:${worldId}:${global}:${page}`;
  const lastScope = useRef('');
  useEffect(() => { cursors.current = { 0: null }; setPage(0); }, [owner, worldId, global]);
  useEffect(() => {
    if (!active) return;
    let alive = true, running = false;
    if (lastScope.current !== scope) { setRows([]); setHasMore(false); }
    lastScope.current = scope;
    setLoading(true); setError('');
    const load = async () => {
      if (running) return;
      running = true;
      try {
        const result = global ? await readAtlasPlayers(cursors.current[page] ?? null,page*24) : await readWorldPlayers(page * 24);
        if (!alive) return;
        const isGlobal = 'scope' in result && result.scope === 'global';
        setGlobalScope(isGlobal);
        if ('next_cursor' in result) cursors.current[page+1] = result.next_cursor as WorldAtlasCursor | null;
        setRows(result.estates.filter(e => !e.mine && (isGlobal || e.world_id === worldId)).slice(0, 24));
        setHasMore(result.has_more); setError('');
      } catch (e) {
        if (alive) setError(e instanceof WorldUnavailableError ? 'Player browser needs the updated supabase/world.sql.'
          : userMessage(e, 'Player estates are unavailable.'));
      } finally { running = false; if (alive) setLoading(false); }
    };
    void load();
    // Never poll while the app is in the background.
    const timer = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 30_000);
    return () => { alive = false; clearInterval(timer); };
  }, [scope, worldId, active, page, refresh, global]);
  const visible = useMemo(() => {
    const potentialRaider = account ? { ...account, raids: true, shield_until: '' } : null;
    return rows.map(estate => {
      const sameWorld = estate.world_id === worldId;
      const raid = !!potentialRaider && sameWorld && raidBlockReason(potentialRaider, estate, power, now) === null;
      return { estate, raid, challenge: sameWorld && estate.duels, active: recentlyActive(estate, now) };
    }).filter(row => filter === 'raids' ? row.raid : filter === 'duels' ? row.challenge : true);
  }, [rows, account, power, now, worldId, filter]);
  const renderPlayer = useCallback(({ item }: { item: typeof visible[number] }) =>
    <PlayerRow {...item} onSelect={onSelect} />, [onSelect]);
  const historyLabel = loading && !rows.length ? 'Loading real player estates...' : error ? error : rows.length
    ? 'No eligible targets on this page.'
    : globalScope ? 'No other player estates yet.' : 'No other estates yet. Players appear after joining this World.';
  return <View style={s.root}>
    <View style={s.header}><Users size={18} color={ink.good} /><View style={s.flex}><ValueSm localize size={15}>Player estates</ValueSm><Caption localize size={10}>{globalScope ? 'All worlds' : <GameLocalizedMessage message={"World {{v1}} / Nearest first"} values={{v1: (worldId)}} />}</Caption></View>
      <IconBtn3D size={36} material="teal" accessibilityLabel="Refresh player estates" icon={<RefreshCw size={14} color="#FFFFFF" />} disabled={loading} onPress={() => setRefresh(n => n + 1)} />
      <IconBtn3D size={36} material="steel" accessibilityLabel="Close player browser" icon={<X size={14} color="#FFFFFF" />} onPress={onClose} /></View>
    {account && <Tabs3D tabs={[{ key: 'all', label: 'All' }, { key: 'raids', label: 'Raid targets' }, { key: 'duels', label: 'Challenges' }]}
      active={filter} onChange={setFilter} scrollable material="teal" />}
    <FlatList key={scope} data={visible} renderItem={renderPlayer} keyExtractor={row => row.estate.player_code}
      initialNumToRender={5} maxToRenderPerBatch={5} windowSize={5} nestedScrollEnabled
      style={{ maxHeight }} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      ListEmptyComponent={<View style={s.empty}>
        {loading && <ActivityIndicator color={ink.good} size="small" />}
        <Caption localize={!error} size={12} ink={error ? 'warn' : 'soft'}>{historyLabel}</Caption>
      </View>} />
    {!!error && !!visible.length && <Caption size={11} ink="warn">{error}</Caption>}
    <View style={s.footer}>
      <IconBtn3D size={38} material="steel" accessibilityLabel="Previous player page" icon={<ChevronLeft size={16} color="#FFFFFF" style={language.rtl ? s.flip : undefined} />} disabled={loading || page === 0} onPress={() => setPage(n => n - 1)} />
      <Caption localize size={10}><GameLocalizedMessage message={"Page {{v1}} / {{v2}} estates"} values={{v1: (page + 1), v2: (rows.length)}} /></Caption>
      <IconBtn3D size={38} material="steel" accessibilityLabel="Next player page" icon={<ChevronRight size={16} color="#FFFFFF" style={language.rtl ? s.flip : undefined} />} disabled={loading || !hasMore} onPress={() => setPage(n => n + 1)} />
    </View>
  </View>;
});
const PlayerRow = memo(function PlayerRow({ estate, raid, challenge, active, onSelect }: {
  estate: WorldEstate; raid: boolean; challenge: boolean; active: boolean; onSelect: (estate: WorldEstate) => void;
}) {
  const ink = useInk(), dark = useSkinThemeName() === 'dark', language = useLanguage();
  const accent = estate.friend || estate.ally ? '#4B96B0' : raid ? '#C67859' : '#759A7E';
  return <Pressable accessibilityRole="button"
    accessibilityLabel={t("Visit {{v1}}'s empire", { v1: estate.username })}
    onPress={() => onSelect(estate)} style={({ pressed }) => [s.row, {
      borderColor: dark ? '#537567' : '#C5CEBA', backgroundColor: dark ? '#264238' : '#F7F5E8', opacity: pressed ? .78 : 1,
    }]}>
    <View style={[s.art, { backgroundColor: dark ? '#36594A' : '#E6EAD4' }]}>
      <Svg width={52} height={58} viewBox="-40 -65 80 110" pointerEvents="none">
        <EstateArt architecture={estateArchitecture(estate.properties)} accent={accent} compact />
      </Svg>
    </View>
    <View style={s.flex}>
      <ValueSm size={14} numberOfLines={2}>{estate.empire_name || estate.username}</ValueSm>
      {!!estate.empire_name && estate.empire_name !== estate.username && <Caption size={11} numberOfLines={1}>{estate.username}</Caption>}
      <Caption size={11}>W{estate.world_id} · {estate.x}:{estate.y} · {estate.player_code}</Caption>
      <Caption size={11}><GameLocalizedMessage message="{{v1}} net worth / {{v2}} power" values={{
        v1: publishedWealth(estate.net_worth), v2: Math.round(estate.power).toLocaleString(),
      }} /></Caption>
      {(estate.friend || raid || challenge || active) && <View style={s.statusRow}>
        {estate.friend && <Caption localize size={10} ink="good">Friend</Caption>}
        {raid && <Caption localize size={10} ink="warn">Raid target</Caption>}
        {challenge && <Caption localize size={10} ink="good">Challenge available</Caption>}
        {active && <Caption localize size={10} ink="good">Recently active in World</Caption>}
      </View>}
    </View>
    <ChevronRight size={16} color={ink.muted} style={language.rtl ? s.flip : undefined} />
  </Pressable>;
});

const s = StyleSheet.create({
  root: { padding: 10, gap: 8 },
  header: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  list: { gap: 6, paddingBottom: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 7, borderWidth: StyleSheet.hairlineWidth, borderRadius: 11 },
  art: { width: 58, height: 65, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 2 },
  empty: { paddingVertical: 16, gap: 10, alignItems: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flip: { transform: [{ scaleX: -1 }] },
});
