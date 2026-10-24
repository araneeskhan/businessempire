import React, { memo, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';
import { ChevronLeft, ChevronRight, RefreshCw, Users, X } from 'lucide-react-native';
import { Caption, IconBtn3D, Label, ValueSm, useInk } from '../ui3d';
import { readAtlasPlayers, readWorldPlayers, WorldUnavailableError } from '../../lib/world';
import { estateArchitecture, publishedWealth, recentlyActive } from '../../data/worldMap';
import type { WorldAtlasCursor, WorldEstate } from '../../data/world';
import { useScreenNow } from '../../context/ClockContext';
import { EstateArt } from './EstateArt';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";


export const WorldPlayers = memo(function WorldPlayers({ owner, worldId, active, offset: serverOffset, maxHeight, onSelect, onClose, global = false }: {
  owner: string; worldId: number; active: boolean; offset: number; maxHeight: number;
  global?: boolean;
  onSelect: (estate: WorldEstate) => void; onClose: () => void;
}) {
  const ink = useInk(), now = useScreenNow(10_000) + serverOffset;
  const [page, setPage] = useState(0), [refresh, setRefresh] = useState(0);
  const [rows, setRows] = useState<WorldEstate[]>([]);
  const [hasMore, setHasMore] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const cursors = useRef<Record<number,WorldAtlasCursor | null>>({ 0: null });
  const [globalScope, setGlobalScope] = useState(false);
  useEffect(() => { cursors.current = { 0: null }; setPage(0); }, [owner,global]);
  useEffect(() => {
    if (!active) return;
    let alive = true, running = false;
    setRows([]); setHasMore(false); setLoading(true); setError('');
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
          : e instanceof Error ? e.message : 'Player estates are unavailable.');
      } finally { running = false; if (alive) setLoading(false); }
    };
    void load();
    const timer = setInterval(() => { void load(); }, 30_000);
    return () => { alive = false; clearInterval(timer); };
  }, [owner, worldId, active, page, refresh,global]);
  return <View style={s.root}>
    <View style={s.header}><Users size={18} color={ink.good} /><View style={s.flex}><ValueSm localize size={15}>Player estates</ValueSm><Caption localize size={10}>{globalScope ? 'All worlds' : <GameLocalizedMessage message={"World {{v1}} / Nearest first"} values={{v1: (worldId)}} />}</Caption></View>
      <IconBtn3D size={30} material="teal" accessibilityLabel="Refresh player estates" icon={<RefreshCw size={14} color="#FFFFFF" />} disabled={loading} onPress={() => setRefresh(n => n + 1)} />
      <IconBtn3D size={30} material="steel" accessibilityLabel="Close player browser" icon={<X size={14} color="#FFFFFF" />} onPress={onClose} /></View>
    <ScrollView style={{ maxHeight }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      {loading && <View style={s.empty}><ActivityIndicator color={ink.good} size="small" /><Caption localize size={11}>Loading real player estates...</Caption></View>}
      {!!error && <Caption ink="warn" size={11} style={s.empty}>{error}</Caption>}
      {!loading && !error && !rows.length && <Caption localize size={12} style={s.empty}>{globalScope ? 'No other player estates yet.' : 'No other estates yet. Players appear after joining this World.'}</Caption>}
      {rows.map(estate => <Pressable key={estate.player_code} accessibilityRole="button" accessibilityLabel={`Visit ${estate.username}'s empire`}
        onPress={() => onSelect(estate)} style={[s.row, { borderColor: ink.muted }]}>
        <Svg width={58} height={70} viewBox="-40 -65 80 105" pointerEvents="none"><EstateArt architecture={estateArchitecture(estate.properties)} accent={estate.friend ? '#448FD0' : '#60969A'} compact /></Svg>
        <View style={s.flex}><ValueSm size={13} numberOfLines={1}>{estate.username}</ValueSm><Caption size={10} numberOfLines={1}>{estate.empire_name}</Caption>
          <Label size={8}>{estate.player_code} / W{estate.world_id} / {estate.x}:{estate.y}{estate.friend ? ' / FRIEND' : ''}</Label>
          <Caption localize size={10}><GameLocalizedMessage message={"{{v1}} net worth / {{v2}} power"} values={{v1: (publishedWealth(estate.net_worth)), v2: (Math.round(estate.power).toLocaleString())}} /></Caption>
          {recentlyActive(estate, now) && <Caption localize size={9} ink="good">Recently active in World</Caption>}</View>
        <ChevronRight size={17} color={ink.muted} />
      </Pressable>)}
    </ScrollView>
    <View style={s.footer}>
      <IconBtn3D size={32} material="steel" accessibilityLabel="Previous player page" icon={<ChevronLeft size={16} color="#FFFFFF" />} disabled={loading || page === 0} onPress={() => setPage(n => n - 1)} />
      <Caption localize size={10}><GameLocalizedMessage message={"Page {{v1}} / {{v2}} estates"} values={{v1: (page + 1), v2: (rows.length)}} /></Caption>
      <IconBtn3D size={32} material="steel" accessibilityLabel="Next player page" icon={<ChevronRight size={16} color="#FFFFFF" />} disabled={loading || !hasMore} onPress={() => setPage(n => n + 1)} />
    </View>
  </View>;
});
const s = StyleSheet.create({ root: { padding: 10, gap: 8 }, header: { flexDirection: 'row', alignItems: 'center', gap: 7 }, flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth },
  empty: { paddingVertical: 16, gap: 10, alignItems: 'center' }, footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 } });
