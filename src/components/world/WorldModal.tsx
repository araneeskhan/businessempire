import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MarchPill, useMarchCount } from '../army/MarchesPanel';
import { MapChatDock, MAP_DOCK_HEIGHT, type DockAction } from '../chat/MapChatDock';
import { ChatWindow } from '../chat/ChatWindow';
import { IllustratedEmblem } from '../ui3d/IllustratedEmblem';
import { ActivityIndicator, AppState, BackHandler, FlatList, Image, Keyboard, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { GameModal as Modal } from "../GameModal";
import { SafeAreaView } from 'react-native-safe-area-context';
import { DistrictScreen } from '../town/DistrictScreen';
import { AdvancedOptions } from '../AdvancedOptions';
import {SearchField3D} from '../ui3d/SearchField3D';
import { ArrowLeft, Check, ChevronDown, Clock3, ChevronUp, Crosshair, Eye, Flag, HeartPulse, MessageCircle, Package, RefreshCw, Search, Shield, Swords, UserPlus, Wallet, X } from 'lucide-react-native';
import { Screen3D, Header3D, Btn3D, IconBtn3D, Tabs3D, Well, Caption, Label, Value, ValueSm, Modal3D, SurfaceProvider, T3D } from '../ui3d';
import { ToastPortal } from '../ui/Toast';
import { useToast } from '../ui';
import { WorldFormationPresets } from './WorldFormationPresets';
import { WORLD_GENERALS, planMissionGeneral, suggestedRaidArmy, type MissionGeneral } from '../../data/worldGenerals';
import { FieldItemIcon, FieldLootPreview } from './FieldLootPreview';
import { FieldResupply } from './FieldResupply';
import { WorldFormationEditor } from './WorldFormationEditor';
import { MissionGeneralPicker } from './MissionGeneralPicker';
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
import { armyReportGroup, latestArmyReportTime, reportIsUnread } from '../../data/armyReports';
import { ARMY_ITEMS, armyItemEntries, type ArmyItem } from '../../data/armyExpedition';
import { emptyWorldArmy, parseWorldCoords, WORLD_ALL_UNITS, WORLD_CAMPAIGN_UNITS, WORLD_UNIT_RULES, worldArmyCount, worldUnitCount,
  type WorldAccount, type WorldAction, type WorldArmy, type WorldBounds, type WorldEstate, type WorldJob, type WorldReport, type WorldStance, type WorldUnit } from '../../data/world';
import { affordableMarchSuggestion, combatEstimate, deploymentSlots, marchFormationIssue, missionQuote, WORLD_MILITARY_VERSION, WORLD_STANCES } from '../../data/worldMilitary';
import { raidBlockReason, RAID_OPT_IN_REQUIRED } from '../../data/worldRaidEligibility';
import { intelligenceBounds, latestIntelligence, marchableArmy, reserveIssue, worldTerrain, WORLD_TERRAIN, type WorldTerrain } from '../../data/worldTactics';
import { WorldMap } from './WorldMap';
import { WorldWarRoom, WorldOperation, militaryTime as timeText, type WarRoomSection } from './WorldWarRoom';
import type { ArmyCommandTab } from '../../lib/armyNavigation';
import { useArmyNavigation } from '../../hooks/useArmyNavigation';
import { BattleDebrief } from './BattleDebrief';
import { intelFreshness } from '../../data/battleDebrief';
import { useAllianceProjects } from '../../hooks/useAllianceProjects';
import { AllianceProjectPanel } from './AllianceProjectPanel';
import { WorldPlayers } from './WorldPlayers';
import { EstateArt } from './EstateArt';
import { EstateEconomy } from './EstateEconomy';
import { MineDispatch, type ExpeditionDraft } from '../army/ArmyExpeditions';
import { SupplyConvoy } from './SupplyConvoy';
import { SUPPORT_RULES } from '../../data/worldConvoys';
import type { SilverMine } from '../../data/armyExpedition';
import { estateArchitecture } from '../../data/worldMap';
import Svg from 'react-native-svg';
import { CommandButton, CommandCaption, CommandLabel, CommandPanel, CommandTitle, CommandValue, useCommandPalette } from './CommandUI';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";
import {t,useLanguage} from '../../i18n';
import { userMessage } from '../../lib/userMessage';



type Tab = ArmyCommandTab;
type MissionKind = 'raid' | 'duel' | 'spy';
type Confirmation =
  | { title: string; detail: string; action: 'settings'; payload: { raids: boolean; duels: boolean } }
  | { title: string; detail: string; action: 'raid'; payload: { target_code: string; army: WorldArmy; stance: WorldStance; general_id?: MissionGeneral };
    credits: number; supplies: number; seconds: number; multiplier: number; general: MissionGeneral };
const EMPTY_JOBS: WorldJob[] = [];
const EMPTY_REPORTS: WorldReport[] = [];
const NEUTRAL_CENTER = { x: 48, y: 48 };
const sameBounds = (a: WorldBounds | null, b: WorldBounds) => !!a && a.min_x === b.min_x && a.min_y === b.min_y && a.max_x === b.max_x && a.max_y === b.max_y;
const sectionTitles: Record<WarRoomSection, string> = { command: 'Army Command', training: 'Barracks', medical: 'Field Hospital',
  development: 'Facilities & Research', treasury: 'Military Treasury', inventory: 'Inventory', mines: 'Expeditions',generals:'Generals' };
const format = (n: number) => Math.max(0, Math.round(n)).toLocaleString();
const glyph = (kind: string, color: string, size = 17) => kind === 'spy' ? <Eye color={color} size={size} />
  : kind === 'transport' ? <Package color={color} size={size} /> : kind === 'train' ? <Flag color={color} size={size} /> : kind === 'heal' ? <HeartPulse color={color} size={size} />
    : kind === 'upgrade' ? <Crosshair color={color} size={size} /> : <Swords color={color} size={size} />;

interface WorldCommandProps {
  initialResources?: boolean;
  initialLootItem?: ArmyItem;
  onClose: () => void; onContact: (code: string) => void; onOpenProfile?: () => void; initialTab?: Tab;
  initialPlayerCode?: string; initialWarSection?: WarRoomSection; routeSeq?: number; embedded?: boolean;
  onOpenArmy?: (tab: Tab, section?: WarRoomSection) => void;
  onOpenHub?: () => void;
  onCampaign?: () => void;
  modalBack?: React.RefObject<(() => boolean) | null>;
}
export const WorldModal = memo(function WorldModal(props: WorldCommandProps) {
  const { initialTab, initialWarSection, onClose } = props;
  const navigateArmy = useArmyNavigation();
  const openArmy = props.onOpenArmy ?? navigateArmy;
  const redirected = useRef(false);
  const modalBack = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    if (!redirected.current && initialTab && initialTab !== 'map') {
      redirected.current = true; onClose(); openArmy(initialTab, initialWarSection);
    }
  }, [initialTab, initialWarSection, onClose, openArmy]);
  if (props.initialTab && props.initialTab !== 'map') return null;
  return <Modal visible animationType="slide" statusBarTranslucent onRequestClose={() => { if (!modalBack.current?.()) onClose(); }}><WorldCommand {...props} modalBack={modalBack} onOpenArmy={openArmy} /></Modal>;
});
export const WorldCommand = memo(function WorldCommand({ onClose, onContact, onOpenProfile, initialTab = 'map',
  initialPlayerCode = '', initialResources = false, initialLootItem, initialWarSection = 'command', routeSeq = 0, embedded = false, onOpenArmy, onOpenHub, onCampaign, modalBack }: WorldCommandProps) {
  const language=useLanguage(),session = useWorldSession();
  const refreshSession = session.refresh;
  const focused = useIsFocused();
  const { snapshot, busy, loading, userId, unavailable, error, serverOffset } = session;
  const account = snapshot?.account ?? null;
  const jobs = snapshot?.jobs ?? EMPTY_JOBS;
  const reports = snapshot?.reports ?? EMPTY_REPORTS;
  const incoming = snapshot?.incoming ?? EMPTY_JOBS;
  const dark = useSkinThemeName() === 'dark';
  const ink = inkFor(dark ? 'dark' : 'light');
  const commandPalette = useCommandPalette();
  const toast = useToast();
  const { height } = useWindowDimensions();
  const cosmeticKey = useGameStore(s => Object.keys(s.ownedProperties).filter(id => s.ownedProperties[id].count > 0).sort().slice(0, 6).join(','));
  const empireName = useGameStore(s => s.empireNamee);
  const localPower = useGameStore(s => s.armyPower());
  const [mineSelected, setMineSelected] = useState<SilverMine | null>(null);
  const expeditionDraft = useRef<{ siteId: string; order: ExpeditionDraft } | undefined>(undefined);
  const [playersOpen, setPlayersOpen] = useState(false);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [allianceOpen, setAllianceOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const alliance = useAllianceProjects(tab === 'map' && !!account);
  const [warSection, setWarSection] = useState<WarRoomSection>(initialWarSection);
  const recentMine = useRef<SilverMine | null>(null);
  const [facilityOrigin, setFacilityOrigin] = useState<'map' | 'activity' | 'reports' | null>(null);
  const [expandedReport, setExpandedReport] = useState<string | null>(null);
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
  const [searchOpen, setSearchOpen] = useState(false);
  const [toolbarHeight, setToolbarHeight] = useState(44);
  const closeSearch = useCallback(() => { Keyboard.dismiss(); setQuery(''); setSearchOpen(false); }, []);
  const [results, setResults] = useState<WorldEstate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [planner, setMission] = useState<MissionKind | 'transport' | 'reinforce' | null>(null);
  const supportMission = planner === 'transport' || planner === 'reinforce';
  const mission = planner === 'transport' || planner === 'reinforce' ? null : planner;
  const [army, setArmy] = useState<WorldArmy>(emptyWorldArmy);
  const [stance, setStance] = useState<WorldStance>('balanced');
  const [generalChoice, setGeneralChoice] = useState<MissionGeneral>(undefined);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [friendBusy, setFriendBusy] = useState(false);
  const [requestedFriends, setRequestedFriends] = useState<string[]>([]);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const active = focused && foreground;
  const [skylineError, setSkylineError] = useState('');
  const regionTicket = useRef(0);
  const searchTicket = useRef(0);
  const coords = useMemo(() => parseWorldCoords(query), [query]);
  const live = useRef(true);
  const identity = useRef(userId); identity.current = userId;
  const friendLock = useRef(false);
  const visitRequested = useRef('');
  const readThrough = useWorldInbox(s => s.userId === userId ? s.readThrough : '');
  const marchCount = useMarchCount().total;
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

  useEffect(() => { setTab(initialTab); setExpandedReport(null); setFacilityOrigin(null); setMission(null); setConfirmation(null); setMineSelected(null); setPlayersOpen(false); setSearchOpen(false); }, [initialTab, routeSeq]);
  useEffect(() => { setWarSection(initialWarSection); }, [initialWarSection, routeSeq]);
  useEffect(() => { if (initialPlayerCode) setQuery(initialPlayerCode); }, [initialPlayerCode, routeSeq]);
  const openArmy = (next: Tab, section: WarRoomSection = 'command') => {
    if (onOpenArmy) { onClose(); onOpenArmy(next, section); }
    else { setTab(next); setWarSection(section); }
  };
  const [recruitUnit, setRecruitUnit] = useState<WorldUnit>();
  const visitFacility = useCallback((section: WarRoomSection, unit?: WorldUnit) => {
    setRecruitUnit(unit);
    recentMine.current = tab === 'map' ? mineSelected : null;
    setFacilityOrigin(tab === 'activity' || tab === 'reports' ? tab : 'map');
    setWarSection(section); setTab('forces');
  }, [mineSelected, tab]);
  const [lootFinder, setLootFinder] = useState<{ item?: ArmyItem } | null>(null);
  const openLootFinder = (item?: ArmyItem) => {
    setLootFinder({ item });
    setViewWorldId(account?.world_id ?? null);
    setSelected(null);
    setMission(null);
    setMineSelected(null);
    setFacilityOrigin(null);
    setTab('map');
  };
  const openExpeditions = useCallback(() => visitFacility('mines'), [visitFacility]);
  const closePlayers = useCallback(() => setPlayersOpen(false), []);
  const resumeMap = useCallback(() => {
    setFacilityOrigin(null); setTab('map');
    const site = facilityOrigin === 'map' && recentMine.current
      ? (snapshot?.expedition_sites ?? snapshot?.silver_mines)?.find(row => row.id === recentMine.current?.id) ?? recentMine.current
      : mineSelected;
    recentMine.current = null;
    setMineSelected(site);
    const point = site ?? selected;
    if (point) setDestination({ x: point.x, y: point.y, seq: Date.now() });
  }, [mineSelected, selected, facilityOrigin, snapshot?.expedition_sites, snapshot?.silver_mines]);
  const dismissLayer = useCallback(() => {
    if (confirmation) { if (!busy) setConfirmation(null); return true; }
    if (facilityOrigin && (tab === 'forces' || tab === 'operations' || tab === 'alliance')) {
      if (facilityOrigin === 'map') resumeMap();
      else { setTab(facilityOrigin); setFacilityOrigin(null); }
      return true;
    }
    if (tab !== 'map') return false;
    if (mineSelected) setMineSelected(null);
    else if (allianceOpen) setAllianceOpen(false);
    else if (playersOpen) setPlayersOpen(false);
    else if (searchOpen) closeSearch();
    else if (planner) setMission(null);
    else if (selected) setSelected(null);
    else return false;
    return true;
  }, [busy, confirmation, facilityOrigin, tab, resumeMap, mineSelected, allianceOpen, playersOpen, searchOpen, closeSearch, planner, selected]);
  useEffect(() => {
    if (modalBack) {
      modalBack.current = dismissLayer;
      return () => { modalBack.current = null; };
    }
    if (focused && embedded) {
      const sub = BackHandler.addEventListener('hardwareBackPress', dismissLayer);
      return () => sub.remove();
    }
  }, [dismissLayer, modalBack, focused, embedded]);
  const backToCommand = () => { setTab('forces'); setWarSection('command'); };

  useEffect(() => {
    live.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { live.current = false; regionTicket.current++; searchTicket.current++; };
  }, []);
  useEffect(() => {
    setExpandedReport(null); setFacilityOrigin(null); setEstates([]); setViewWorldId(null); setSelected(null); setMission(null); setResults([]); setConfirmation(null); setPlayersOpen(false);
    setMineSelected(null); setSearchOpen(false);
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
  const writtenReportTime = tab === 'reports' || tab === 'activity'
    ? latestArmyReportTime(reports, tab === 'reports' ? 'battle' : 'activity') : '';
  useEffect(() => {
    if (userId && active && writtenReportTime) readWorldReports(userId, writtenReportTime, tab === 'reports' ? 'battle' : 'activity');
  }, [tab, userId, writtenReportTime, active]);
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
  const regionRefreshWindow = Math.floor((Date.parse(snapshot?.server_now ?? '') || 0) / 30_000);
  const onRegion = useCallback((next: WorldBounds) => setBounds(previous => sameBounds(previous, next) ? previous : next), []);
  useEffect(() => {
    if (!accountCode || !bounds || tab !== 'map' || !active) return;
    const ticket = ++regionTicket.current;
    const timer = setTimeout(() => {
      readAtlasRegion(mapWorldId, bounds).then(region => {
        if (ticket !== regionTicket.current) return;
        setEstates(region.estates); setTruncated(region.truncated); setRegionError('');
        setSelected(current => current && !current.mine ? region.estates.find(e => e.player_code === current.player_code) ?? current : current);
      }).catch(e => { if (ticket === regionTicket.current) setRegionError(userMessage(e, 'Region unavailable')); });
    }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Invalidate the latest async generation/current engine on cleanup, not the value captured at mount.
    return () => { clearTimeout(timer); regionTicket.current++; };
  }, [accountCode, accountWorld, mapWorldId, bounds, tab, active, regionRefreshWindow]);
  useEffect(() => {
    const ticket = ++searchTicket.current;
    if (!accountCode || !active || tab !== 'map' || query.trim().length < 2 || parseWorldCoords(query)) { setResults([]); setSearchError(''); setSearching(false); return; }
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
      }).catch(e => { if (ticket === searchTicket.current) setSearchError(userMessage(e, 'Search unavailable')); })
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
    if (ok) {
      toast.show({ variant: 'success', title });
      if (tab === 'map' && action !== 'field_resupply') setMission(null);
      setConfirmation(null);
    }
    else if (session.getCommandError()) toast.show({ variant: 'warning', title: 'Action unavailable', subtitle: session.getCommandError() });
    return ok;
  };
  const selectMine = useCallback((site: SilverMine) => {
    expeditionDraft.current = undefined;
    setSelected(null);
    setMission(null);
    setMineSelected(site);
  }, []);
  const pick = useCallback((estate: WorldEstate) => { setViewWorldId(estate.world_id || null); setSelected(estate); setMineSelected(null); setMission(null); setPlayersOpen(false); }, []);
  const returnHome = useCallback(() => { setViewWorldId(null); setSelected(null); setMineSelected(null); setMission(null); setDestination({ ...home, seq: Date.now() }); }, [home]);
  const openPlayers = useCallback(() => {
    closeSearch(); setPlayersOpen(value => !value); setSelected(null); setMineSelected(null); setMission(null);
  }, [closeSearch]);
  const openAlliance = useCallback(() => {
    closeSearch(); setPlayersOpen(false); setFacilityOrigin('map'); setTab('alliance');
  }, [closeSearch]);
  const openLandmark = useCallback(() => setAllianceOpen(true), []);
  const visitEstate = useCallback((estate: WorldEstate) => {
    closeSearch(); pick(estate); setDestination({ x: estate.x, y: estate.y, seq: Date.now() });
  }, [closeSearch, pick]);
  const displayedEstates = useMemo(() => account
    ? [...(atHomeWorld ? [ownEstate] : []), ...(selected && !selected.mine && selected.world_id === mapWorldId ? [selected] : []),
      ...estates.filter(e => e.world_id === mapWorldId && e.player_code !== account.player_code && e.player_code !== selected?.player_code)].slice(0, 120)
    : [localEstate], [account, estates, ownEstate, selected, localEstate,atHomeWorld,mapWorldId]);
  const picked = selected?.mine ? ownEstate : selected
    ? estates.find(estate => estate.player_code === selected.player_code && estate.world_id === selected.world_id) ?? selected
    : null;
  const activeTargetJob = picked && jobs.find(job => job.target_code === picked.player_code && ['raid', 'duel', 'spy', 'objective'].includes(job.kind));
  const targetDeployed = !!activeTargetJob;
  const serverReady = snapshot?.military_version === WORLD_MILITARY_VERSION;
  const deploymentFull = !!account && jobs.filter(j => ['raid', 'duel', 'spy', 'objective'].includes(j.kind)).length >= deploymentSlots(account);
  const openCampaign = snapshot?.open_campaign_dispatch === true;
  const freeFieldDispatch = snapshot?.free_field_dispatch === true;
  const generalPlan = account && mission ? planMissionGeneral(account, snapshot ?? undefined, generalChoice) : null;
  const quote = generalPlan && picked && mission ? missionQuote(generalPlan.account, picked, army, mission, stance, openCampaign, freeFieldDispatch) : null;
  const intel = picked ? latestIntelligence(reports, picked.player_code, Date.now() + serverOffset) : undefined;
  const formationIssue = account && mission ? marchFormationIssue(account, army, mission) ?? reserveIssue(account, army) : null;
  const missionIssue = (now: number): string | null => {
    if (!picked || !account || !mission || !quote || picked.world_id !== account.world_id) return 'Choose an estate in your home world.';
    if (!serverReady) return 'Military missions are unavailable until the world connection is ready.';
    if (targetDeployed) return 'A mission to this estate is already active.';
    if (deploymentFull) return 'All deployment slots are in use. Wait for a formation to return.';
    if (generalPlan?.issue) return generalPlan.issue;
    if (mission === 'raid') return raidBlockReason(account, picked, ownEstate.power, now) ?? formationIssue;
    if (mission === 'duel' && !picked.duels) return 'This player is not accepting friendly challenges.';
    if (mission === 'spy' && picked.ally) return 'You cannot scout an alliance member.';
    return formationIssue;
  };
  const currentMissionIssue = mission ? missionIssue(Date.now() + serverOffset) : null;
  const canAffordMarch = !!quote && !!account && account.credits >= quote.credits && account.supplies >= quote.supplies;
  const confirmationIssue = (now: number) => {
    if (confirmation?.action !== 'raid') return null;
    if (mission !== 'raid' || confirmation.payload.target_code !== picked?.player_code || confirmation.payload.army !== army
      || confirmation.payload.stance !== stance || confirmation.credits !== quote?.credits || confirmation.supplies !== quote?.supplies
      || confirmation.seconds !== quote?.seconds || confirmation.multiplier !== quote?.multiplier || confirmation.general !== generalPlan?.selected) {
      return 'The raid plan changed. Cancel and review your formation.';
    }
    return missionIssue(now) ?? (canAffordMarch ? null : 'You no longer have enough war credits or supplies for this march.');
  };
  const currentConfirmationIssue = confirmationIssue(Date.now() + serverOffset);
  const beginMission = (kind: MissionKind) => {
    if (!account || !picked || picked.world_id !== account.world_id) return;
    const initial = kind==='spy'?emptyWorldArmy():suggestedRaidArmy(account);
    if (kind === 'spy') initial.spy = Math.min(3, marchableArmy(account).spy);
    const plannedAccount = planMissionGeneral(account, snapshot ?? undefined, undefined).account;
    setArmy(affordableMarchSuggestion(plannedAccount, picked, initial, kind, 'balanced', openCampaign, freeFieldDispatch)); setStance('balanced'); setGeneralChoice(undefined); setMission(kind);
  };
  const sendMission = () => {
    if (busy || !picked || !mission || !quote || missionIssue(Date.now() + serverOffset) || !canAffordMarch) return;
    const request = { target_code: picked.player_code, army, stance,
      ...(account?.campaign_version ? { general_id: generalPlan?.selected ?? null } : {}) };
    Keyboard.dismiss();
    if (mission === 'raid') {
      setConfirmation({ title: 'Launch this raid?', detail: freeFieldDispatch ? 'This raid is free to launch. Troops can die. A defeat can cost up to 4% of your war credits, capped at 250.' : `Mobilization costs ${quote.credits} military credits${quote.supplies ? ` and ${quote.supplies} supplies` : ''}. Troops can die. A failed raid can lose up to 4% of your military treasury, capped at 250 credits. Loot becomes available on return. Your business wallet and properties are protected.`,
        action: 'raid', payload: request, credits: quote.credits, supplies: quote.supplies,
        seconds: quote.seconds, multiplier: quote.multiplier, general: generalPlan?.selected });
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
    } catch (e) { if (live.current && identity.current === owner) toast.show({ variant: 'error', title: 'Request not sent', subtitle: userMessage(e, 'Try again shortly') }); }
    finally { friendLock.current = false; if (live.current) setFriendBusy(false); }
  };
  const panelBg = commandPalette.panel;
  const border = commandPalette.border;
  const goBack = () => {
    if (dismissLayer()) return;
    if (!embedded) onClose();
    else if (onOpenHub) onOpenHub();
    else backToCommand();
  };
  const [dockHeight, setDockHeight] = useState(MAP_DOCK_HEIGHT);
  const dockShown = tab === 'map' && !!account && atHomeWorld && !picked && !mineSelected && !searchOpen && !playersOpen;
  const dockActions: DockAction[] = [
    { key: 'march', label: 'March', glyph: 'army', material: 'red', badge: marchCount || undefined, onPress: () => visitFacility('command') },
    { key: 'train', label: 'Train', glyph: 'helmet', material: 'teal', onPress: () => visitFacility('training') },
    { key: 'research', label: 'Research', glyph: 'research', material: 'blue', onPress: () => visitFacility('development') },
    { key: 'reports', label: 'Reports', glyph: 'mail', material: 'gold', badge: unread || undefined, onPress: () => setTab('reports') },
  ];
  const refreshWorld = () => { void session.refresh(); setBounds(previous => previous ? { ...previous } : previous); };

  return (
    <ClockActivityProvider active={active}>
    <CommandCanvas embedded={embedded} scenic={tab!=='map'}>
      {tab !== 'map' && <Header3D scenic={embedded} title={tab === 'reports' ? 'Battle Reports' : tab === 'activity' ? 'Army Activity' : tab === 'operations' ? 'Joint Operations' : tab === 'alliance' ? 'Alliance' : sectionTitles[warSection]}
        eyebrow={tab === 'forces' && warSection === 'command' ? 'Military' : account ? `${account.player_code} / WORLD ${account.world_id}` : 'YOUR LOCAL ESTATE'}
        onBack={goBack} actions={<>
          <CommandButton icon={<RefreshCw size={17} color={commandPalette.soft} />} tone="secondary" loading={loading} disabled={busy}
            accessibilityLabel="Refresh world" onPress={refreshWorld} />
        </>} />}
      {embedded && tab !== 'map' && tab !== 'alliance' && account && !(tab==='forces'&&['inventory','mines','generals'].includes(warSection)) && <Well style={styles.resourceWell} contentStyle={styles.resources}>
        <Resource label="WAR CREDITS" value={account.credits} icon={<Wallet size={13} color={commandPalette.warn} />} />
        <Resource label="SUPPLIES" value={account.supplies} icon={<Package size={13} color={commandPalette.blue} />} />
        <Resource label="DEPLOYED" value={jobs.filter(j => ['raid', 'duel', 'spy', 'objective', 'mine', 'transport'].includes(j.kind)).length} icon={<Swords size={13} color={commandPalette.bad} />} />
      </Well>}
      {!!error && <View style={[styles.banner, { borderColor: border }]}><Caption size={11} ink="warn">{error}</Caption></View>}
      {!!account && !serverReady && <View style={styles.banner}><Caption localize size={11} ink="warn">Military missions are temporarily unavailable. Refresh to check the connection.</Caption></View>}
      {loading && !account && <View style={styles.loading}><ActivityIndicator color={dark ? '#64D8B3' : '#268566'} size="small" /><Caption localize size={11}>Connecting...</Caption></View>}
      {!account && !loading && <View style={[styles.enroll, tab === 'map' && [styles.mapEnroll, { backgroundColor: panelBg }], { borderColor: border }]}>
        <Caption localize size={tab === 'map' ? 11 : 12} style={tab === 'map' ? styles.enrollCopy : undefined}>{!userId ? 'Your properties stay local. Sign in to join the shared world.'
          : unavailable ? 'Online forces need the world server deployment. Your local empire is unchanged.'
            : 'Start with a protected estate, 3,000 military credits, and a starter garrison. Raids are off.'}</Caption>
        {!userId ? <Btn3D label="Open Profile" material="blue" size={tab === 'map' ? 'xs' : 'sm'} onPress={() => { onClose(); onOpenProfile?.(); }} disabled={!onOpenProfile} />
          : !unavailable && !error && <Btn3D label={busy ? 'Entering...' : 'Enter World'} material="teal" size="sm" disabled={busy} onPress={() => { void session.join(); }} />}
      </View>}
      {tab === 'map' ? <View style={styles.flex} onLayout={e => {
        const next = Math.round(e.nativeEvent.layout.height);
        setMapPaneHeight(previous => previous === next ? previous : next);
      }}>
        {atHomeWorld && incoming.some(job => job.kind === 'raid') && <View style={styles.incoming}>
          <Swords size={16} color={ink.bad} />
          <Caption localize size={11} ink="warn" style={styles.flex}>An enemy formation is approaching your estate.</Caption>
          <Btn3D label="View defense" material="steel" size="xs" onPress={() => openArmy('forces', 'command')} />
        </View>}
        <View style={styles.flex}>
          <WorldMap key={mapWorldId} bottomInset={dockShown ? dockHeight : 0} estates={displayedEstates} selected={picked?.player_code ?? null} home={atHomeWorld ? home : NEUTRAL_CENTER}
            chromeInset={toolbarHeight + 20} controlsCovered={searchOpen || playersOpen}
            destination={destination} jobs={atHomeWorld ? jobs : EMPTY_JOBS} incoming={atHomeWorld ? incoming : undefined}
            onSelect={pick} onRegion={onRegion} onHome={returnHome} serverOffset={serverOffset} online={!!account}
            onPlayers={account ? openPlayers : undefined} onCampaign={!account ? onCampaign : undefined}
            onAlliance={account ? openAlliance : undefined} landmark={alliance.data?.landmark?.world_id === mapWorldId ? alliance.data.landmark : null}
            initialResources={initialResources || !!lootFinder} initialLootItem={lootFinder ? lootFinder.item : initialLootItem}
            loot={snapshot?.field_loot} openCampaign={openCampaign} freeFieldDispatch={freeFieldDispatch} mines={atHomeWorld ? snapshot?.expedition_sites ?? snapshot?.silver_mines : undefined}
            onMineSelect={account ? selectMine : undefined} onMines={account ? openExpeditions : undefined} onLandmarkSelect={openLandmark}/>
          <SurfaceProvider material="steel">
            <View testID="world-map-floating-header" pointerEvents="box-none" style={styles.mapToolbar}
              onLayout={event => setToolbarHeight(Math.round(event.nativeEvent.layout.height))}>
              <View style={styles.mapTitleBand} pointerEvents="box-none">
                <IconBtn3D size={42} material="steel" shape="circle" accessibilityLabel="Back" onPress={goBack}
                  icon={<ArrowLeft size={18} color="#F7EACB" style={language.rtl ? { transform: [{ scaleX: -1 }] } : undefined} />} />
                <View style={styles.mapTitleText} pointerEvents="none">
                  <T3D localize accessibilityRole="header" variant="heading" size={17} color="#FFF2D6" numberOfLines={2}>World Map</T3D>
                  {!!account && <Caption localize size={10} color="#CADCC5" numberOfLines={1}><GameLocalizedMessage message="World {{v1}}" values={{v1: mapWorldId}} /></Caption>}
                </View>
                {!!account && <Pressable testID="world-coords-box" accessibilityRole="button" accessibilityLabel={t('Go to coordinates')}
                  onPress={() => { setPlayersOpen(false); setSelected(null); setMineSelected(null); setMission(null); setSearchOpen(true); }}
                  style={({ pressed }) => [styles.coordsBox, pressed && { opacity: .8 }]}>
                  <Caption size={10} color="#F3D27A" style={styles.coordsText}>X</Caption><Caption size={11} color="#FFF2D6">{home.x}</Caption>
                  <Caption size={10} color="#F3D27A" style={styles.coordsText}>Y</Caption><Caption size={11} color="#FFF2D6">{home.y}</Caption>
                </Pressable>}
                <View style={styles.titleSpacer} pointerEvents="none">
                </View>
              </View>
              <View style={styles.mapTools} pointerEvents="box-none">
                {!!account && <IconBtn3D size={40} material={searchOpen ? 'teal' : 'steel'} shape="circle"
                  accessibilityLabel={searchOpen ? 'Close player search' : 'Search world players'}
                  icon={searchOpen ? <X size={17} color="#FFF2D6" /> : <Search size={18} color="#FFF2D6" />}
                  onPress={() => { if (searchOpen) closeSearch(); else { setPlayersOpen(false); setSelected(null); setMineSelected(null); setMission(null); setSearchOpen(true); } }} />}
                <IconBtn3D size={40} material="steel" shape="circle" accessibilityLabel="Refresh world"
                  disabled={busy || loading} onPress={refreshWorld}
                  icon={loading ? <ActivityIndicator color="#FFF2D6" size="small" /> : <RefreshCw size={16} color="#FFF2D6" />} />
                {!!account && <IconBtn3D size={40} material="steel" shape="circle" accessibilityLabel="Community"
                  icon={<IllustratedEmblem name="mail" size={26} />} onPress={() => { onClose(); onContact(''); }} />}
              </View>
              {!!account && <MarchPill />}
            </View>
          </SurfaceProvider>
          <View pointerEvents="box-none" style={[styles.mapOverlay, {top: toolbarHeight + 17}]}>
            {searchOpen && account && <View style={[styles.searchResults, { backgroundColor: panelBg, borderColor: border }]}>
              <SearchField3D value={query} onChangeText={setQuery} maxLength={40} autoFocus
                placeholder="Player name, ID or X, Y" accessibilityLabel="Search world players" clearLabel="Clear player search" loading={searching} />
              {!!coords && <Pressable accessibilityRole="button" testID="world-goto"
                onPress={() => { closeSearch(); setSelected(null); setMission(null); setDestination({ x: coords.x, y: coords.y, seq: Date.now() }); }}
                style={({ pressed }) => [styles.searchRow, pressed && { backgroundColor: commandPalette.inset }]}>
                <View style={styles.flex}><ValueSm size={14}>{t('Go to {{v1}}, {{v2}}', { v1: coords.x, v2: coords.y })}</ValueSm>
                  <Caption localize size={11}>Move the map to this tile</Caption></View>
              </Pressable>}
              {(results.length > 0 || !!searchError) && <ScrollView style={{ maxHeight: Math.min(220, mapPaneHeight * .42) }}
                keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {results.map(estate => <Pressable key={estate.player_code} accessibilityRole="button"
                  onPress={() => visitEstate(estate)} style={({ pressed }) => [styles.searchRow, pressed && { backgroundColor: commandPalette.inset }]}>
                  <View style={styles.flex}><ValueSm size={14} numberOfLines={2}>{estate.empire_name || estate.username}</ValueSm>
                    <Caption size={11} numberOfLines={1}>{estate.username} · {estate.player_code}</Caption></View>
                  <Caption size={11}><GameLocalizedMessage message="{{v1}} power" values={{v1: format(estate.power)}} /></Caption>
                </Pressable>)}
                {!!searchError && <Caption localize size={12} style={styles.searchRow}>{searchError}</Caption>}
              </ScrollView>}
            </View>}
            {playersOpen && account && userId && <View style={[styles.playerBrowser, { backgroundColor: panelBg, borderColor: border }]}>
              <WorldPlayers global key={`${userId}:${account.world_id}`} owner={userId} worldId={account.world_id} account={account}
                power={ownEstate.power} active={active} offset={serverOffset} maxHeight={Math.max(96, Math.min(380, mapPaneHeight - toolbarHeight - 190))}
                onClose={closePlayers} onSelect={visitEstate} />
            </View>}
          </View>
          {dockShown && <MapChatDock enabled={active && !chatOpen} actions={dockActions} onOpenChat={() => setChatOpen(true)}
            onHeight={h => setDockHeight(prev => (prev === h ? prev : h))} />}
          {!searchOpen && !playersOpen && (!!regionError || truncated) && <View pointerEvents="none" style={[styles.regionNotice, {backgroundColor: panelBg}]}>
            {regionError ? <Caption size={11} ink="warn">{regionError}</Caption>
              : <Caption localize size={11}>Dense district. Zoom in to reveal more estates.</Caption>}
          </View>}
        </View>
        {atHomeWorld && incoming.length > 0 && <Pressable style={[styles.incoming, { backgroundColor: panelBg, borderColor: border }]} onPress={() => openArmy('forces')} accessibilityRole="button">
          {incoming.every(job => job.kind === 'transport') ? <Package size={16} color={commandPalette.good} /> : <Swords size={16} color="#D46666" />}
          <ValueSm localize size={11}><GameLocalizedMessage message={"{{v1}} estate {{v2}}"} values={{v1: (incoming.length), v2: (incoming.length === 1 ? 'operation' : 'operations')}} translateValues={["v2"]} /></ValueSm><ChevronUp size={15} color={ink.muted} />
        </Pressable>}
        {picked && <View testID="map-estate-inspector" style={[styles.inspector, { backgroundColor: panelBg, borderColor: border, maxHeight: planner ? Math.min(560, mapPaneHeight * 0.78) : Math.min(350, mapPaneHeight * 0.55) }]}>
          {mission && <View style={[styles.marchHeader, { borderColor: border }]}>
            <View style={styles.flex}>
              <Label localize size={10}>{mission === 'spy' ? 'Reconnaissance' : mission === 'duel' ? 'Friendly challenge' : 'Raid formation'}</Label>
              <Value size={17} numberOfLines={1}>{picked.empire_name || picked.username}</Value>
              <Caption size={10}>{picked.x}:{picked.y} · {t(WORLD_TERRAIN[worldTerrain(picked.x, picked.y)].name)}</Caption>
            </View>
            <IconBtn3D size={44} material="steel" icon={<X size={15} color="#FFFFFF" />}
              accessibilityLabel="Cancel mission preparation" onPress={() => setMission(null)} disabled={busy} />
          </View>}
          <ScrollView key={planner ?? 'details'} contentContainerStyle={styles.inspectContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {!mission && <View style={styles.row}><Svg width={46} height={60} viewBox="-40 -65 80 112" pointerEvents="none"><EstateArt architecture={estateArchitecture(picked.properties)} accent={picked.mine ? '#2EAC85' : picked.friend ? '#448FD0' : '#60969A'} /></Svg>
              <View style={styles.flex}><View style={[styles.row,{flexWrap:'wrap',columnGap:6,rowGap:2}]}><Label localize size={9}>{picked.mine ? 'YOUR EMPIRE' : picked.friend ? 'FRIEND EMPIRE' : 'PLAYER EMPIRE'}</Label><Caption size={10}>{picked.x}:{picked.y}</Caption></View>
              <Value size={19} numberOfLines={2}>{picked.empire_name || picked.username}</Value>{picked.empire_name !== picked.username && <Caption size={11} numberOfLines={1}>{picked.username}</Caption>}
              <Caption localize={picked.mine&&!account} size={10}>{picked.mine && !account ? 'Local empire' : picked.player_code}</Caption></View>
              <IconBtn3D size={40} material="steel" shape="circle" icon={<X size={16} color="#FFFFFF" />} accessibilityLabel="Close estate details" onPress={() => { setSelected(null); setMission(null); }} /></View>}
            {!planner && <><EstateEconomy estate={picked} offset={serverOffset} compact />
            <View style={[styles.row,styles.estateStatus]}><Caption localize size={11}>{picked.wealth_tier}</Caption>
              <Caption localize size={11} ink={picked.raids ? 'warn' : 'good'}>{picked.raids ? 'Raids enabled' : 'Protected'}</Caption></View>
            <ShieldStatus until={picked.shield_until} offset={serverOffset} />
            {!picked.mine && account && picked.world_id === account.world_id && <View style={styles.quickMobilizeBar}>
              <View style={styles.flex}>
                <Label localize size={10}>Available for deployment</Label>
                <ValueSm size={13}>{format(worldArmyCount(marchableArmy(account)))}</ValueSm>
              </View>
              <Btn3D label="Train" icon={<Flag size={13} color="#FFFFFF" />} size="sm" material="teal"
                onPress={() => visitFacility('training')} />
            </View>}
            <AdvancedOptions key={picked.player_code} compact title="Details">
              <Caption localize size={11}>{WORLD_TERRAIN[worldTerrain(picked.x, picked.y)].name}</Caption>
              {picked.ally&&<Caption localize size={11}>Alliance partner</Caption>}
              <EstateBuildings ids={picked.properties} />
            </AdvancedOptions>
            </>}
            {picked.mine && account && <Caption localize size={10}>{skylineError || (cosmeticKey === remoteCosmeticKey ? 'Skyline synced / Cosmetic buildings' : 'Skyline sync pending')}</Caption>}
            {picked.mine ? <Btn3D label="Open Army Command" icon={<Shield size={15} color="#FFFFFF" />} size="sm" material="teal" fullWidth
              onPress={() => openArmy('forces')} /> : account && supportMission ?
              <SupplyConvoy key={`${picked.player_code}-${planner}`} account={account} target={picked} jobs={jobs} offset={serverOffset} reinforcement={planner === 'reinforce'}
                busy={busy || !serverReady} snapshot={snapshot ?? undefined} onAction={perform} onClose={() => setMission(null)} />
              : account && !mission ? <>
              {activeTargetJob && <WorldOperation job={activeTargetJob} offset={serverOffset} busy={busy || !serverReady} onAction={perform} />}
              {deploymentFull && <Caption localize size={10} ink="warn">All deployment slots are in use. Wait for a formation to return.</Caption>}
              {!serverReady && <Caption localize size={10} ink="warn">Military missions are unavailable until the world connection is ready.</Caption>}
              {picked.world_id !== account.world_id ? <Caption localize size={11}>Visiting another world. Military missions stay in your home world.</Caption> : <>
              {picked.ally && !!account.supply_convoy_version && <Btn3D label="Plan supply convoy" icon={<Package size={15} color="#FFFFFF" />}
                material="teal" size="sm" fullWidth disabled={busy || !serverReady} onPress={() => setMission('transport')} />}
              {picked.ally && !!account.supply_convoy_version && <Btn3D label="Reinforce ally" icon={<Shield size={15} color="#FFFFFF" />}
                material="teal" size="sm" fullWidth disabled={busy || !serverReady} onPress={() => setMission('reinforce')} />}
              <Btn3D label="Scout" icon={<Eye size={14} color="#FFFFFF" />} material="gold" size="sm" fullWidth disabled={busy || !serverReady || picked.ally || deploymentFull || targetDeployed || marchableArmy(account).spy === 0} onPress={() => beginMission('spy')} />
              {!picked.ally && marchableArmy(account).spy === 0 && <>
                <Caption localize size={11} ink="warn">No operatives are available to scout. Train operatives or review your home reserves.</Caption>
                <Btn3D label="Barracks" size="sm" material="steel" onPress={() => visitFacility('training', 'spy')} />
              </>}
              <View style={styles.row}>
                <Btn3D label="Challenge" icon={<Flag size={14} color="#FFFFFF" />} material="blue" size="sm" style={styles.flex} disabled={busy || !serverReady || deploymentFull || targetDeployed || !picked.duels} onPress={() => beginMission('duel')} />
                <RaidAction account={account} target={picked} power={ownEstate.power} offset={serverOffset}
                  disabled={busy || !serverReady || deploymentFull || targetDeployed} onPress={() => beginMission('raid')}
                  onOpenSettings={() => visitFacility('command')} /></View></>}
              {picked.world_id === account.world_id && !picked.duels && <Caption localize size={10}>This player is not accepting friendly challenges.</Caption>}
              <View style={styles.row}><Btn3D label={picked.friend ? 'Message' : 'Community'}  icon={<MessageCircle size={14} color="#FFFFFF" />} material="blue" size="sm" style={styles.flex}
                onPress={() => { onClose(); onContact(picked.player_code); }} />
                <Btn3D label={picked.friend ? 'Friends' : requestedFriends.includes(picked.player_code) ? 'Requested' : 'Add friend'} icon={<UserPlus size={14} color="#FFFFFF" />} material="teal" size="sm" style={styles.flex}
                  disabled={friendBusy || picked.friend || requestedFriends.includes(picked.player_code)} onPress={() => { void addFriend(); }} /></View>
            </> : account && mission && <>
              <WorldFormationEditor account={account} army={army} limit={250} scout={mission === 'spy'} disabled={busy} onChange={setArmy}
                onRecommend={generalPlan && mission !== 'spy' ? () => setArmy(affordableMarchSuggestion(
                  generalPlan.account, picked, suggestedRaidArmy(account), mission, stance, openCampaign, freeFieldDispatch)) : undefined} />
              {mission !== 'spy' && <AdvancedOptions key={mission} compact title="Formation presets">
                <Caption localize size={11}>Choose a formation, then adjust the troop counts above if you wish.</Caption>
                <View style={styles.formationChoices}>{([
                  ['balanced', 'Balanced'], ['infantry', 'Infantry first'], ['armor', 'Armor first'], ['artillery', 'Artillery first'],
                ] as const).map(([key,label]) => <Btn3D key={key} label={label} material={key === 'balanced' ? 'teal' : 'steel'} size="sm"
                  onPress={() => {
                    if (picked && generalPlan) setArmy(affordableMarchSuggestion(generalPlan.account, picked, suggestedRaidArmy(account, key), mission, stance, openCampaign, freeFieldDispatch));
                  }} />)}</View>
                {!account.campaign_version && snapshot?.generals?.active && <Caption>{`${t('Active general')}: ${WORLD_GENERALS[snapshot.generals.active]?.name??''} · ${t('Rank')} ${snapshot.generals.ranks[snapshot.generals.active]??1}`}</Caption>}
                <Caption localize size={10}>These formations respect your home reserves. Scout to learn about the enemy.</Caption>
                <WorldFormationPresets owner={account.player_code} army={army} available={marchableArmy(account)} onLoad={setArmy} />
              </AdvancedOptions>}
              {!!account.campaign_version && generalPlan && <MissionGeneralPicker generals={snapshot?.generals} busy={generalPlan.busy}
                choice={generalChoice} selected={generalPlan.selected} issue={generalPlan.issue} disabled={busy} onChange={setGeneralChoice} onGenerals={() => visitFacility('generals')} />}
              {mission === 'raid' && <FieldLootPreview rules={snapshot?.field_loot} source="raid" />}
              {mission === 'duel' && <Caption localize size={11}>No battle losses</Caption>}
              {mission !== 'spy' && <AdvancedOptions compact title="Tactics"><Tabs3D tabs={Object.entries(WORLD_STANCES).map(([key, rule]) => ({ key, label: rule.label }))} active={stance} onChange={key => setStance(key as WorldStance)} material="red" />
                <Caption localize size={10}><GameLocalizedMessage2 message={"Attack x{{v1}} / Casualties x{{v2}} / Carry x{{v3}}"} values={{v1: (quote?.multiplier.toFixed(2)), v2: (WORLD_STANCES[stance].casualties.toFixed(2)), v3: (WORLD_STANCES[stance].haul.toFixed(2))}} /></Caption>
                <Caption localize size={10}><GameLocalizedMessage message={"{{v1}} estimated attack with terrain, before unit counters / Enemy garrison is private"} values={{v1: (format(quote?.power ?? 0))}} /></Caption>
                {quote && <Caption localize size={10}><GameLocalizedMessage message={"{{v1}}: infantry x{{v2}}, armor x{{v3}}, artillery x{{v4}} / Defender cover x{{v5}}"} values={{v1: (WORLD_TERRAIN[quote.terrain].name), v2: (WORLD_TERRAIN[quote.terrain].infantry.toFixed(2)), v3: (WORLD_TERRAIN[quote.terrain].armor.toFixed(2)), v4: (WORLD_TERRAIN[quote.terrain].artillery.toFixed(2)), v5: (WORLD_TERRAIN[quote.terrain].defense.toFixed(2))}} translateValues={["v1"]} /></Caption>}</AdvancedOptions>}
              {mission !== 'spy' && intel && quote && <IntelForecast report={intel} army={army} multiplier={quote.multiplier} offset={serverOffset} terrain={quote.terrain} campaign={!!account.campaign_version} />}
              {worldArmyCount(army) === 0 && <Btn3D label="Barracks" material="teal" size="sm" fullWidth onPress={() => visitFacility('training', mission === 'spy' ? 'spy' : undefined)} />}
              {!!reserveIssue(account, army) && <Btn3D label="Review home reserves" material="steel" size="sm" fullWidth onPress={() => visitFacility('command')} />}
              {quote && account.supplies < quote.supplies && <FieldResupply snapshot={snapshot ?? undefined} busy={busy} onAction={perform} />}
              {!canAffordMarch && quote && <View style={styles.row}>
                <Btn3D label="Military Treasury" size="sm" material="steel" style={styles.flex} onPress={() => visitFacility('treasury')} />
                {!!snapshot?.army_inventory && <Btn3D label="Inventory" size="sm" material="teal" style={styles.flex} onPress={() => visitFacility('inventory')} />}
              </View>}
              {!canAffordMarch && quote && generalPlan && worldArmyCount(army) > 1 && <Btn3D label="Use affordable formation"
                size="sm" material="paper" fullWidth onPress={() => setArmy(current => affordableMarchSuggestion(generalPlan.account, picked, current, mission, stance, openCampaign, freeFieldDispatch))} />}

            </>}
          </ScrollView>
          {mission && quote && <View style={[styles.marchFooter, { borderColor: border }]}>
            <View style={styles.marchStats} testID="march-footer-stats">
              <View style={styles.marchStat}><Clock3 size={13} color={commandPalette.soft} /><ValueSm size={13}>{timeText(quote.seconds)}</ValueSm></View>
              <View style={styles.marchStat}><Swords size={13} color={commandPalette.soft} />
                <ValueSm size={13}>{`${format(worldArmyCount(army))}/${format(250)}`}</ValueSm></View>
              {mission !== 'spy' && <View style={styles.marchStat}><Flag size={13} color={commandPalette.soft} /><ValueSm size={13}>{format(quote.power)}</ValueSm></View>}
              <Caption size={10} style={styles.marchHome}>{t('{{v1}} at home', { v1: format(worldArmyCount(quote.remaining ?? emptyWorldArmy())) })}</Caption>
            </View>
            <Caption size={11} ink={canAffordMarch ? 'muted' : 'warn'}>
              {!quote.credits && !quote.supplies ? t('No deployment cost') : quote.supplies ? <GameLocalizedMessage2 message="{{v1}} credits + {{v2}} supplies{{v3}}"
                values={{ v1: format(quote.credits), v2: format(quote.supplies), v3: '' }} />
                : <GameLocalizedMessage message="{{v1}} war credits · No supplies required" values={{ v1: format(quote.credits) }} />}
            </Caption>
            {currentMissionIssue ? <Caption localize size={11} ink="warn">{currentMissionIssue}</Caption>
              : account && account.supplies < quote.supplies ? <Caption size={11} ink="warn"><GameLocalizedMessage
                message="You need {{v1}} more supplies for this march." values={{ v1: format(quote.supplies - account.supplies) }} /></Caption>
              : account && account.credits < quote.credits ? <Caption size={11} ink="warn"><GameLocalizedMessage
                message="You need {{v1}} more war credits for this march." values={{ v1: format(quote.credits - account.credits) }} /></Caption> : null}
            <Btn3D label={busy ? 'Sending...' : mission === 'raid' ? 'Review raid' : 'Dispatch'} material={mission === 'raid' ? 'red' : 'teal'}
              size="sm" fullWidth disabled={busy || !!currentMissionIssue || !canAffordMarch} onPress={sendMission} />
          </View>}
        </View>}
      </View> : tab === 'forces' ? account ? <WorldWarRoom account={account} jobs={jobs} incoming={incoming} journal={snapshot?.journal ?? []}
        busy={busy || !serverReady} offset={serverOffset} initialSection={warSection} initialUnit={recruitUnit} routeSeq={routeSeq} onSectionChange={setWarSection} onAction={perform} snapshot={snapshot??undefined}
        onExploreLoot={openLootFinder}
        onMineMap={mine => {
          setLootFinder(null);
          selectMine(mine); setViewWorldId(account.world_id); setFacilityOrigin(null); setTab('map');
          setDestination({ x: mine.x, y: mine.y, seq: Date.now() });
        }}
        onMap={resumeMap} onReports={() => setTab('reports')} onOperations={() => setTab('operations')} onAlliance={() => setTab('alliance')} unreadReports={unread} onEngagement={raids => setConfirmation({
          title: raids ? 'Enable contested play?' : 'Leave contested play?',
          detail: raids ? 'This ends your starter shield and commits your estate to raids for at least 24 hours. Each raid extends that commitment. Troops and military credits can be lost. Your business wallet and properties remain protected.'
            : 'You can leave after the commitment ends and all raid missions return.', action: 'settings', payload: { raids, duels: account.duels },
        })} /> : <Empty title="No online garrison" detail={userId ? 'Enter the world to establish your verified military.' : 'Sign in to train troops in the shared world.'} />
        : tab === 'operations' || tab === 'alliance' ? account ? <WorldOperations key={tab} account={account} jobs={jobs} mode={tab} refreshWorld={session.refresh} onContact={onContact}
          onOpenOperations={() => setTab('operations')}
          onFindEstate={code => { setViewWorldId(account.world_id); setFacilityOrigin(null); setTab('map'); setSelected(null); setMission(null); setQuery(code); }} />
          : <Empty title="No online garrison" detail="Enter the World to access joint operations." />
        : <FlatList key={tab} data={tab === 'activity' ? activityReports : battleReports} keyExtractor={r => r.id} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
        initialNumToRender={6} maxToRenderPerBatch={6} windowSize={5}
        renderItem={({ item }) => <ReportRow report={item} offset={serverOffset} expanded={expandedReport === item.id}
          onToggle={() => setExpandedReport(previous => previous === item.id ? null : item.id)}
          onHospital={account ? () => visitFacility('medical') : undefined} onInventory={snapshot?.army_inventory ? () => visitFacility('inventory') : undefined} />}
        ListHeaderComponent={<View style={styles.section}>
          <Tabs3D tabs={[{key:'reports',label:'Battles',badge:unread||undefined},{key:'activity',label:'Army Activity',badge:unreadActivity||undefined}]} active={tab} onChange={key=>setTab(key as Tab)} material="teal" />
          <CommandTitle localize size={18}>{tab === 'activity' ? 'Army Activity' : 'Battle Reports'}</CommandTitle>
          <CommandCaption localize size={12}>{tab === 'activity' ? 'Training, recovery, development & logistics' : 'Raids, defenses & reconnaissance'}</CommandCaption>
          {tab === 'reports' && account && <CommandCaption size={12}>{`${account.wins} raid wins / ${account.losses} raid losses`}</CommandCaption>}
        </View>}
        ListEmptyComponent={<Empty title={tab === 'activity' ? 'No activity reports yet' : 'No battle reports yet'} detail={tab === 'activity' ? 'Completed training, healing, upgrades and convoy deliveries appear here.' : 'Raids, defenses, reconnaissance, exercises and joint operations appear here.'} />} />}
      {!!account && <ChatWindow visible={chatOpen} onClose={() => setChatOpen(false)} onFindAlliance={openAlliance}
        onViewEstate={code => { setViewWorldId(account.world_id); setSelected(null); setMission(null); setPlayersOpen(false); setSearchOpen(true); setQuery(code); }} />}
      {tab === 'map' && mineSelected && account && snapshot && <MineDispatch key={mineSelected.id}
        mine={(snapshot.expedition_sites ?? snapshot.silver_mines)?.find(mine => mine.id === mineSelected.id) ?? mineSelected}
        draft={expeditionDraft.current?.siteId === mineSelected.id ? expeditionDraft.current.order : undefined}
        onSaveDraft={order => { expeditionDraft.current = { siteId: mineSelected.id, order }; }}
        snapshot={snapshot} busy={busy} offset={serverOffset} onAction={perform} onClose={() => setMineSelected(null)}
        onTrain={() => visitFacility('training')}
        onGenerals={snapshot.generals ? () => visitFacility('generals') : undefined}
        onInventory={snapshot.army_inventory ? () => visitFacility('inventory') : undefined} />}
      {confirmation && <View style={styles.confirmLayer} accessibilityViewIsModal onAccessibilityEscape={busy ? undefined : () => setConfirmation(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => { if (!busy) setConfirmation(null); }} accessible={false} importantForAccessibility="no" />
        <Well contentStyle={styles.confirmBox} style={styles.confirmWidth}>
          <Value localize size={18}>{confirmation.title}</Value><Caption localize size={12}>{confirmation.detail}</Caption>
          <View style={styles.row}><Btn3D label="Cancel" size="sm" material="steel" style={styles.flex} disabled={busy} onPress={() => setConfirmation(null)} />
            <Btn3D label={busy ? 'Confirming...' : 'Confirm'} icon={<Check size={15} color="#FFFFFF" />} size="sm" material="red" style={styles.flex} disabled={busy || !!currentConfirmationIssue}
              onPress={() => {
                const issue = confirmationIssue(Date.now() + serverOffset);
                if (issue) { toast.show({ variant: 'warning', title: 'Action unavailable', subtitle: issue }); return; }
                void perform(confirmation.action, confirmation.payload, confirmation.action === 'raid' ? 'Raid dispatched' : 'Engagement settings updated');
              }} /></View>
          {!!currentConfirmationIssue && <Caption localize size={11} ink="warn">{currentConfirmationIssue}</Caption>}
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

function IntelForecast({ report, army, multiplier, offset, terrain, campaign }: { report: WorldReport; army: WorldArmy; multiplier: number; offset: number; terrain: WorldTerrain; campaign: boolean }) {
  const now = useScreenNow(5_000) + offset;
  const freshness = intelFreshness(report, now);
  const bounds = intelligenceBounds(report, now);
  if (!bounds) return null;
  if (campaign && WORLD_CAMPAIGN_UNITS.some(unit => bounds.low[unit] == null || bounds.high[unit] == null)) {
    return <Caption localize size={11}>Scout again to include the new troop types in this forecast.</Caption>;
  }
  const defense = report.defense_multiplier ?? (1 + (report.fort_level ?? 1) * 0.08);
  const best = combatEstimate(army, bounds.low, multiplier, defense, terrain, campaign);
  const worst = combatEstimate(army, bounds.high, multiplier, defense, terrain, campaign);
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
const ReportRow = memo(function ReportRow({ report, offset, expanded, onToggle, onHospital, onInventory }: {
  report: WorldReport; offset: number; expanded: boolean; onToggle: () => void; onHospital?: () => void; onInventory?: () => void;
}) {
  const ink = useCommandPalette();
  const drops = armyItemEntries(report.items_delivered);
  return <CommandPanel style={styles.report}>
    <Pressable style={styles.row} onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel={report.title}>
      {glyph(report.kind, report.outcome === 'defeat' || report.outcome === 'detected' ? ink.bad : ink.good)}
      <View style={styles.flex}><CommandValue size={13}>{report.title}</CommandValue><CommandCaption size={10}>{new Date(report.created_at).toLocaleString()}</CommandCaption></View>
      {expanded ? <ChevronUp size={16} color={ink.muted} /> : <ChevronDown size={16} color={ink.muted} />}
    </Pressable>
    {expanded && <View style={styles.reportDetails}>
      {report.kind !== 'transport' && <BattleDebrief report={report} />}
      <CommandCaption localize size={12}>{report.detail}</CommandCaption>
      {report.delivered_supplies != null && <CommandCaption size={11}><GameLocalizedMessage message="{{v1}} supplies delivered" values={{v1: format(report.delivered_supplies)}} /></CommandCaption>}
      {!!report.returned_supplies && <CommandCaption size={11}><GameLocalizedMessage message="{{v1}} supplies brought home" values={{v1: format(report.returned_supplies)}} /></CommandCaption>}
      {!!report.silver_delivered && <CommandValue size={12} ink="good"><GameLocalizedMessage message="{{v1}} silver delivered" values={{v1: format(report.silver_delivered)}} /></CommandValue>}
      {!!drops.length && <Well contentStyle={styles.reportDetails}>
        <CommandLabel localize size={10}>Recovered items</CommandLabel>
        {drops.map(({ id, quantity }) => <View style={styles.row} key={id}>
          <FieldItemIcon item={id} size={13} />
          <CommandCaption localize size={12} style={styles.flex}>{ARMY_ITEMS[id].name}</CommandCaption>
          <CommandValue size={14} ink="good">+{format(quantity)}</CommandValue>
        </View>)}
      </Well>}
      {!!report.field_loot_status && !drops.length && <CommandCaption localize size={11}>
        {report.field_loot_status === 'cooldown' ? 'This rival is on a loot cooldown.'
          : report.field_loot_status === 'full' ? 'Item storage was full on return.' : 'No items recovered on this raid.'}
      </CommandCaption>}
      {!!report.cargo_units_returned && <CommandCaption size={11}><GameLocalizedMessage message="{{v1}} cargo units returned" values={{v1: format(report.cargo_units_returned)}} /></CommandCaption>}
      {report.support_unit && SUPPORT_RULES[report.support_unit] && <CommandCaption size={11}>{report.count} {t(SUPPORT_RULES[report.support_unit].name)}</CommandCaption>}
      {!!report.loot && <CommandValue size={12} ink={report.loot > 0 ? 'good' : 'bad'}>{report.loot > 0 ? '+' : '-'}{format(Math.abs(report.loot))} military credits{report.loot_pending ? ' / In transit' : ''}</CommandValue>}
      {report.paid_credits != null && <CommandCaption size={11}>Operation cost: {format(report.paid_credits)} credits{report.paid_supplies ? ` + ${report.paid_supplies} supplies` : ''}</CommandCaption>}
      {!!report.power_gain && <CommandValue size={12} ink="good">+{format(report.power_gain)} ready power</CommandValue>}
      {report.attack_power != null && <CommandCaption size={11}>{report.kind === 'objective' ? 'Committed support' : 'Attack'} {report.attack_power} / {report.kind === 'objective' ? 'Required' : 'Defense'} {report.defense_power}{report.combat_version ? ` / Combat v${report.combat_version}` : ''}</CommandCaption>}
      {report.attack_base != null && <CommandCaption size={11}>Attacking formation {report.attack_base} + counters {(report.attack_counter ?? 0).toFixed(1)} / Defender {report.defense_base} + counters {(report.defense_counter ?? 0).toFixed(1)}</CommandCaption>}
      {report.paid_credits == null && !!report.paid_supplies && <CommandCaption size={11}>Operation supplies: {report.paid_supplies}</CommandCaption>}
      {report.army && worldArmyCount(report.army) > 0 && <CommandCaption size={11}>{report.kind === 'train' || report.kind === 'heal' ? 'Ready' : 'Casualties'}: {WORLD_ALL_UNITS.filter(u => worldUnitCount(report.army!,u) > 0).map(u => `${report.army![u]} ${WORLD_UNIT_RULES[u].name}`).join(', ')}</CommandCaption>}
      {report.wounded && worldArmyCount(report.wounded) > 0 && <CommandCaption size={11}>Admitted to recovery: {worldArmyCount(report.wounded)}</CommandCaption>}
      {report.killed && <CommandCaption size={11} ink="bad">Permanent losses: {worldArmyCount(report.killed)}</CommandCaption>}
      {report.enemy_killed && <CommandCaption size={11}>Enemy permanent losses: {worldArmyCount(report.enemy_killed)}</CommandCaption>}
      {report.returned_at && <CommandCaption size={11} ink="good">Return complete / {worldArmyCount(report.returned_army ?? emptyWorldArmy())} troops returned</CommandCaption>}
      {report.attack_multiplier != null && <CommandCaption size={11}>{report.kind === 'objective' ? `Contribution x${report.attack_multiplier.toFixed(2)}` : `Attack x${report.attack_multiplier.toFixed(2)} / Defense x${(report.defense_multiplier ?? 1).toFixed(2)}`}{report.stance ? ` / ${report.stance}` : ''}</CommandCaption>}
      {(report.enemy_army || report.enemy_army_min) && report.expires_at && <IntelReport report={report} offset={offset} />}
      {!!report.target_code && <CommandCaption size={10}>{report.target_code}</CommandCaption>}
      {report.wounded && worldArmyCount(report.wounded) > 0 && onHospital && <Btn3D label="Field Hospital" material="teal" size="sm" onPress={onHospital} />}
      {onInventory && ((report.silver_delivered ?? 0) > 0 || drops.length > 0) &&
        <Btn3D label="Open inventory" material="teal" size="sm" onPress={onInventory} />}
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
    {bounds && <><CommandCaption size={11}>{WORLD_ALL_UNITS.filter(u => bounds.low[u] != null && bounds.high[u] != null)
      .map(u => `${bounds.low[u]}-${bounds.high[u]} ${WORLD_UNIT_RULES[u].name}`).join(' / ')}</CommandCaption>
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
function RaidAction({ account, target, power, offset, disabled, onPress, onOpenSettings }: {
  account: WorldAccount; target: WorldEstate; power: number; offset: number; disabled: boolean; onPress: () => void; onOpenSettings: () => void;
}) {
  const now = useScreenNow(10_000) + offset;
  const reason = raidBlockReason(account, target, power, now);
  return <View style={styles.flex}><Btn3D label="Raid" icon={<Swords size={14} color="#FFFFFF" />}
    accessibilityLabel={reason || 'Prepare raid'}
    material="red" size="sm" fullWidth disabled={disabled || !!reason} onPress={onPress} />
    {!!reason && <Caption localize size={10} ink="warn">{reason}</Caption>}
    {reason === RAID_OPT_IN_REQUIRED && !disabled && <Btn3D label="Army Command" material="steel" size="xs" fullWidth onPress={onOpenSettings} />}
  </View>;
}
function EstateBuildings({ ids }: { ids: string[] }) {
  const catalog = useMemo(() => ids.map(id => PROPERTY_CATALOG.find(p => p.id === id)).filter(p => p != null), [ids]);
  if (!catalog.length) return <Caption localize size={10}>Headquarters estate</Caption>;
  return <View style={styles.buildings}>{catalog.map(property => <View key={property.id} style={styles.building}>
    <Image source={property.image} style={styles.buildingImage} resizeMode="contain" /><Caption localize size={9} numberOfLines={2} style={styles.center}>{property.name}</Caption>
  </View>)}</View>;
}
const styles = StyleSheet.create({
  quickMobilizeBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 8, borderRadius: 8, backgroundColor: 'rgba(255, 255, 255, 0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255, 255, 255, 0.16)', gap: 8, marginVertical: 4 },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, resourceWell: { marginHorizontal: 14 }, resources: { flexDirection: 'row', paddingHorizontal: 10, paddingVertical: 10, gap: 12 },
  estateStatus: { flexWrap: 'wrap', gap: 8, paddingHorizontal: 2 },
  formationChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  marchHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 7, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  marchFooter: { paddingHorizontal: 12, paddingVertical: 8, gap: 4, borderTopWidth: StyleSheet.hairlineWidth },
  marchTimeline: { flexDirection: 'row', gap: 8, paddingVertical: 8 },
  resourceValue: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 4 },
  banner: { paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  loading: { padding: 10, flexDirection: 'row', justifyContent: 'center', gap: 8 }, enroll: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, borderBottomWidth: 1 },
  search: { marginHorizontal: 12, marginBottom: 8, paddingHorizontal: 10, minHeight: 42, borderWidth: 1, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, height: 40, fontSize: 13, paddingVertical: 0 }, smallIcon: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  mapEnroll: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, gap: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  enrollCopy: { flex: 1, minWidth: 0 },
  mapToolbar: { position: 'absolute', left: 10, right: 10, top: 8, zIndex: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  mapTitleBand: { flex: 1, minWidth: 0, maxWidth: 330, borderRadius: 23, paddingEnd: 9, flexDirection: 'row', alignItems: 'center', gap: 7,
    backgroundColor: '#19372FE8', borderWidth: StyleSheet.hairlineWidth, borderColor: '#8CA893' },
  mapTitleText: { flex: 1, minWidth: 0, paddingVertical: 2 },
  marchStats: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  marchStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  marchHome: { marginStart: 'auto' },
  coordsBox: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 12,
    backgroundColor: 'rgba(10,18,22,0.72)', borderWidth: 1, borderColor: '#B38A3F' },
  coordsText: { fontWeight: '900' },
  titleSpacer: { width: 0 },
  mapTools: { marginStart: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 },
  mapOverlay: { position: 'absolute', left: 10, right: 10, maxWidth: 440, zIndex: 13 },
  searchResults: { borderWidth: 1, borderRadius: 15, padding: 7, gap: 5, elevation: 6 },
  searchRow: { minHeight: 49, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 9 },
  playerBrowser: { borderWidth: 1, borderRadius: 16, elevation: 6, overflow: 'hidden' },
  regionNotice: { position: 'absolute', left: 12, bottom: 55, maxWidth: '60%', padding: 7, borderRadius: 8 }, inspector: { position: 'absolute', bottom: 12, left: 12, right: 12, maxWidth: 480, borderWidth: 1,borderBottomWidth:3, borderRadius: 16,shadowColor:'#102B22',shadowOffset:{width:0,height:4},shadowOpacity:.24,shadowRadius:6,elevation:8 }, inspectContent: { padding: 12, gap: 10 },
  content: { padding: 14, paddingBottom: 24, gap: 10 }, section: { paddingVertical: 8, gap: 10 }, empty: { paddingVertical: 40, alignItems: 'center', gap: 10 }, center: { textAlign: 'center' },
  report: { marginBottom: 2 }, reportDetails: { gap: 7 },
  buildings: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, building: { width: 68, alignItems: 'center', gap: 3 }, buildingImage: { width: 40, height: 40 },
  incoming: { padding: 10, borderTopWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  confirmLayer: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(9,18,14,0.7)', justifyContent: 'center', padding: 18 },
  confirmWidth: { width: '100%', maxWidth: 440, alignSelf: 'center' }, confirmBox: { padding: 18, gap: 16 },
});
