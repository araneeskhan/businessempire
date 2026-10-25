import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Image, Keyboard, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GameModal as Modal } from "../GameModal";
import { SafeAreaView } from 'react-native-safe-area-context';
import { DistrictScreen } from '../town/DistrictScreen';
import { AdvancedOptions } from '../AdvancedOptions';
import {SearchField3D} from '../ui3d/SearchField3D';
import { Archive, Check, ChevronDown, ChevronUp, Crosshair, Eye, Flag, HeartPulse, MessageCircle, Package, RefreshCw, Search, Shield, Swords, UserPlus, Wallet, X } from 'lucide-react-native';
import { Screen3D, Header3D, Btn3D, IconBtn3D, Tabs3D, Well, Caption, Label, Value, ValueSm, Input3D, Modal3D } from '../ui3d';
import { ToastPortal } from '../ui/Toast';
import { useToast } from '../ui';
import { WorldFormationPresets } from './WorldFormationPresets';
import { WorldOperations } from './WorldOperations';
import { useWorldSession } from '../../hooks/useWorldSession';
import { useGameStore } from '../../store/gameStore';
import { useSkinThemeName } from '../../theme/skinTheme';
import { useScreenNow, ClockActivityProvider } from '../../context/ClockContext';
import { useIsFocused } from '@react-navigation/native';
import { PROPERTY_CATALOG } from '../../data/properties';
import { commandWorld, readAtlasRegion, searchAtlas, worldRequestId } from '../../lib/world';
import { requestSocialFriend } from '../../lib/comms';
import { inkFor } from '../../theme/skin';
import { readWorldReports, useWorldInbox } from '../../store/worldStore';
import { armyReportGroup, reportIsUnread } from '../../data/armyReports';
import { emptyWorldArmy, WORLD_UNITS, WORLD_UNIT_RULES, worldArmyCount,
  type WorldAccount, type WorldAction, type WorldArmy, type WorldBounds, type WorldEstate, type WorldReport, type WorldStance } from '../../data/world';
import { combatEstimate, deploymentSlots, missionQuote, WORLD_MILITARY_VERSION, WORLD_STANCES } from '../../data/worldMilitary';
import { intelligenceBounds, reserveIssue, worldTerrain, WORLD_TERRAIN, type WorldTerrain } from '../../data/worldTactics';
import { WorldMap } from './WorldMap';
import { WorldWarRoom, WorldQuantity, militaryTime as timeText, type WarRoomSection } from './WorldWarRoom';
import type { ArmyCommandTab } from '../../lib/armyNavigation';
import { useArmyNavigation } from '../../hooks/useArmyNavigation';
import { VenuePanel } from './VenuePanel';
import { BattleDebrief } from './BattleDebrief';
import { intelFreshness } from '../../data/battleDebrief';
import { useAllianceProjects } from '../../hooks/useAllianceProjects';
import { AllianceProjectPanel } from './AllianceProjectPanel';
import type { VenueId } from '../../data/worldVenues';
import { WorldPlayers } from './WorldPlayers';
import { EstateArt } from './EstateArt';
import { EstateEconomy } from './EstateEconomy';
import { estateArchitecture } from '../../data/worldMap';
import Svg from 'react-native-svg';
import { CommandButton, CommandCaption, CommandLabel, CommandPanel, CommandTitle, CommandValue, useCommandPalette } from './CommandUI';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";
import {t,useLanguage} from '../../i18n';



type Tab = ArmyCommandTab;
type MissionKind = 'raid' | 'duel' | 'spy';
interface Confirmation { title: string; detail: string; action: WorldAction; payload: Record<string, unknown>; }
const sameBounds = (a: WorldBounds | null, b: WorldBounds) => !!a && a.min_x === b.min_x && a.min_y === b.min_y && a.max_x === b.max_x && a.max_y === b.max_y;
const sectionTitles: Record<WarRoomSection, string> = { command: 'Army Command', training: 'Barracks', medical: 'Field Hospital',
  development: 'Facilities & Research', treasury: 'Military Treasury' };
const format = (n: number) => Math.max(0, Math.round(n)).toLocaleString();
const glyph = (kind: string, color: string, size = 17) => kind === 'spy' ? <Eye color={color} size={size} />
  : kind === 'train' ? <Flag color={color} size={size} /> : kind === 'heal' ? <HeartPulse color={color} size={size} />
    : kind === 'upgrade' ? <Crosshair color={color} size={size} /> : <Swords color={color} size={size} />;

interface WorldCommandProps {
  onClose: () => void; onContact: (code: string) => void; onOpenProfile?: () => void; initialTab?: Tab;
  initialPlayerCode?: string; initialWarSection?: WarRoomSection; routeSeq?: number; embedded?: boolean;
  onOpenArmy?: (tab: Tab, section?: WarRoomSection) => void; onOpenLegacy?: () => void;
  onOpenHub?: () => void;
}
export const WorldModal = memo(function WorldModal(props: WorldCommandProps) {
  const { initialTab, initialWarSection, onClose } = props;
  const navigateArmy = useArmyNavigation();
  const openArmy = props.onOpenArmy ?? navigateArmy;
  const redirected = useRef(false);
  useEffect(() => {
    if (!redirected.current && initialTab && initialTab !== 'map') {
      redirected.current = true; onClose(); openArmy(initialTab, initialWarSection);
    }
  }, [initialTab, initialWarSection, onClose, openArmy]);
  if (props.initialTab && props.initialTab !== 'map') return null;
  return <Modal visible animationType="slide" statusBarTranslucent onRequestClose={props.onClose}><WorldCommand {...props} onOpenArmy={openArmy} /></Modal>;
});
export const WorldCommand = memo(function WorldCommand({ onClose, onContact, onOpenProfile, initialTab = 'map',
  initialPlayerCode = '', initialWarSection = 'command', routeSeq = 0, embedded = false, onOpenArmy, onOpenLegacy,onOpenHub }: WorldCommandProps) {
  const language=useLanguage(),session = useWorldSession();
  const refreshSession = session.refresh;
  const focused = useIsFocused();
  const { snapshot, busy, loading, userId, unavailable, error, serverOffset } = session;
  const account = snapshot?.account ?? null;
  const jobs = snapshot?.jobs ?? [];
  const reports = snapshot?.reports ?? [];
  const incoming = snapshot?.incoming ?? [];
  const dark = useSkinThemeName() === 'dark';
  const ink = inkFor(dark ? 'dark' : 'light');
  const commandPalette = useCommandPalette();
  const toast = useToast();
  const { height } = useWindowDimensions();
  const cosmeticKey = useGameStore(s => Object.keys(s.ownedProperties).filter(id => s.ownedProperties[id].count > 0).sort().slice(0, 6).join(','));
  const empireName = useGameStore(s => s.empireNamee);
  const localPower = useGameStore(s => s.armyPower());
  const developments = useGameStore(s => s.worldVenues);
  const venueBookings = useGameStore(s => s.venueBookings);
  const [venueSelected, setVenueSelected] = useState<VenueId | null>(null);
  const [playersOpen, setPlayersOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [allianceOpen, setAllianceOpen] = useState(false);
  const alliance = useAllianceProjects(tab === 'map' && !!account);
  const [warSection, setWarSection] = useState<WarRoomSection>(initialWarSection);
  const [mapPaneHeight, setMapPaneHeight] = useState(Math.max(100, height - 160));
  const [bounds, setBounds] = useState<WorldBounds | null>(null);
  const [estates, setEstates] = useState<WorldEstate[]>([]);
  const [viewWorldId, setViewWorldId] = useState<number | null>(null);
  const mapWorldId = viewWorldId ?? account?.world_id ?? 0;
  const accountCode = account?.player_code, accountWorld = account?.world_id;
  const atHomeWorld = !account || mapWorldId === account.world_id;
  const [regionError, setRegionError] = useState('');
  const [truncated, setTruncated] = useState(false);
  const [selected, setSelected] = useState<WorldEstate | null>(null);
  const [destination, setDestination] = useState<{ x: number; y: number; seq: number }>();
  const [query, setQuery] = useState(initialPlayerCode);
  const [results, setResults] = useState<WorldEstate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [mission, setMission] = useState<MissionKind | null>(null);
  const [army, setArmy] = useState<WorldArmy>(emptyWorldArmy);
  const [stance, setStance] = useState<WorldStance>('balanced');
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);
  const [requestedFriends, setRequestedFriends] = useState<string[]>([]);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const active = focused && foreground;
  const [skylineError, setSkylineError] = useState('');
  const regionTicket = useRef(0);
  const searchTicket = useRef(0);
  const live = useRef(true);
  const identity = useRef(userId); identity.current = userId;
  const friendLock = useRef(false);
  const visitRequested = useRef('');
  const readThrough = useWorldInbox(s => s.userId === userId ? s.readThrough : '');
  const activityReadThrough = useWorldInbox(s => s.userId === userId ? s.activityReadThrough : '');
  const battleReports = reports.filter(r => armyReportGroup(r) === 'battle');
  const activityReports = reports.filter(r => armyReportGroup(r) === 'activity');
  const unread = battleReports.filter(r => reportIsUnread(r, readThrough, activityReadThrough)).length;
  const unreadActivity = activityReports.filter(r => reportIsUnread(r, readThrough, activityReadThrough)).length;
  const cosmeticTypes = useMemo(() => cosmeticKey ? cosmeticKey.split(',') : [], [cosmeticKey]);
  const cosmeticAttempt = useRef(0);
  const cosmeticPublished = useRef('');
  const announced = useRef<{ owner: string; ids: Set<string> } | null>(null);
  const remoteCosmeticKey = account?.properties.join(',') ?? '';
  const localEstate = useMemo<WorldEstate>(() => ({ player_code: 'LOCAL', username: empireName || t('Your empire'),
    empire_name: empireName || t('Your empire'), avatar_id: 'don', world_id: 0, x: 48, y: 48,
    power: localPower, wealth_tier: 'Local empire', properties: cosmeticTypes, mine: true, friend: false,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- The translator reads global language; changing language must invalidate these labels.
    raids: false, duels: false, shield_until: '' }), [empireName, cosmeticTypes, localPower,language.code]);
  const home = useMemo(() => ({ x: account?.x ?? 48, y: account?.y ?? 48 }), [account?.x, account?.y]);
  const ownEstate = useMemo<WorldEstate>(() => account ? {
    ...localEstate, ...estates.find(e => e.player_code === account.player_code), mine: true,
    player_code: account.player_code, world_id: account.world_id, ...home,
    power: account.power,
    wealth_tier: account.credits >= 10000 ? 'Established' : account.credits >= 3000 ? 'Growing' : 'Developing',
    raids: account.raids, duels: account.duels, shield_until: account.shield_until,
  } : localEstate, [account, localEstate, home, estates]);

  useEffect(() => { setTab(initialTab); setMission(null); setVenueSelected(null); setPlayersOpen(false); }, [initialTab, routeSeq]);
  useEffect(() => { setWarSection(initialWarSection); }, [initialWarSection, routeSeq]);
  useEffect(() => { if (initialPlayerCode) setQuery(initialPlayerCode); }, [initialPlayerCode, routeSeq]);
  const openArmy = (next: Tab, section: WarRoomSection = 'command') => {
    if (onOpenArmy) { onClose(); onOpenArmy(next, section); }
    else { setTab(next); setWarSection(section); }
  };
  const backToCommand = () => { setTab('forces'); setWarSection('command'); };

  useEffect(() => {
    live.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { live.current = false; regionTicket.current++; searchTicket.current++; };
  }, []);
  useEffect(() => {
    setEstates([]); setViewWorldId(null); setSelected(null); setMission(null); setResults([]); setConfirmation(null); setVenueSelected(null); setPlayersOpen(false);
    setSkylineError(''); cosmeticAttempt.current = 0; cosmeticPublished.current = '';
    announced.current = null;
    setRequestedFriends([]); visitRequested.current = '';
    regionTicket.current++; searchTicket.current++;
  }, [userId]);
  useEffect(() => {
    if (accountCode) setDestination({ ...home, seq: Date.now() });
  }, [accountCode, home]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if ((tab === 'reports' || tab === 'activity') && userId && snapshot?.reports.length && active) readWorldReports(userId, snapshot.server_now, tab === 'reports' ? 'battle' : 'activity');
  }, [tab, userId, snapshot?.server_now, snapshot?.reports.length, active]);
  useEffect(() => {
    if (!snapshot || !userId) return;
    const previous = announced.current;
    announced.current = { owner: userId, ids: new Set(snapshot.reports.map(report => report.id)) };
    if (!previous || previous.owner !== userId || !active) return;
    const fresh = snapshot.reports.filter(report => !previous.ids.has(report.id) && Date.parse(report.created_at) >= Date.parse(snapshot.server_now) - 120_000
      && !(tab === 'reports' && armyReportGroup(report) === 'battle') && !(tab === 'activity' && armyReportGroup(report) === 'activity'));
    if (!fresh.length) return;
    const report = fresh.find(r => r.outcome === 'defeat' || r.outcome === 'detected') ?? fresh[0];
    toast.show({ variant: report.outcome === 'defeat' || report.outcome === 'detected' ? 'warning' : 'success',
      title: fresh.length === 1 ? report.title : `${fresh.length} military reports ready`,
      subtitle: fresh.length === 1 ? report.detail : 'Open Battle Reports or Army Activity', dismissAfter: 1500 });
  }, [snapshot, userId, active, tab, toast]);
  useEffect(() => {
    if (!accountCode || !active || remoteCosmeticKey === cosmeticKey || cosmeticPublished.current === `${userId}:${cosmeticKey}`) return;
    let publishing = true;
    const timer = setTimeout(async () => {
      cosmeticAttempt.current = Date.now();
      try {
        await commandWorld('appearance', { properties: cosmeticTypes, requested_at: new Date(Date.now() + serverOffset).toISOString() }, worldRequestId());
        if (!publishing) return;
        cosmeticPublished.current = `${userId}:${cosmeticKey}`; setSkylineError(''); void refreshSession();
      } catch { if (publishing) setSkylineError('Skyline sync pending. Your properties are unchanged.'); }
    }, Math.max(700, 61_000 - (Date.now() - cosmeticAttempt.current)));
    return () => { publishing = false; clearTimeout(timer); };
  }, [accountCode, cosmeticKey, remoteCosmeticKey, active, userId, serverOffset, refreshSession, cosmeticTypes]);
  const onRegion = useCallback((next: WorldBounds) => setBounds(previous => sameBounds(previous, next) ? previous : next), []);
  useEffect(() => {
    if (!accountCode || !bounds || tab !== 'map' || !active) return;
    const ticket = ++regionTicket.current;
    const timer = setTimeout(() => {
      readAtlasRegion(mapWorldId, bounds).then(region => {
        if (ticket !== regionTicket.current) return;
        setEstates(region.estates); setTruncated(region.truncated); setRegionError('');
        setSelected(current => current && !current.mine ? region.estates.find(e => e.player_code === current.player_code) ?? current : current);
      }).catch(e => { if (ticket === regionTicket.current) setRegionError(e instanceof Error ? e.message : 'Region unavailable'); });
    }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { clearTimeout(timer); regionTicket.current++; };
  }, [accountCode, accountWorld, mapWorldId, bounds, tab, active, snapshot?.server_now]);
  useEffect(() => {
    const ticket = ++searchTicket.current;
    if (!accountCode || !active || tab !== 'map' || query.trim().length < 2) { setResults([]); setSearchError(''); setSearching(false); return; }
    setResults([]); setSearchError('');
    setSearching(true);
    const timer = setTimeout(() => {
      searchAtlas(query).then(rows => {
        if (ticket === searchTicket.current) {
          setResults(rows); setSearchError(rows.length ? '' : 'No matching player estates.');
          const visit = rows.find(row => row.player_code === initialPlayerCode);
          if (visit && visitRequested.current !== initialPlayerCode) {
            visitRequested.current = initialPlayerCode; setViewWorldId(visit.world_id); setSelected(visit); setMission(null);
            setDestination({ x: visit.x, y: visit.y, seq: Date.now() }); setQuery('');
          }
        }
      }).catch(e => { if (ticket === searchTicket.current) setSearchError(e instanceof Error ? e.message : 'Search unavailable'); })
        .finally(() => { if (ticket === searchTicket.current) setSearching(false); });
    }, 450);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { clearTimeout(timer); searchTicket.current++; };
  }, [query, accountCode, accountWorld, tab, initialPlayerCode, active]);

  const perform = async (action: WorldAction, payload: Record<string, unknown>, title: string) => {
    Keyboard.dismiss();
    const owner = userId;
    const ok = await session.run(action, payload);
    if (!live.current || identity.current !== owner) return false;
    if (ok) { toast.show({ variant: 'success', title }); setMission(null); setConfirmation(null); }
    else if (session.getCommandError()) toast.show({ variant: 'warning', title: 'Action unavailable', subtitle: session.getCommandError() });
    return ok;
  };
  const pick = useCallback((estate: WorldEstate) => { setViewWorldId(estate.world_id || null); setSelected(estate); setMission(null); setVenueSelected(null); setPlayersOpen(false); }, []);
  const returnHome = () => { setViewWorldId(null); setSelected(null); setVenueSelected(null); setMission(null); setDestination({ ...home,seq: Date.now() }); };
  const pickVenue = useCallback((id: VenueId) => { setVenueSelected(id); setSelected(null); setMission(null); setPlayersOpen(false); }, []);
  const displayedEstates = useMemo(() => account
    ? [...(atHomeWorld ? [ownEstate] : []), ...(selected && !selected.mine && selected.world_id === mapWorldId ? [selected] : []),
      ...estates.filter(e => e.world_id === mapWorldId && e.player_code !== account.player_code && e.player_code !== selected?.player_code)].slice(0, 120)
    : [localEstate], [account, estates, ownEstate, selected, localEstate,atHomeWorld,mapWorldId]);
  const picked = selected?.mine ? ownEstate : selected;
  const targetDeployed = !!picked && jobs.some(job => job.target_code === picked.player_code && ['raid', 'duel', 'spy', 'objective'].includes(job.kind));
  const serverReady = snapshot?.military_version === WORLD_MILITARY_VERSION;
  const deploymentFull = !!account && jobs.filter(j => ['raid', 'duel', 'spy', 'objective'].includes(j.kind)).length >= deploymentSlots(account);
  const quote = account && picked && mission ? missionQuote(account, picked, army, mission, stance) : null;
  const intel = picked ? reports.find(report => report.target_code === picked.player_code && (report.enemy_army || report.enemy_army_min) && report.expires_at) : undefined;
  useEffect(() => {
    if (!account || !mission) return;
    setArmy(current => {
      const next = { ...current }; let changed = false;
      for (const unit of WORLD_UNITS) {
        next[unit] = Math.min(current[unit], account.troops[unit]);
        if (next[unit] !== current[unit]) changed = true;
      }
      return changed ? next : current;
    });
  }, [account, mission]);
  const beginMission = (kind: MissionKind) => {
    if (!account || !picked || picked.world_id !== account.world_id) return;
    const initial = emptyWorldArmy();
    if (kind === 'spy') initial.spy = Math.min(3, account.troops.spy);
    else { initial.infantry = Math.min(30, account.troops.infantry); initial.armor = Math.min(5, account.troops.armor); initial.artillery = Math.min(5, account.troops.artillery); }
    setArmy(initial); setStance('balanced'); setMission(kind);
  };
  const sendMission = () => {
    if (!picked || !account || !mission || picked.world_id !== account.world_id) return;
    const request = { target_code: picked.player_code, army, stance };
    if (mission === 'raid') {
      Keyboard.dismiss();
      setConfirmation({ title: 'Launch this raid?', detail: `Mobilization costs ${quote?.credits ?? 0} military credits and ${quote?.supplies ?? 0} supplies. Troops can die. A failed raid can lose another 250 credits or 4% of your treasury. Loot becomes available on return. Your business wallet and properties are protected.`, action: 'raid', payload: request });
    }
    else void perform(mission, request, mission === 'spy' ? 'Operatives deployed' : 'Friendly challenge dispatched');
  };
  const addFriend = async () => {
    if (!picked || friendLock.current) return;
    const owner = userId;
    friendLock.current = true; setFriendBusy(true);
    try {
      await requestSocialFriend(picked.player_code);
      if (live.current && identity.current === owner) {
        setRequestedFriends(previous => [...previous.filter(code => code !== picked.player_code), picked.player_code].slice(-120));
        toast.show({ variant: 'success', title: 'Friend request sent' });
      }
    } catch (e) { if (live.current && identity.current === owner) toast.show({ variant: 'error', title: 'Request not sent', subtitle: e instanceof Error ? e.message : 'Try again shortly' }); }
    finally { friendLock.current = false; if (live.current) setFriendBusy(false); }
  };
  const panelBg = commandPalette.panel;
  const border = commandPalette.border;

  return (
    <ClockActivityProvider active={active}>
    <CommandCanvas embedded={embedded} scenic={tab!=='map'}>
      <Header3D scenic={embedded&&tab!=='map'} title={tab === 'map' ? 'World Map' : tab === 'reports' ? 'Battle Reports' : tab === 'activity' ? 'Army Activity' : tab === 'operations' ? 'Joint Operations' : sectionTitles[warSection]}
        eyebrow={tab === 'forces' && warSection === 'command' ? 'Military' : account ? `${account.player_code} / WORLD ${tab === 'map' ? mapWorldId : account.world_id}` : 'YOUR LOCAL ESTATE'}
        onBack={!embedded ? onClose : onOpenHub??(tab !== 'forces' || warSection !== 'command' ? backToCommand : undefined)}
        actions={<>
        {embedded && tab === 'forces' && warSection === 'command' && onOpenLegacy && <CommandButton icon={<Archive size={17} color={commandPalette.soft} />} tone="secondary" accessibilityLabel="Offline campaign archive" onPress={onOpenLegacy} />}
        <CommandButton icon={<RefreshCw size={17} color={commandPalette.soft} />} tone="secondary" loading={loading} disabled={busy}
          accessibilityLabel="Refresh world" onPress={() => { void session.refresh(); setBounds(previous => previous ? { ...previous } : previous); }} />
        </>} />
      {embedded && tab !== 'map' && account && <Well style={styles.resourceWell} contentStyle={styles.resources}>
        <Resource label="WAR CREDITS" value={account.credits} icon={<Wallet size={13} color={commandPalette.warn} />} />
        <Resource label="SUPPLIES" value={account.supplies} icon={<Package size={13} color={commandPalette.blue} />} />
        <Resource label="DEPLOYED" value={jobs.filter(j => ['raid', 'duel', 'spy', 'objective'].includes(j.kind)).length} icon={<Swords size={13} color={commandPalette.bad} />} />
      </Well>}
      {!!error && <View style={[styles.banner, { borderColor: border }]}><Caption size={11} ink="warn">{error}</Caption></View>}
      {!!account && !serverReady && <View style={styles.banner}><Caption localize size={11} ink="warn">Military server update required. Reapply supabase/world.sql, then refresh. Your existing army is preserved.</Caption></View>}
      {loading && <View style={styles.loading}><ActivityIndicator color={dark ? '#64D8B3' : '#268566'} size="small" /><Caption localize size={11}>Connecting...</Caption></View>}
      {!account && !loading && <View style={[styles.enroll, { borderColor: border }]}>
        <Caption localize size={12}>{!userId ? 'Your properties stay local. Sign in to join the shared world.'
          : unavailable ? 'Online forces need the world server deployment. Your local empire is unchanged.'
            : 'Start with a protected estate, 3,000 military credits, and a starter garrison. Raids are off.'}</Caption>
        {!userId ? <Btn3D label="Open Profile" material="blue" size="sm" onPress={() => { onClose(); onOpenProfile?.(); }} disabled={!onOpenProfile} />
          : !unavailable && !error && <Btn3D label={busy ? 'Entering...' : 'Enter World'} material="teal" size="sm" disabled={busy} onPress={() => { void session.join(); }} />}
      </View>}
      {tab === 'map' ? <View style={styles.flex} onLayout={e => {
        const next = Math.round(e.nativeEvent.layout.height);
        setMapPaneHeight(previous => previous === next ? previous : next);
      }}>
        {account && <SearchField3D value={query} onChangeText={value=>{setQuery(value);setPlayersOpen(false);}} maxLength={40}
          placeholder="Player name or ID" accessibilityLabel="Search world players" clearLabel="Clear player search" loading={searching} style={{marginHorizontal:10,marginBottom:8}}/>}
        {(results.length > 0 || !!searchError) && <View style={[styles.searchResults, { backgroundColor: panelBg, borderColor: border }]}>
          <ScrollView style={{ maxHeight: Math.min(180, mapPaneHeight * 0.45) }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {results.map(estate => <Pressable key={estate.player_code} style={styles.searchRow} accessibilityRole="button" onPress={() => {
              Keyboard.dismiss(); pick(estate); setDestination({ x: estate.x, y: estate.y, seq: Date.now() }); setQuery('');
            }}><View style={styles.flex}><ValueSm size={12}>{estate.username}</ValueSm><Caption size={10}>{estate.player_code}</Caption></View>
              <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} power"} values={{v1: (format(estate.power))}} /></Caption></Pressable>)}
            {!!searchError && <Caption localize size={11} style={styles.searchRow}>{searchError}</Caption>}
          </ScrollView>
        </View>}
        {playersOpen && account && userId && <View style={[styles.playerBrowser, { backgroundColor: panelBg, borderColor: border }]}>
          <WorldPlayers global key={`${userId}:${account.world_id}`} owner={userId} worldId={account.world_id} active={active && tab === 'map'} offset={serverOffset}
            maxHeight={Math.min(300, mapPaneHeight * 0.48)} onClose={() => setPlayersOpen(false)} onSelect={estate => {
              Keyboard.dismiss(); pick(estate); setDestination({ x: estate.x, y: estate.y, seq: Date.now() });
            }} />
        </View>}
        {!!regionError && <Caption size={10} ink="warn" style={styles.regionNotice}>{regionError}</Caption>}
        {truncated && <Caption localize size={10} style={styles.regionNotice}>Dense district. Zoom in to reveal more estates.</Caption>}
        <WorldMap key={mapWorldId} estates={displayedEstates} selected={picked?.player_code ?? null} home={atHomeWorld ? home : { x: 48,y: 48 }} destination={destination}
          jobs={atHomeWorld ? jobs : []} onSelect={pick} onRegion={onRegion} onHome={returnHome} serverOffset={serverOffset} online={!!account}
          onPlayers={account ? () => { setQuery(''); setPlayersOpen(v => !v); setSelected(null); setVenueSelected(null); setMission(null); } : undefined}
          onVenueSelect={atHomeWorld ? pickVenue : undefined} venueSelected={venueSelected} developments={developments} bookings={venueBookings}
          landmark={alliance.data?.landmark?.world_id === mapWorldId ? alliance.data?.landmark : null}
          onLandmarkSelect={() => setAllianceOpen(true)} />
        {venueSelected && <View testID="map-venue-inspector" style={[styles.inspector, { backgroundColor: panelBg, borderColor: border, maxHeight: Math.min(480, mapPaneHeight * 0.78) }]}>
          <VenuePanel key={venueSelected} id={venueSelected} onClose={() => setVenueSelected(null)} />
        </View>}
        {incoming.length > 0 && <Pressable style={[styles.incoming, { backgroundColor: panelBg, borderColor: border }]} onPress={() => openArmy('forces')} accessibilityRole="button">
          <Swords size={16} color="#D46666" /><ValueSm localize size={11}><GameLocalizedMessage message={"{{v1}} incoming {{v2}}"} values={{v1: (incoming.length), v2: (incoming.length === 1 ? 'mission' : 'missions')}} translateValues={["v2"]} /></ValueSm><ChevronUp size={15} color={ink.muted} />
        </Pressable>}
        {picked && <View testID="map-estate-inspector" style={[styles.inspector, { backgroundColor: panelBg, borderColor: border, maxHeight: mission ? Math.min(560, mapPaneHeight * 0.78) : Math.min(350, mapPaneHeight * 0.55) }]}>
          <ScrollView contentContainerStyle={styles.inspectContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.row}><Svg width={46} height={60} viewBox="-40 -65 80 112" pointerEvents="none"><EstateArt architecture={estateArchitecture(picked.properties)} accent={picked.mine ? '#2EAC85' : picked.friend ? '#448FD0' : '#60969A'} /></Svg>
              <View style={styles.flex}><View style={[styles.row,{flexWrap:'wrap',columnGap:6,rowGap:2}]}><Label localize size={9}>{picked.mine ? 'YOUR EMPIRE' : picked.friend ? 'FRIEND EMPIRE' : 'PLAYER EMPIRE'}</Label><Caption size={10}>{picked.x}:{picked.y}</Caption></View>
              <Value size={16} numberOfLines={2}>{picked.empire_name||picked.username}</Value>{picked.empire_name !== picked.username && <Caption size={11} numberOfLines={1}>{picked.username}</Caption>}
              <Caption localize={picked.mine&&!account} size={10}>{picked.mine && !account ? 'Local empire' : picked.player_code}</Caption></View>
              <IconBtn3D size={32} material="steel" icon={<X size={15} color="#FFFFFF" />} accessibilityLabel="Close estate details" onPress={() => { setSelected(null); setMission(null); }} /></View>
            <EstateEconomy estate={picked} offset={serverOffset} compact />
            <View style={[styles.row,{flexWrap:'wrap'}]}><Caption localize size={11}><GameLocalizedMessage message={"{{v1}} power"} values={{v1: (format(picked.power))}} /></Caption><Caption localize size={11}>{picked.wealth_tier}</Caption>
              <Caption localize size={11} ink={picked.raids ? 'warn' : 'good'}>{picked.raids ? 'Raids enabled' : 'Protected'}</Caption></View>
            <ShieldStatus until={picked.shield_until} offset={serverOffset} />
            <AdvancedOptions key={picked.player_code} compact title="Details">
              <Caption localize size={11}>{WORLD_TERRAIN[worldTerrain(picked.x, picked.y)].name}</Caption>
              {picked.ally&&<Caption localize size={11}>Alliance partner</Caption>}
              <EstateBuildings ids={picked.properties} />
            </AdvancedOptions>
            {picked.mine && account && <Caption localize size={10}>{skylineError || (cosmeticKey === remoteCosmeticKey ? 'Skyline synced / Cosmetic buildings' : 'Skyline sync pending')}</Caption>}
            {picked.mine ? <Btn3D label="Open Army Command" icon={<Shield size={15} color="#FFFFFF" />} size="sm" material="teal" fullWidth
              onPress={() => openArmy('forces')} /> : account && !mission ? <>
              <View style={styles.row}><Btn3D label="Message" icon={<MessageCircle size={14} color="#FFFFFF" />} material="blue" size="sm" style={styles.flex}
                onPress={() => { onClose(); onContact(picked.player_code); }} />
                <Btn3D label={picked.friend ? 'Friends' : requestedFriends.includes(picked.player_code) ? 'Requested' : 'Add friend'} icon={<UserPlus size={14} color="#FFFFFF" />} material="teal" size="sm" style={styles.flex}
                  disabled={friendBusy || picked.friend || requestedFriends.includes(picked.player_code)} onPress={() => { void addFriend(); }} /></View>
              {targetDeployed && <Caption localize size={10}>A mission to this estate is already active.</Caption>}
              {picked.world_id !== account.world_id ? <Caption localize size={11}>Visiting another world. Military missions stay in your home world.</Caption> : <>
              <Btn3D label="Scout" icon={<Eye size={14} color="#FFFFFF" />} material="gold" size="sm" fullWidth disabled={busy || !serverReady || picked.ally || deploymentFull || targetDeployed || account.troops.spy === 0} onPress={() => beginMission('spy')} />
              <View style={styles.row}>
                <Btn3D label="Challenge" icon={<Flag size={14} color="#FFFFFF" />} material="blue" size="sm" style={styles.flex} disabled={busy || !serverReady || deploymentFull || targetDeployed || !picked.duels} onPress={() => beginMission('duel')} />
                <RaidAction account={account} target={picked} power={ownEstate.power} offset={serverOffset}
                  disabled={busy || !serverReady || deploymentFull || targetDeployed} onPress={() => beginMission('raid')} /></View></>}
            </> : account && mission && <>
              <View style={styles.row}><ValueSm localize size={13}>{mission === 'spy' ? 'Reconnaissance' : mission === 'duel' ? 'Friendly challenge' : 'Raid formation'}</ValueSm>
                <Pressable onPress={() => setMission(null)} accessibilityLabel="Cancel mission preparation" accessibilityRole="button" style={styles.smallIcon}><X size={17} color={ink.muted} /></Pressable></View>
              {(mission === 'spy' ? ['spy'] as const : ['infantry', 'armor', 'artillery'] as const).map(unit => <View style={styles.row} key={unit}>
                <View style={styles.flex}><ValueSm localize size={12}>{WORLD_UNIT_RULES[unit].name}</ValueSm><Caption localize size={10}><GameLocalizedMessage message={"{{v1}} available"} values={{v1: (format(account.troops[unit]))}} /></Caption></View>
                <WorldQuantity value={army[unit]} max={Math.min(account.troops[unit], Math.max(0, 250 - worldArmyCount(army) + army[unit]))} onChange={n => setArmy(current => ({ ...current, [unit]: n }))} />
              </View>)}
              {account && mission !== 'spy' && <WorldFormationPresets owner={account.player_code} army={army} available={account.troops} onLoad={setArmy} />}
              {mission !== 'spy' && <><Tabs3D tabs={Object.entries(WORLD_STANCES).map(([key, rule]) => ({ key, label: rule.label }))} active={stance} onChange={key => setStance(key as WorldStance)} material="red" />
                <Caption localize size={10}><GameLocalizedMessage2 message={"Attack x{{v1}} / Casualties x{{v2}} / Carry x{{v3}}"} values={{v1: (quote?.multiplier.toFixed(2)), v2: (WORLD_STANCES[stance].casualties.toFixed(2)), v3: (WORLD_STANCES[stance].haul.toFixed(2))}} /></Caption>
                <Caption localize size={10}><GameLocalizedMessage message={"{{v1}} estimated attack with terrain, before unit counters / Enemy garrison is private"} values={{v1: (format(quote?.power ?? 0))}} /></Caption>
                {quote && <Caption localize size={10}><GameLocalizedMessage message={"{{v1}}: infantry x{{v2}}, armor x{{v3}}, artillery x{{v4}} / Defender cover x{{v5}}"} values={{v1: (WORLD_TERRAIN[quote.terrain].name), v2: (WORLD_TERRAIN[quote.terrain].infantry.toFixed(2)), v3: (WORLD_TERRAIN[quote.terrain].armor.toFixed(2)), v4: (WORLD_TERRAIN[quote.terrain].artillery.toFixed(2)), v5: (WORLD_TERRAIN[quote.terrain].defense.toFixed(2))}} translateValues={["v1"]} /></Caption>}</>}
              <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} troops / {{v2}} each way"} values={{v1: (worldArmyCount(army)), v2: (timeText(quote?.seconds ?? 0))}} /></Caption>
              {mission !== 'spy' && intel && quote && <IntelForecast report={intel} army={army} multiplier={quote.multiplier} offset={serverOffset} terrain={quote.terrain} />}
              <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} credits + {{v2}} supplies{{v3}}"} values={{v1: (quote?.credits), v2: (quote?.supplies), v3: (mission === 'duel' ? ' / No battle losses' : '')}} /></Caption>
              <Caption localize size={10}><GameLocalizedMessage message={"{{v1}} troops remain at home"} values={{v1: (worldArmyCount(quote?.remaining ?? emptyWorldArmy()))}} /></Caption>
              {!!reserveIssue(account, army) && <Caption localize size={10} ink="warn">{reserveIssue(account, army)}</Caption>}
              {quote && (account.credits < quote.credits || account.supplies < quote.supplies) && <Caption localize size={10} ink="warn">Insufficient military funding or supplies.</Caption>}
              <Btn3D label={busy ? 'Sending...' : 'Dispatch'} material={mission === 'raid' ? 'red' : 'teal'} size="sm" fullWidth
                disabled={busy || !serverReady || !!reserveIssue(account, army) || deploymentFull || !quote || account.credits < quote.credits || account.supplies < quote.supplies || WORLD_UNITS.some(u => army[u] > account.troops[u]) || worldArmyCount(army) < 1 || worldArmyCount(army) > 250} onPress={sendMission} />
            </>}
          </ScrollView>
        </View>}
      </View> : tab === 'forces' ? account ? <WorldWarRoom account={account} jobs={jobs} incoming={incoming} journal={snapshot?.journal ?? []}
        busy={busy || !serverReady} offset={serverOffset} initialSection={warSection} routeSeq={routeSeq} onSectionChange={setWarSection} onAction={perform}
        onMap={() => setTab('map')} onReports={() => setTab('reports')} onOperations={() => setTab('operations')} unreadReports={unread} onEngagement={raids => setConfirmation({
          title: raids ? 'Enable contested play?' : 'Leave contested play?',
          detail: raids ? 'This ends your starter shield and commits your estate to raids for at least 24 hours. Each raid extends that commitment. Troops and military credits can be lost. Your business wallet and properties remain protected.'
            : 'You can leave after the commitment ends and all raid missions return.', action: 'settings', payload: { raids, duels: account.duels },
        })} /> : <Empty title="No online garrison" detail={userId ? 'Enter the world to establish your verified military.' : 'Sign in to train troops in the shared world.'} />
        : tab === 'operations' ? account ? <WorldOperations account={account} refreshWorld={session.refresh} /> : <Empty title="No online garrison" detail="Enter the World to access joint operations." />
        : <FlatList key={tab} data={tab === 'activity' ? activityReports : battleReports} keyExtractor={r => r.id} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        initialNumToRender={6} maxToRenderPerBatch={6} windowSize={5}
        renderItem={({ item }) => <ReportRow report={item} offset={serverOffset} />}
        ListHeaderComponent={<View style={styles.section}>
          <Tabs3D tabs={[{key:'reports',label:'Battles',badge:unread||undefined},{key:'activity',label:'Army Activity',badge:unreadActivity||undefined}]} active={tab} onChange={key=>setTab(key as Tab)} material="teal" />
          <CommandTitle localize size={18}>{tab === 'activity' ? 'Army Activity' : 'Battle Reports'}</CommandTitle>
          <CommandCaption localize size={12}>{tab === 'activity' ? 'Training, recovery & upgrades' : 'Raids, defenses & reconnaissance'}</CommandCaption>
          {tab === 'reports' && account && <CommandCaption size={12}>{`${account.wins} raid wins / ${account.losses} raid losses`}</CommandCaption>}
        </View>}
        ListEmptyComponent={<Empty title={tab === 'activity' ? 'No activity reports yet' : 'No battle reports yet'} detail={tab === 'activity' ? 'Completed training, healing and facility upgrades appear here.' : 'Raids, defenses, reconnaissance, exercises and joint operations appear here.'} />} />}
      {confirmation && <View style={styles.confirmLayer}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => { if (!busy) setConfirmation(null); }} accessibilityLabel="Dismiss confirmation" accessibilityRole="button" />
        <Well contentStyle={styles.confirmBox} style={styles.confirmWidth}>
          <Value localize size={18}>{confirmation.title}</Value><Caption localize size={12}>{confirmation.detail}</Caption>
          <View style={styles.row}><Btn3D label="Cancel" size="sm" material="steel" style={styles.flex} disabled={busy} onPress={() => setConfirmation(null)} />
            <Btn3D label={busy ? 'Confirming...' : 'Confirm'} icon={<Check size={15} color="#FFFFFF" />} size="sm" material="red" style={styles.flex} disabled={busy}
              onPress={() => { void perform(confirmation.action, confirmation.payload, confirmation.action === 'raid' ? 'Raid dispatched' : 'Engagement settings updated'); }} /></View>
          {!!error && <Caption size={11} ink="warn">{error}</Caption>}
        </Well>
      </View>}
      {allianceOpen && account && <Modal3D visible title="Alliance legacy" scrollable maxWidth={560} onClose={() => setAllianceOpen(false)}>
        <AllianceProjectPanel account={account} role={alliance.data?.role} refreshWorld={session.refresh}
          onObjectives={() => { setAllianceOpen(false); openArmy('operations'); }} />
      </Modal3D>}
      <ToastPortal />
    </CommandCanvas>
    </ClockActivityProvider>
  );
});

function CommandCanvas({ embedded, children,scenic=false }: { embedded: boolean; children: React.ReactNode;scenic?:boolean }) {
  if(embedded&&scenic)return <DistrictScreen district="Army" title="Army Command" hideHeader>{children}</DistrictScreen>;
  return embedded ? <SafeAreaView style={styles.flex} edges={['top']}>{children}</SafeAreaView>
    : <Screen3D edges={['top', 'bottom']} vignette={false}>{children}</Screen3D>;
}

function IntelForecast({ report, army, multiplier, offset, terrain }: { report: WorldReport; army: WorldArmy; multiplier: number; offset: number; terrain: WorldTerrain }) {
  const now = useScreenNow(5_000) + offset;
  const freshness = intelFreshness(report, now);
  const bounds = intelligenceBounds(report, now);
  if (!bounds) return null;
  const defense = report.defense_multiplier ?? (1 + (report.fort_level ?? 1) * 0.08);
  const best = combatEstimate(army, bounds.low, multiplier, defense, terrain);
  const worst = combatEstimate(army, bounds.high, multiplier, defense, terrain);
  // Mix conservative endpoints: counter bonuses also vary with the hidden roster.
  const lowRatio = Math.min(best.attackPower, worst.attackPower) / Math.max(1, best.defensePower, worst.defensePower);
  const highRatio = Math.max(best.attackPower, worst.attackPower) / Math.max(1, Math.min(best.defensePower, worst.defensePower));
  return <View style={styles.reportDetails}>
    <Label localize size={9}>SCOUTED GARRISON / ESTIMATE ONLY</Label>
    <ValueSm localize size={12} ink={lowRatio > 1 ? 'good' : 'warn'}><GameLocalizedMessage message={"{{v1}} / Strength x{{v2}} to x{{v3}}"} values={{v1: (lowRatio > 1 ? 'Attack favored across observed range' : highRatio <= 1 ? 'Defense favored across observed range' : 'Contested outcome'), v2: (lowRatio.toFixed(2)), v3: (highRatio.toFixed(2))}} translateValues={["v1"]} /></ValueSm>
    <Caption localize size={10}><GameLocalizedMessage message={"Estimated defense {{v1}} to {{v2}}. Bands widen as intelligence ages; they are not a guarantee."} values={{v1: (best.defensePower), v2: (worst.defensePower)}} /></Caption>
    <Caption localize size={10}>Recorded intel / Garrison and defenses can change before arrival</Caption>
    <Caption localize size={10} ink={freshness.label === 'Fresh' ? 'good' : 'warn'}><GameLocalizedMessage message={"{{v1}} / {{v2}}s old / {{v3}}"} values={{v1: (freshness.label), v2: (freshness.age ?? 0), v3: (freshness.confidence)}} /></Caption>
  </View>;
}

function Resource({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return <View style={styles.flex}><CommandLabel size={9}>{label}</CommandLabel><View style={styles.resourceValue}>{icon}<CommandValue size={15} numberOfLines={1} adjustsFontSizeToFit>{format(value)}</CommandValue></View></View>;
}
function Empty({ title, detail }: { title: string; detail: string }) {
  const palette = useCommandPalette();
  return <View style={styles.empty}><Shield size={32} color={palette.muted} /><CommandTitle localize size={17}>{title}</CommandTitle><CommandCaption localize size={12} style={styles.center}>{detail}</CommandCaption></View>;
}
const ReportRow = memo(function ReportRow({ report, offset }: { report: WorldReport; offset: number }) {
  const [expanded, setExpanded] = useState(false);
  const ink = useCommandPalette();
  return <CommandPanel style={styles.report}>
    <Pressable style={styles.row} onPress={() => setExpanded(value => !value)} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={report.title}>
      {glyph(report.kind, report.outcome === 'defeat' || report.outcome === 'detected' ? ink.bad : ink.good)}
      <View style={styles.flex}><CommandValue size={13}>{report.title}</CommandValue><CommandCaption size={10}>{new Date(report.created_at).toLocaleString()}</CommandCaption></View>
      {expanded ? <ChevronUp size={16} color={ink.muted} /> : <ChevronDown size={16} color={ink.muted} />}
    </Pressable>
    {expanded && <View style={styles.reportDetails}>
      <BattleDebrief report={report} />
      <CommandCaption size={12}>{report.detail}</CommandCaption>
      {!!report.loot && <CommandValue size={12} ink={report.loot > 0 ? 'good' : 'bad'}>{report.loot > 0 ? '+' : '-'}{format(Math.abs(report.loot))} military credits{report.loot_pending ? ' / In transit' : ''}</CommandValue>}
      {report.paid_credits != null && <CommandCaption size={11}>Operation cost: {format(report.paid_credits)} credits{report.paid_supplies ? ` + ${report.paid_supplies} supplies` : ''}</CommandCaption>}
      {!!report.power_gain && <CommandValue size={12} ink="good">+{format(report.power_gain)} ready power</CommandValue>}
      {report.attack_power != null && <CommandCaption size={11}>{report.kind === 'objective' ? 'Committed support' : 'Attack'} {report.attack_power} / {report.kind === 'objective' ? 'Required' : 'Defense'} {report.defense_power}{report.combat_version ? ` / Combat v${report.combat_version}` : ''}</CommandCaption>}
      {report.attack_base != null && <CommandCaption size={11}>Attacking formation {report.attack_base} + counters {(report.attack_counter ?? 0).toFixed(1)} / Defender {report.defense_base} + counters {(report.defense_counter ?? 0).toFixed(1)}</CommandCaption>}
      {report.paid_credits == null && !!report.paid_supplies && <CommandCaption size={11}>Operation supplies: {report.paid_supplies}</CommandCaption>}
      {report.army && worldArmyCount(report.army) > 0 && <CommandCaption size={11}>{report.kind === 'train' || report.kind === 'heal' ? 'Ready' : 'Casualties'}: {WORLD_UNITS.filter(u => report.army![u] > 0).map(u => `${report.army![u]} ${WORLD_UNIT_RULES[u].name}`).join(', ')}</CommandCaption>}
      {report.wounded && worldArmyCount(report.wounded) > 0 && <CommandCaption size={11}>Admitted to recovery: {worldArmyCount(report.wounded)}</CommandCaption>}
      {report.killed && <CommandCaption size={11} ink="bad">Permanent losses: {worldArmyCount(report.killed)}</CommandCaption>}
      {report.enemy_killed && <CommandCaption size={11}>Enemy permanent losses: {worldArmyCount(report.enemy_killed)}</CommandCaption>}
      {report.returned_at && <CommandCaption size={11} ink="good">Return complete / {worldArmyCount(report.returned_army ?? emptyWorldArmy())} troops returned</CommandCaption>}
      {report.attack_multiplier != null && <CommandCaption size={11}>{report.kind === 'objective' ? `Contribution x${report.attack_multiplier.toFixed(2)}` : `Attack x${report.attack_multiplier.toFixed(2)} / Defense x${(report.defense_multiplier ?? 1).toFixed(2)}`}{report.stance ? ` / ${report.stance}` : ''}</CommandCaption>}
      {(report.enemy_army || report.enemy_army_min) && report.expires_at && <IntelReport report={report} offset={offset} />}
      {!!report.target_code && <CommandCaption size={10}>{report.target_code}</CommandCaption>}
    </View>}
  </CommandPanel>;
});
function IntelReport({ report, offset }: { report: WorldReport; offset: number }) {
  const now = useScreenNow(5_000) + offset;
  const freshness = intelFreshness(report, now);
  const left = Math.max(0, (Date.parse(report.expires_at!) - now) / 1000);
  const bounds = intelligenceBounds(report, now);
  return <View style={styles.reportDetails}>
    <CommandCaption size={11}>{freshness.label} observation{freshness.age !== null ? ` / ${timeText(freshness.age)} old` : ''}</CommandCaption>
    <CommandCaption size={10}>{freshness.confidence}</CommandCaption>
    <CommandValue size={12} ink={left ? 'good' : 'warn'}>{left ? `Intel valid for ${timeText(left)}` : 'Intel expired'}</CommandValue>
    {bounds && <><CommandCaption size={11}>{WORLD_UNITS.map(u => `${bounds.low[u]}-${bounds.high[u]} ${WORLD_UNIT_RULES[u].name}`).join(' / ')}</CommandCaption>
      <CommandCaption size={11}>Observed war chest: {format(report.enemy_credits_min ?? report.enemy_credits ?? 0)}-{format(report.enemy_credits_max ?? report.enemy_credits ?? 0)} / Fortification: {report.fort_level}</CommandCaption>
      {report.defense_posture && <CommandCaption size={11}>{report.defense_posture} / Home defense x{(report.defense_multiplier ?? 1).toFixed(2)}</CommandCaption>}</>}
  </View>;
}
function ShieldStatus({ until, offset }: { until: string; offset: number }) {
  const now = useScreenNow(10_000) + offset;
  const left = Math.max(0, (Date.parse(until) - now) / 1000);
  if (!left) return null;
  return <View style={styles.row}><Shield size={14} color="#2EAC85" /><Caption localize size={11} ink="good"><GameLocalizedMessage message={"Shield: {{v1}}"} values={{v1: (timeText(left))}} /></Caption></View>;
}
function RaidAction({ account, target, power, offset, disabled, onPress }: {
  account: WorldAccount; target: WorldEstate; power: number; offset: number; disabled: boolean; onPress: () => void;
}) {
  const now = useScreenNow(10_000) + offset;
  const shielded = Date.parse(account.shield_until) > now || Date.parse(target.shield_until) > now;
  const bracket = Math.max(power, target.power) <= Math.max(100, Math.min(power, target.power) * 2);
  return <Btn3D label={shielded ? 'Shielded' : !bracket ? 'Mismatch' : 'Raid'} icon={<Swords size={14} color="#FFFFFF" />}
    accessibilityLabel={shielded ? 'Raid unavailable: active shield' : !bracket ? 'Raid unavailable: power bracket mismatch' : 'Prepare raid'}
    material="red" size="sm" style={styles.flex} disabled={disabled || target.ally || shielded || !bracket || !account.raids || !target.raids} onPress={onPress} />;
}
function EstateBuildings({ ids }: { ids: string[] }) {
  const catalog = useMemo(() => ids.map(id => PROPERTY_CATALOG.find(p => p.id === id)).filter(p => p != null), [ids]);
  if (!catalog.length) return <Caption localize size={10}>Headquarters estate</Caption>;
  return <View style={styles.buildings}>{catalog.map(property => <View key={property.id} style={styles.building}>
    <Image source={property.image} style={styles.buildingImage} resizeMode="contain" /><Caption localize size={9} numberOfLines={2} style={styles.center}>{property.name}</Caption>
  </View>)}</View>;
}
const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, resourceWell: { marginHorizontal: 14 }, resources: { flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 10, gap: 12 },
  resourceValue: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 4 },
  banner: { paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  loading: { padding: 10, flexDirection: 'row', justifyContent: 'center', gap: 8 }, enroll: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, borderBottomWidth: 1 },
  search: { marginHorizontal: 12, marginBottom: 8, paddingHorizontal: 10, minHeight: 42, borderWidth: 1, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, height: 40, fontSize: 13, paddingVertical: 0 }, smallIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  searchResults: { position: 'absolute', top: 48, left: 12, right: 12, zIndex: 10, borderWidth: 1, borderRadius: 6 }, searchRow: { paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  playerBrowser: { position: 'absolute', top: 52, left: 12, right: 12, maxWidth: 420, zIndex: 12, borderWidth: 1, borderRadius: 8 },
  regionNotice: { paddingHorizontal: 14, paddingBottom: 5 }, inspector: { position: 'absolute', bottom: 12, left: 12, right: 12, maxWidth: 480, borderWidth: 1,borderBottomWidth:3, borderRadius: 8,shadowColor:'#102B22',shadowOffset:{width:0,height:4},shadowOpacity:.24,shadowRadius:6,elevation:8 }, inspectContent: { padding: 12, gap: 10 },
  content: { padding: 14, paddingBottom: 24, gap: 10 }, section: { paddingVertical: 8, gap: 10 }, empty: { paddingVertical: 40, alignItems: 'center', gap: 10 }, center: { textAlign: 'center' },
  report: { marginBottom: 2 }, reportDetails: { gap: 7 },
  buildings: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, building: { width: 68, alignItems: 'center', gap: 3 }, buildingImage: { width: 40, height: 40 },
  incoming: { padding: 10, borderTopWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  confirmLayer: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(9,18,14,0.7)', justifyContent: 'center', padding: 18 },
  confirmWidth: { width: '100%', maxWidth: 440, alignSelf: 'center' }, confirmBox: { padding: 18, gap: 16 },
});
