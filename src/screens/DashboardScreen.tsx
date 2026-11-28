import {
  getPlayerLevel,
  xpLevelPct,
  xpIntoLevel,
  xpLevelSpan,
} from "../data/properties";
import React, { useState, useCallback, useMemo, useRef, useEffect, memo } from "react";
import { useSyncStore } from '../hooks/useCloudSync';
import { useShallow } from "zustand/react/shallow";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useScreenNow } from "../context/ClockContext";
import { BackHandler, View, StyleSheet, ScrollView, Pressable, useWindowDimensions } from "react-native";
import { GameModal as Modal } from "../components/GameModal";
import { SafeAreaView } from "react-native-safe-area-context";
import { Globe, Menu } from "lucide-react-native";
import {
  useGameStore,
  ECONOMIC_PHASES,
  OPERATION_CATALOG,
  RESEARCH_CATALOG,
} from "../store/gameStore";
import { PowerCardWidget } from "../components/PowerCardModal";
import { ProfileModal, AvatarCircle } from "../components/ProfileModal";
import { LeaderboardModal } from "../components/LeaderboardModal";
import { CommsModal } from "../components/CommsModal";
import { OperationsModal, type OperationsSection } from "../components/EmpireOperations";
import { DashboardActivity } from "../components/dashboard/DashboardActivity";
import { RivalStrategyDesk } from "../components/RivalStrategyDesk";
import { DashboardVenues } from "../components/dashboard/DashboardVenues";
import { DashboardRewards } from "../components/dashboard/DashboardRewards";
import { DashboardMarkets } from "../components/dashboard/DashboardMarkets";
import { DashboardSections, type DashboardSection } from "../components/dashboard/DashboardSections";
import { TownHub } from '../components/dashboard/TownHub';
import type { TownWorkRoute } from '../components/dashboard/townWork';
import { PropertyDetailModal } from '../components/PropertyDetailModal';
import { resetTownOnBlur } from '../navigation/townNavigation';
import { TownHud } from '../components/dashboard/TownHud';
import {TownSquareDistrict} from '../components/districts/CivicDistricts';
import { townDestinationRoute, type TownDestination } from '../data/town';
import { IllustratedEmblem } from '../components/ui3d/IllustratedEmblem';
import { GuideViewSwitch } from '../components/GuideViewSwitch';
import { NextStepCard } from '../components/NextStepCard';
import { EmpireHQCard, BossOrderBanner } from '../components/EmpireHQCard';
import { useGuidedView } from '../hooks/useGuidedView';
import { DashboardQuickActions } from "../components/dashboard/DashboardQuickActions";
import { IncomeDrivers } from "../components/IncomeDrivers";
import { VenuePanel } from "../components/world/VenuePanel";
import { WORLD_VENUES, type VenueId, type VenueSection } from "../data/worldVenues";
import type { DashboardDestination } from "../store/dashboardSelector";
import { CloudConflictPanel } from "../components/CloudConflictPanel";
import { DashboardDrawer } from "../components/DashboardDrawer";
import { ControlNetworkModal, ControlNetworkBrief, type ControlSection } from "../components/ControlNetwork";
import { WorldModal } from "../components/world/WorldModal";
import { DashboardInventory } from '../components/dashboard/DashboardInventory';
import { WorldBrief } from "../components/world/WorldBrief";
import { useAuthStore } from "../store/authStore";
import { useWorldInbox } from "../store/worldStore";
import { armyReportGroup, reportIsUnread } from '../data/armyReports';
import { worldArmyCount } from "../data/world";
import type { ArmyItem } from "../data/armyExpedition";
import { armyFocus } from "../lib/armyNavigation";
import { useArmyNavigation } from "../hooks/useArmyNavigation";
import { EventsModal, EventBrief } from "../components/EventsModal";
import { DailySpinModal } from "../components/DailySpinModal";
import SettingsScreen from "./SettingsScreen";
import { ToastPortal, useToast } from "../components/ui/Toast";
import { MarketEventBanner } from "../components/MarketEventBanner";
import { CityChronicleBrief, LivingCityPreview } from './LivingCityScreen';
import { ExecutiveBoardCard } from "../components/executives/ExecutiveBoardCard";
import { NemesisCard } from "../components/NemesisCard";
import { SeasonCard } from "../components/SeasonCard";
import { AnalystCard } from "../components/AnalystCard";
import { RiskBrief } from "../components/RiskDesk";
import { TurboBoostCard } from "../components/TurboBoostCard";
import { GoldCoinsModal } from "../components/GoldCoinsModal";
import {
  NotificationsPanel,
  useNotifBadge,
} from "../components/NotificationsPanel";
import type { NotifTab, NotifFocus } from "../data/notifications";
import { requestFocus } from "../lib/navFocus";
import { fmt, fmtTime, fmtMult } from "../theme/tokens";
import { haptics } from "../theme/haptics";
import { Icons } from "../theme/icons";
import {
  Panel,
  Well,
  Btn3D,
  IconBtn3D,
  Bar3D,
  Slot3D,
  Modal3D,
  Chip3D,
  T3D,
  Title,
  Value,
  ValueSm,
  Caption,
  Label,
  Icon3D,
  Divider3D,
  materials,
  materialForColor,
  glyphOn,
  INK_MATERIAL,
  type MaterialName,
  type InkRole,
  type GlyphName,
} from "../components/ui3d";
import { useSkinThemeName, toggleSkinTheme } from "../theme/skinTheme";
import { ALL_GOALS, formatGoalAmount, getGoalProgress } from "../data/goals";
import { goalProgressState } from "../store/goalSelector";
import { CYCLE_GLYPH } from "./HQScreen";
import { AUCTION_GLYPH } from "./FinanceScreen";
import { empireName } from "../utils/playerName";
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { translateLabel, useLanguage } from '../i18n';
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



// ─── helpers (logic unchanged) ────────────────────────────────────────────────

// Thin aliases over the shared helpers — the XP rate lives in `properties.ts`.
const getLevel = getPlayerLevel;
const xpPct = xpLevelPct;

function getTitle(level: number): string {
  if (level >= 20) return "Tycoon Legend";
  if (level >= 15) return "Mega Billionaire";
  if (level >= 10) return "Property Mogul";
  if (level >= 7) return "Rising Tycoon";
  if (level >= 4) return "Smart Investor";
  if (level >= 2) return "Junior Investor";
  return "Novice Investor";
}

/**
 * The rank mark beside the player's title.
 *
 * ⚠️ Six escalating glyphs, not six `theme/icons` components. It rendered
 * `<TitleIcon size={12} />`, and `Icons.crown` is a `createImageGameIcon`
 * bitmap: `scaleMultiplier` (2.4) inside an unclipped 12px box drew a 29px
 * picture over the 12px rank caption it sits next to. Measured in the browser
 * — the crown was more than twice the height of the words it labelled.
 */
function getTitleGlyph(level: number): GlyphName {
  if (level >= 20) return "crown";
  if (level >= 15) return "gem";
  if (level >= 10) return "property";
  if (level >= 7) return "trending";
  if (level >= 4) return "contract";
  return "coins";
}

// REMOVED: fmtCd() — duplicate of fmtTime() from tokens. All countdown
// displays now use fmtTime(ms) directly.

// Hero money: custom formatter for the large display (not in tokens — proposed extension)
const HERO_TIERS = [
  { threshold: 1e12, suffix: "T" },
  { threshold: 1e9, suffix: "B" },
  { threshold: 1e6, suffix: "M" },
  { threshold: 1e3, suffix: "K" },
];
function fmtHero(n: number): { whole: string; suffix: string; cents: string } {
  const abs = Math.abs(n);
  const prefix = n < 0 ? '-$' : '$';
  for (const { threshold, suffix } of HERO_TIERS) {
    if (abs >= threshold) {
      const val = abs / threshold;
      return {
        whole: `${prefix}${val < 100 ? val.toFixed(1) : Math.round(val).toString()}`,
        suffix,
        cents: "",
      };
    }
  }
  const rounded = Math.round(abs * 100);
  const whole = Math.floor(rounded / 100);
  const cents = String(rounded % 100).padStart(2, "0");
  return {
    whole: `${prefix}${whole.toLocaleString("en-US")}`,
    suffix: "",
    cents: `.${cents}`,
  };
}

/**
 * Cash-on-hand milestone ladder, ×10 a rung.
 *
 * ⚠️ It used to stop at $10B, which is not a late-game number in this economy
 * — prestige only asks for $1B *lifetime*. Past the top rung `find` returned
 * undefined and the fallback re-used the LAST milestone, so the card sat at
 * "Next milestone $10.0B · 100%" pointing at a goal cleared hours ago, and the
 * ETA — `(10B − 50B) / ips` — went negative and printed as `~-0s`. The ladder
 * now runs to $1e18, and `nextMs` is `null` past the end rather than a stale
 * rung, so the exhausted state is rendered instead of faked.
 */
const MILESTONES = [
  1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000, 1_000_000_000,
  10_000_000_000, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18,
];

// ─── component ────────────────────────────────────────────────────────────────

const HeroPanel = memo(function HeroPanel({
  onOpenWallet,
}: {
  onOpenWallet?: () => void;
}) {
  const numMoney = useGameStore((s) => s.money.toNumber());
  const numNw = useGameStore((s) => s.netWorth());
  const numIps = useGameStore((s) => s.incomePerSecond().toNumber());
  const heroMoney = fmtHero(numMoney);
  const nwParts = useGameStore(useShallow((s) => s.netWorthParts()));
  const pctOf = (v: number) => (nwParts.assets > 0 ? Math.round((v / nwParts.assets) * 100) : 0);
  const allocations = [
    {
      label: "Cash",
      value: nwParts.cash,
      color: materials.blue.face[0],
      always: true,
    },
    {
      label: "Property",
      value: nwParts.properties,
      color: materials.green.face[0],
      always: false,
    },
    {
      label: "Stocks",
      value: nwParts.stocks,
      color: materials.gold.face[0],
      always: false,
    },
    {
      label: "Vault",
      value: nwParts.vault,
      color: materials.teal.face[0],
      always: false,
    },
    {
      label: "Fleet",
      value: nwParts.fleet,
      color: materials.orange.face[0],
      always: false,
    },
    {
      label: "Collection",
      value: nwParts.collectibles,
      color: materials.purple.face[0],
      always: false,
    },
  ]
    .filter((a) => a.always || a.value > 0)
    .map((a) => ({
      ...a,
      pct: nwParts.assets > 0 ? pctOf(a.value) : a.label === "Cash" ? 100 : 0,
    }));
  const allocationTotal = allocations.reduce((sum, a) => sum + Math.max(0, a.value), 0);

  const nextMs = MILESTONES.find((m) => numMoney < m) ?? null;
  const prevMs =
    nextMs === null ? 0 : MILESTONES[MILESTONES.indexOf(nextMs) - 1] ?? 0;
  const msPct =
    nextMs === null ? 1 : Math.max(0, Math.min((numMoney - prevMs) / (nextMs - prevMs), 1));
  const msEta =
    nextMs !== null && numIps > 0
      ? fmtTime(((nextMs - numMoney) / numIps) * 1000)
      : null;

  const goldCoins = useGameStore((s) => s.goldCoins);

  return (
    <Panel padding={16} elevation="md" radius={8}>
      <View style={s.heroLabelRow}>
        {/* ⚠️ A `Label` names the thing above it — `soft` (the default)
            underperforms `primary` on a light well by nearly 2:1 in measured
            contrast. Same fix as every other bare `<Label>` on this screen. */}
        <Label localize ink="primary" containerStyle={s.shrink} numberOfLines={1}>
          Cash on hand
        </Label>
        {/*
          ⚠️ THIS CHIP HAD NO PRESS HANDLER.
          `walletOpen` / `setWalletOpen` and `<GoldCoinsModal>` both already
          exist in `DashboardScreen` below — the wallet was fully built and had
          no door into it, which is exactly what the comment that used to sit
          here said ("SetWalletOpen not extracted easily... let's just
          navigate to wallet or dispatch event if we can't"). `onOpenWallet` is
          that door: passed down from the one place that owns the state.
        */}
        <Pressable
          onPress={onOpenWallet}
          disabled={!onOpenWallet}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Open gold coin wallet"
        >
          <Chip3D
            tone="gold"
            iconTone="gold"
            icon={<Icon3D name="coins" size={13} material={glyphOn("gold")} />}
            value={String(goldCoins)}
          />
        </Pressable>
      </View>

      <View style={s.moneyRow}>
        <T3D
          variant="hero"
          size={34}
          ink="money"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {heroMoney.whole}
          {heroMoney.cents}
        </T3D>
        {!!heroMoney.suffix && (
          <T3D variant="hero" size={24} ink="money" style={s.moneySuffix}>
            {heroMoney.suffix}
          </T3D>
        )}
      </View>

      <View style={s.heroMetrics}>
        <View style={s.shrink}><Label localize size={10}>INCOME / SECOND</Label><ValueSm size={18} ink={numIps >= 0 ? 'good' : 'bad'} numberOfLines={1} adjustsFontSizeToFit>{fmt(numIps)}</ValueSm></View>
        <Divider3D height={32} />
        <View style={s.shrink}><Label localize size={10}>NET WORTH</Label><ValueSm size={18} numberOfLines={1} adjustsFontSizeToFit>{fmt(numNw)}</ValueSm></View>
      </View>
      <View style={s.allocation}>
        <View style={s.allocationBar} accessible={false}>
          {allocations.filter(a => a.value > 0).map(a => <View key={a.label}
            style={{ flex: a.value / allocationTotal, backgroundColor: a.color }} />)}
        </View>
        <View style={s.allocRow}>
          {allocations.map((a) => (
            <AllocPill
              key={a.label}
              label={a.label}
              pct={a.pct}
              color={a.color}
            />
          ))}
        </View>
      </View>

      <View style={s.msRow}>
        <Caption localize size={11}>
          {nextMs === null ? "Milestones" : "Next milestone"}
        </Caption>
        <ValueSm localize size={12} ink="money">
          {nextMs === null ? "All cleared" : fmt(nextMs)}
        </ValueSm>
      </View>
      <View style={s.milestoneTrack}>
      <Bar3D
        value={msPct}
        material={nextMs === null ? "gold" : "blue"}
        height={8}
        style={s.flex1}
      />
      <Caption localize size={10} ink="primary">{nextMs === null ? 'Complete' : `${Math.round(msPct * 100)}%`}</Caption>
      </View>
      {msEta && <Caption size={10} containerStyle={s.milestoneEta}><GameLocalizedMessage message="About {{v1}} at current income" values={{ v1: msEta }} /></Caption>}
    </Panel>
  );
});

function InvestigationAlert() {
  const endsAt = useGameStore(s => s.authorityInvestigationEndsAt);
  const now = useScreenNow();
  if (endsAt <= now) return null;
  return <AlertPanel material="red" icon="warning" title="Authorities investigating"
    body={`All property income frozen — clears in ${fmtTime(endsAt - now)}`} />;
}

function SurgeAlert() {
  const surges = useGameStore(s => s.activeSurges);
  const now = useScreenNow();
  const live = surges.filter(s => s.expiresAt > now);
  if (live.length === 0) return null;
  const mult = Math.max(...live.map(s => s.mult));
  const expiresAt = Math.max(...live.map(s => s.expiresAt));
  return <AlertPanel material="gold" icon="bolt" title={`${fmtMult(mult)} Income Surge`}
    body={`Expires in ${fmtTime(expiresAt - now)}`} />;
}

function AuctionPanel() {
  const auction = useGameStore(s => s.activeAuction);
  const placeBid = useGameStore(s => s.placeBid);
  const toast = useToast();
  const now = useScreenNow();
  if (!auction) return null;
  const remaining = Math.max(0, auction.endsAt - now);
  const urgent = remaining < 30_000;
  const npcLeading = auction.bidLeader === "npc";
  const tone: MaterialName = npcLeading ? (urgent ? "red" : "gold") : "green";
  const nextBid = Math.ceil(auction.currentBid * 1.05);
  return (
    <Panel title={auction.name} headerTone={tone}
      titleIcon={<Icon3D name={AUCTION_GLYPH[auction.type]} size={20} material={glyphOn(tone)} flat />}>
      <View style={s.auctionRow}>
        <View style={s.shrink}>
          <ValueSm localize size={13} ink={npcLeading ? (urgent ? "bad" : "warn") : "good"}>
            {npcLeading ? "NPC outbidding you" : "You're winning"}
          </ValueSm>
          <Caption size={11}><GameLocalizedMessage message="{{v1}} remaining" values={{ v1: fmtTime(remaining) }} /></Caption>
        </View>
        {npcLeading && <Btn3D label="BID +5%" sublabel={fmt(nextBid)} material="gold" size="sm"
          glow={urgent} haptic="none" onPress={() => {
            const ok = placeBid(nextBid);
            toast.show(ok
              ? { variant: "success", title: "Bid placed", subtitle: fmt(nextBid) }
              : { variant: "error", title: "Bid declined", subtitle: "Check your cash or auction status" });
          }} />}
      </View>
    </Panel>
  );
}

function IncomeStatCell() {
  const income = useGameStore(s => s.incomePerSecond().toNumber());
  return <StatCell icon="trending" value={fmt(income)} label="Income/sec" ink="good" />;
}

function MaintenanceStatCell() {
  const maintenance = useGameStore(s => s.maintenanceCostPerSecond());
  return maintenance > 0 ? <StatCell icon="trendingDown" value={fmt(maintenance)} label="Maintenance /s" ink="bad" /> : null;
}

function EconomyPhaseCell() {
  const phase = useGameStore(s => s.economicPhase);
  const endsAt = useGameStore(s => s.economicPhaseEndsAt);
  const now = useScreenNow();
  const def = ECONOMIC_PHASES[phase];
  return (
    <Well style={s.flex1} contentStyle={s.statusCell}>
      <Icon3D name={CYCLE_GLYPH[def.id]} size={20} material={materialForColor(def.color, "blue")} />
      <View style={s.shrink}>
        <Label localize size={9} ink="primary">Economy</Label>
        <ValueSm localize size={12} numberOfLines={1}>{def.label}</ValueSm>
      </View>
      <Caption size={10}>{fmtTime(Math.max(0, endsAt - now))}</Caption>
    </Well>
  );
}

function ActiveResearchPanel() {
  const active = useGameStore(s => s.activeResearch);
  const now = useScreenNow();
  if (!active) return null;
  const def = RESEARCH_CATALOG.find(r => r.id === active.id);
  if (!def) return null;
  const remaining = Math.max(0, active.completesAt - now);
  return <TaskPanel icon={<Icon3D name="research" size={20} material="paper" />}
    iconMaterial="blue" label="Researching" name={def.name} meta={fmtTime(remaining)}
    progress={Math.max(0, 1 - remaining / (def.durationSec * 1000))} barMaterial="blue" />;
}

function ActiveOperationsPanels() {
  const operations = useGameStore(s => s.activeOperations);
  const now = useScreenNow();
  return <>{operations.map(op => {
    const def = OPERATION_CATALOG.find(o => o.id === op.id);
    if (!def) return null;
    const remaining = Math.max(0, op.completesAt - now);
    return <TaskPanel key={op.id} icon={<Icon3D name="contract" size={20} material="steel" />}
      iconMaterial="gold" label={`${Math.round(def.riskPct * 100)}% risk · ${fmt(op.payout)}`}
      name={def.name} meta={fmtTime(remaining)}
      progress={Math.max(0, 1 - remaining / (def.durationSec * 1000))} barMaterial="gold" />;
  })}</>;
}

export default function DashboardScreen() {
  useLanguage();
  const { guided } = useGuidedView();
  /**
   * ── selectors ──────────────────────────────────────────────────────────────
   *
   * ⚠️ EVERY LINE HERE IS A LIVE SUBSCRIPTION, SO AN UNUSED ONE IS NOT DEAD CODE
   * ——— IT IS A RE-RENDER TRIGGER FOR OUTPUT THAT DOES NOT EXIST.
   *
   * This block was labelled "(unchanged)" while the screen's cards were
   * extracted into their own memoised components, and 24 of the selectors below
   * it stopped being read. They kept subscribing: most are objects or arrays
   * (`stockHoldings`, `activeRoutes`, `hiredCrew`, `legalNotifications`, …), and
   * zustand compares by reference, so any slice reducer that reassigned one
   * re-rendered this entire 1,100-line screen to display nothing.
   *
   * `npx tsc --noEmit --noUnusedLocals` is what finds these; plain `tsc` does
   * not, because an unused local is legal TypeScript.
   */
  // Derived boolean — only re-renders this screen when the player first
  // crosses $1 T net worth (the prestige threshold).
  const hasTrillion = useGameStore((s) => {
    const n = typeof s.netWorth === 'function' ? s.netWorth() : 0;
    return n >= 1_000_000_000_000;
  });
  const xp = useGameStore((s) => s.xp);
  const ownedProperties = useGameStore((s) => s.ownedProperties);
  const reputation = useGameStore((s) => s.reputation);
  const unlockedRegions = useGameStore((s) => s.unlockedRegions);
  const hiredAdvisors = useGameStore((s) => s.hiredAdvisors);
  const claimedGoalIds = useGameStore((s) => s.claimedGoalIds);
  const loans = useGameStore((s) => s.loans);
  const empireNamee = useGameStore((s) => s.empireNamee);
  const avatarId = useGameStore((s) => s.avatarId);
  const themeName = useSkinThemeName();
  const { width, height } = useWindowDimensions();

  // ── UI state ───────────────────────────────────────────────────────────────
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const squareView=route.params?.view==='square';
  const townView = route.params?.view !== 'overview'&&!squareView;
  // A tab retains its params when it loses focus. Always return to the town
  // after visiting another tab, rather than reopening a stale dashboard subview.
  useEffect(() => resetTownOnBlur(navigation), [navigation]);
  useFocusEffect(useCallback(() => {
    if (townView) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      navigation.setParams({ view: 'town' });
      return true;
    });
    return () => subscription.remove();
  }, [navigation, townView]));
  const [profileOpen, setProfileOpen] = useState(false);
  const saveChoiceOpen = useSyncStore(s => s.choiceOpen);
  useEffect(() => {
    if (saveChoiceOpen) { setProfileOpen(false); setSettingsOpen(false); }
  }, [saveChoiceOpen]);
  const [hasOpenedProfile, setHasOpenedProfile] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [commsOpen, setCommsOpen] = useState(false);
  const [operationsSection, setOperationsSection] = useState<OperationsSection | null>(null);
  const [operationsPropertyId, setOperationsPropertyId] = useState('');
  const [dashboardSection, setDashboardSection] = useState<DashboardSection>('today');
  const dashboardScroll = useRef<ScrollView>(null);
  const dashboardOffset = useRef(0);
  const sectionOffset = useRef(0);
  const changeDashboardSection = useCallback((section: DashboardSection) => {
    setDashboardSection(section);
    // A sticky tab can be pressed far down a long section. Start the next one at its heading.
    if (dashboardOffset.current > sectionOffset.current) {
      dashboardScroll.current?.scrollTo({ y: sectionOffset.current, animated: false });
    }
  }, []);
  const [venueOpen, setVenueOpen] = useState<VenueId | null>(null);
  const [venueSection, setVenueSection] = useState<VenueSection>('manage');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [controlSection, setControlSection] = useState<ControlSection | null>(null);
  const [commsQuery, setCommsQuery] = useState('');
  const [spinModalOpen, setSpinModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  const [worldResources, setWorldResources] = useState(false);
  const [worldLootItem, setWorldLootItem] = useState<ArmyItem>();
  const [townProperty, setTownProperty] = useState<string | null>(null);
  const townUserId = useAuthStore(s => s.user?.id);
  const sharedStep = useWorldInbox(s => {
    if (!townUserId) return undefined;
    if (s.userId !== townUserId || !s.snapshot?.account) return 'join' as const;
    const { account, jobs, mining_receipts } = s.snapshot;
    if (mining_receipts?.length || account.wins + account.losses > 0) return undefined;
    if (account.troops.infantry + account.troops.armor + account.troops.artillery === 0 || jobs.some(job => job.kind === 'train'))
      return 'training' as const;
    return jobs.some(job => job.kind === 'mine') ? undefined : 'explore' as const;
  });
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [worldQuery, setWorldQuery] = useState('');
  const [commsContact, setCommsContact] = useState('');
  const returnToWorldFromComms = useRef(false);
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);
  const notifCount = useNotifBadge();

  const openWorldMap = useCallback(() => {
    setWorldResources(false);
    setWorldLootItem(undefined);
    setWorldQuery('');
    setWorldOpen(true);
  }, []);

  const goTab = useCallback(
    (tab: NotifTab, focus?: NotifFocus) => {
      setNotifPanelOpen(false);
      if (tab === 'Dashboard') { setDashboardSection('today'); navigation.setParams({ view: 'overview' }); }
      if (tab !== 'Dashboard') requestFocus({ tab, focus });
      navigation.navigate(tab, tab !== 'Dashboard' ? { townEntry: focus || undefined } : undefined);
    },
    [navigation]
  );
  const goHQDestination = useCallback((d: { tab: NotifTab; focus?: NotifFocus }) => goTab(d.tab, d.focus), [goTab]);

  const openTownWork = useCallback((action: TownWorkRoute) => {
    haptics.tap();
    if (action.kind === 'property') setTownProperty(action.id);
    else if (action.kind === 'world') openWorldMap();
    else goTab(action.tab, action.focus);
  }, [goTab, openWorldMap]);
  const openOperations = useCallback((section: OperationsSection) => {
    setOperationsPropertyId('');
    setOperationsSection(section);
  }, []);
  const openTownBuilding = useCallback((destination: TownDestination) => {
    if (destination === 'Overview') navigation.setParams({ view: 'square' });
    else { const route = townDestinationRoute(destination); goTab(route.tab, route.focus); }
  }, [navigation, goTab]);
  const openVenue = useCallback((id: VenueId, section: VenueSection = 'manage') => {
    setVenueSection(section);
    setVenueOpen(id);
  }, []);
  const openDashboardDestination = useCallback((destination: DashboardDestination) => {
    if (destination.kind === 'venue') openVenue(destination.id, destination.section);
    else if (destination.kind === 'operations') {
      setOperationsPropertyId(destination.propertyId ?? '');
      setOperationsSection(destination.section);
    } else goTab(destination.tab, destination.focus);
  }, [goTab, openVenue]);

  const level = getLevel(xp);
  const title = getTitle(level);
  const totalProps = Object.values(ownedProperties ?? {}).reduce(
    (acc, p) => acc + p.count,
    0
  );


  // The bell panel lives in components/NotificationsPanel.tsx now — see the
  // note at the top of data/notifications.ts for why 330 lines of
  // `if (…) notifItems.push({…})` inline in this render body was a bug and not
  // just clutter. The badge below polls on its own cheap path.

  // ── render ─────────────────────────────────────────────────────────────────
  const titleGlyph = getTitleGlyph(level);

  return (
    <SafeAreaView style={[s.safe, (townView||squareView) && { maxWidth: '100%' }]} edges={squareView?[]:["top"]}>
      {/* ══ HUD HEADER ══════════════════════════════════════════════════════ */}
      {!townView&&!squareView && <View style={s.headerWrap}>
          <View style={s.hudRow}>
            {/* Avatar → profile */}
            {/* AvatarCircle is itself a 3D surface — don't nest it in a Slot3D. */}
            <Pressable
              onPress={() => {
                haptics.tap();
                setHasOpenedProfile(true);
                setProfileOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
            >
              <AvatarCircle avatarId={avatarId} size={44} />
            </Pressable>

            {/* Identity */}
            <View style={s.hudIdentity}>
              <Value size={17} numberOfLines={1}>
                {empireNamee.trim() ? empireName(empireNamee) : translateLabel('My Empire')}
              </Value>
              <View style={s.hudRankRow}>
                <Icon3D name={titleGlyph} size={12} material="gold" flat />
                <Caption localize size={11} numberOfLines={1} containerStyle={s.shrink}>
                  {title}
                </Caption>
              </View>
            </View>

            {/* Actions */}
            <View style={[s.hudActions, width < 350 && s.hudActionsCompact]}>
              <IconBtn3D
                icon={
                  themeName === "dark" ? (
                    <Icons.sun size={17} color="#FFFFFF" />
                  ) : (
                    <Icons.moon size={16} color="#FFFFFF" />
                  )
                }
                material={themeName === "dark" ? "gold" : "purple"}
                size={36}
                shape="squircle"
                accessibilityLabel="Toggle light/dark skin"
                onPress={toggleSkinTheme}
              />
              <IconBtn3D
                icon={<IllustratedEmblem name="bell" size={28} />}
                material={notifCount > 0 ? "gold" : "steel"}
                size={36}
                shape="squircle"
                badge={notifCount > 0 ? notifCount : undefined}
                glow={notifCount > 0}
                accessibilityLabel="Notifications"
                onPress={() => {
                  haptics.tap();
                  setNotifPanelOpen(true);
                }}
              />
              <IconBtn3D
                icon={<IllustratedEmblem name="globe" size={27} />}
                material="blue"
                size={36}
                shape="squircle"
                accessibilityLabel="Open World Map"
                onPress={openWorldMap}
              />
              <IconBtn3D
                icon={<Menu size={18} color="#FFFFFF" />}
                material="steel"
                size={36}
                shape="squircle"
                accessibilityLabel="Open menu"
                onPress={() => {
                  haptics.tap();
                  setDrawerOpen(true);
                }}
              />
            </View>
          </View>

          {/* XP */}
          <View style={s.xpRow}>
          <Label localize size={10} ink="primary"><GameLocalizedMessage message={"Level {{v1}}"} values={{v1: (level)}} /></Label>
          <Bar3D
            value={xpPct(xp)}
            material="gold"
            height={8}
            style={s.xpBar}
          />
          <Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} XP"} values={{v1: (xpIntoLevel(xp)), v2: (xpLevelSpan(level))}} /></Caption>
          </View>
      </View>}

      {townView ? <TownHub signedIn={Boolean(townUserId)} sharedStep={sharedStep} onWork={openTownWork} paused={worldOpen || inventoryOpen || profileOpen || settingsOpen || saveChoiceOpen || drawerOpen || notifPanelOpen || !!townProperty || commsOpen} onOpen={openTownBuilding} onWorld={openWorldMap} onDaily={()=>goTab('Portfolio','challenges')} onInventory={()=>setInventoryOpen(true)} onReports={()=>goTab('Army','reports')} header={<TownHud
        name={empireNamee.trim()?empireName(empireNamee):translateLabel('My Empire')} avatarId={avatarId}
        title={title} level={level} xp={xp} notifications={notifCount}
        onProfile={()=>{haptics.tap();setHasOpenedProfile(true);setProfileOpen(true);}}
        onNotifications={()=>{haptics.tap();setNotifPanelOpen(true);}}
        onMenu={()=>{haptics.tap();setDrawerOpen(true);}} pinned={<BossOrderBanner onGo={goHQDestination} />} />} /> : squareView ? <TownSquareDistrict onVenue={openVenue} onChronicle={()=>goTab('Empire','city_people')} onRewards={()=>setSpinModalOpen(true)} onOverview={()=>navigation.setParams({view:'overview'})}/> : <ScrollView
        ref={dashboardScroll}
        style={s.scroll}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        stickyHeaderIndices={[1]}
        scrollEventThrottle={32}
        onScroll={event => { dashboardOffset.current = event.nativeEvent.contentOffset.y; }}
      >
        {/* ══ HERO — CASH ON HAND ═══════════════════════════════════════════ */}
        <HeroPanel
          onOpenWallet={() => {
            haptics.tap();
            setWalletOpen(true);
          }}
        />


        <GuideViewSwitch />
        <CloudConflictPanel />
        <InvestigationAlert />
        <RiskBrief />
        <EmpireHQCard onGo={goHQDestination} />
        {guided ? <>
          <EventBrief onOpen={() => setEventsOpen(true)} />
          <DashboardActivity pendingOnly onOpen={openDashboardDestination} />
          <NextStepCard onExplore={() => goTab('Empire')} />
          <DashboardRewards onSpin={() => setSpinModalOpen(true)} />
          <ActiveGoalsCard claimedGoalIds={claimedGoalIds} />
          <Btn3D label="Your businesses" material="blue" onPress={() => goTab('Empire', 'properties')} />
        </> : <>
        <View onLayout={event => { sectionOffset.current = event.nativeEvent.layout.y; }}>
          <DashboardSections active={dashboardSection} onChange={changeDashboardSection} />
        </View>
        <DashboardQuickActions onOpen={openDashboardDestination} />
        <SurgeAlert />

        {dashboardSection === 'today' && <>
          <CityChronicleBrief onOpen={() => goTab('Empire', 'city')} />
          <DashboardRewards onSpin={() => setSpinModalOpen(true)} />
          <View style={s.columns}>
            <View style={s.column}>
              <DashboardActivity onOpen={openDashboardDestination} />
              <RivalStrategyDesk onOperations={setOperationsSection} />
            </View>
            <View style={s.column}>
              <DashboardHeading title="Growth & rewards" icon="star" material="gold" />
              <ActiveGoalsCard claimedGoalIds={claimedGoalIds} />
              <TurboBoostCard />
            </View>
          </View>
          <DashboardVenues onOpen={openVenue} />
          <DashboardHeading title="Command & community" icon="globe" material="blue" />
          <View style={s.columns}>
            <View style={s.column}><EventBrief onOpen={() => setEventsOpen(true)} /><ArmyStatusPanel /></View>
            <View style={s.column}><WorldBrief onOpen={openWorldMap} onOpenArmy={tab => goTab('Army', armyFocus(tab))} /></View>
          </View>
        </>}

        {dashboardSection === 'empire' && <>
          <DashboardHeading title="Your empire" icon="property" material="gold" />
          <LivingCityPreview onOpen={() => goTab('Empire', 'city')} />

        {/* ══ KPI GRID ══════════════════════════════════════════════════════ */}
        <View style={s.kpiGrid}>
          <StatCell
            icon="property"
            value={String(totalProps)}
            label="Properties"
            ink="primary"
          />
          <IncomeStatCell />
          <MaintenanceStatCell />
          <StatCell
            icon="star"
            value={String(Math.round(reputation))}
            label="Reputation"
            ink={reputation >= 70 ? "good" : reputation >= 40 ? "warn" : "bad"}
          />
          {loans.length > 0 && (
            <StatCell
              icon="warning"
              value={fmt(loans.reduce((sum, l) => sum + l.totalDue, 0))}
              label="Active Debt"
              ink="bad"
            />
          )}
        </View>

        {/* ══ STATUS ROW ════════════════════════════════════════════════════ */}
        <View style={s.statusRow}>
          <EconomyPhaseCell />

          <Well style={s.flex1} contentStyle={s.statusCell}>
            <Icon3D name="globe" size={20} material="slate" />
            <View style={s.shrink}>
              <Label localize size={9} ink="primary">
                Regions
              </Label>
              <ValueSm localize size={12} numberOfLines={1}><GameLocalizedMessage message={"{{v1}} unlocked"} values={{v1: (unlockedRegions.length)}} /></ValueSm>
            </View>
            <Caption size={10}><GameLocalizedMessage message="{{v1}} advisors" values={{ v1: hiredAdvisors.length }} /></Caption>
          </Well>
        </View>

        {/* ══ ACTIVE RESEARCH ═══════════════════════════════════════════════ */}
        <ActiveResearchPanel />

        {/* ══ ACTIVE OPERATIONS ═════════════════════════════════════════════ */}
        <ActiveOperationsPanels />

          <IncomeDrivers />
          <DashboardHeading title="Strategy & leadership" icon="crown" material="blue" />
          <View style={s.columns}>
            <View style={s.column}><ControlNetworkBrief /><ExecutiveBoardCard /><PowerCardWidget /></View>
            <View style={s.column}><SeasonCard /><NemesisCard /></View>
          </View>
        </>}

        {dashboardSection === 'markets' && <>
          <DashboardHeading title="Market watch" icon="trending" material="teal" />
          <MarketEventBanner />
          <View style={s.columns}>
            <View style={s.column}><DashboardMarkets onOpen={openDashboardDestination} /></View>
            <View style={s.column}><AuctionPanel /><AnalystCard /></View>
          </View>
          <Btn3D label="Open stock exchange" material="teal" onPress={() => goTab('Empire', 'stocks')} />
        </>}

        {dashboardSection === 'empire' && <>
        {/* ══ LOANS ═════════════════════════════════════════════════════════ */}
        {loans.length > 0 && (
          <AlertPanel
            material="red"
            icon="warning"
            title={`${loans.length} active loan${loans.length > 1 ? "s" : ""}`}
            body="Repay in Profile → Loans to stop the interest drain"
          />
        )}

        {/* ══ PRESTIGE READY ════════════════════════════════════════════════ */}
        {hasTrillion && (
          <AlertPanel
            material="gold"
            icon="crown"
            title="Ready to Prestige"
            body="HQ → Legacy resets your empire for a permanent multiplier"
          />
        )}

        {/* ══ EMPTY STATE ═══════════════════════════════════════════════════ */}
        {totalProps === 0 && (
          <Panel padding={22}>
            <View style={s.emptyBox}>
              <Slot3D
                size={64}
                material="blue"
                icon={<Icon3D name="property" size={30} material="paper" />}
              />
              <Title localize align="center">Build Your Empire</Title>
              <Caption localize align="center">
                Your first property starts a new income stream.
              </Caption>
              <Btn3D label="Find your first property" material="blue" onPress={() => goTab('Empire', 'properties')} />
            </View>
          </Panel>
        )}
        </>}
        </>}
      </ScrollView>}

      {operationsSection && <OperationsModal initialSection={operationsSection} initialPropertyId={operationsPropertyId} onClose={() => setOperationsSection(null)} />}
      {venueOpen && <Modal3D visible title={WORLD_VENUES.find(v => v.id === venueOpen)?.name} maxWidth={600}
        bodyStyle={{ padding: 0, height: Math.max(180, Math.min(640, height - 180)) }} onClose={() => setVenueOpen(null)}>
        <VenuePanel id={venueOpen} initialSection={venueSection}
          onReviewDistrict={() => { setVenueOpen(null); goTab('Empire','city'); }} />
      </Modal3D>}
      {controlSection && <ControlNetworkModal initialSection={controlSection} onClose={() => setControlSection(null)} />}
      {eventsOpen && <EventsModal visible onClose={() => setEventsOpen(false)} onNavigate={goTab} />}

      {/* Mounted only once actually opened. Both are full screens' worth of
          tree (Profile alone pulls in Prestige, DailyBonus, GuestUpgrade and
          two ConfirmDialogs), and they were rendering on every Dashboard
          render while invisible. */}
      {hasOpenedProfile && (
        <ProfileModal
          visible={profileOpen}
          onClose={() => setProfileOpen(false)}
          onOpenSettings={() => {
            setProfileOpen(false);
            setSettingsOpen(true);
          }}
          onOpenEvents={() => { setProfileOpen(false); setEventsOpen(true); }}
          onOpenWorld={() => { setProfileOpen(false); openWorldMap(); }}
          onOpenLeaderboard={() => {
            setProfileOpen(false);
            setLeaderboardOpen(true);
          }}
        />
      )}
      {leaderboardOpen && (
        <LeaderboardModal
          visible
          onClose={() => setLeaderboardOpen(false)}
          onOpenComms={() => { setCommsQuery(''); setLeaderboardOpen(false); setCommsOpen(true); }}
          onContact={username => { setCommsQuery(username); setLeaderboardOpen(false); setCommsOpen(true); }}
        />
      )}
      {drawerOpen && <DashboardDrawer visible onClose={() => setDrawerOpen(false)}
        onOperations={() => openOperations('leases')}
        onControl={() => setControlSection('territory')}
        onEvents={() => setEventsOpen(true)}
        onWorld={openWorldMap}
        onInventory={()=>setInventoryOpen(true)}
        onCommunity={() => { setCommsQuery(''); setCommsContact(''); setCommsOpen(true); }}
        onLeaderboard={() => setLeaderboardOpen(true)}
        onProfile={() => { setHasOpenedProfile(true); setProfileOpen(true); }}
        onSettings={() => setSettingsOpen(true)} />}
      {townProperty && <PropertyDetailModal propertyId={townProperty} immersive onClose={() => setTownProperty(null)} />}
      {worldOpen && <WorldModal initialPlayerCode={worldQuery} initialResources={worldResources} initialLootItem={worldLootItem}
        onClose={() => { setWorldOpen(false); setWorldResources(false); }}
        onCampaign={() => { setWorldOpen(false); goTab('Army', 'campaigns'); }}
        onContact={code => { returnToWorldFromComms.current = true; setCommsQuery(code); setCommsContact(code); setCommsOpen(true); }}
        onOpenProfile={() => { setHasOpenedProfile(true); setProfileOpen(true); }} />}
      {inventoryOpen && <DashboardInventory onClose={()=>setInventoryOpen(false)}
        onOpenProfile={()=>{setInventoryOpen(false);setHasOpenedProfile(true);setProfileOpen(true);}}
        onGenerals={()=>{setInventoryOpen(false);goTab('Army','world_generals');}}
        onExplore={item => { setInventoryOpen(false); openWorldMap(); setWorldResources(true); setWorldLootItem(item); }}
        onLoot={()=>{setInventoryOpen(false);goTab('Crime','loot');}}
        onWorkshop={()=>{setInventoryOpen(false);goTab('Empire','transport');}} />}
      {commsOpen && <CommsModal visible initialQuery={commsQuery} initialContactCode={commsContact} onClose={() => {
        setCommsOpen(false); setCommsContact('');
        if (returnToWorldFromComms.current) {
          returnToWorldFromComms.current = false;
          setWorldQuery(commsContact); setWorldOpen(true);
        }
      }}
        onOpenWorld={code => { returnToWorldFromComms.current = false; setCommsOpen(false); setCommsContact(''); setWorldQuery(code); setWorldOpen(true); }}
        onOpenProfile={() => { setHasOpenedProfile(true); setProfileOpen(true); }} />}
      {spinModalOpen && (
        <DailySpinModal visible onClose={() => setSpinModalOpen(false)} />
      )}
      {settingsOpen && (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => setSettingsOpen(false)}
        >
          <SettingsScreen onBack={() => setSettingsOpen(false)} />
          {/* Settings is only ever presented inside THIS native window, so its
              own "Save to Cloud" toast needs the portal too. */}
          <ToastPortal />
        </Modal>
      )}

      {/* ══ GOLD COINS WALLET ═══════════════════════════════════════════════ */}
      <GoldCoinsModal
        visible={walletOpen}
        onClose={() => setWalletOpen(false)}
      />

      {/* ══ NOTIFICATIONS ═══════════════════════════════════════════════════ */}
      <NotificationsPanel
        visible={notifPanelOpen}
        onClose={() => setNotifPanelOpen(false)}
        onGoTab={goTab}
        onOpenOperations={openOperations}
        onOpenControl={setControlSection}
        onOpenCeoEvent={() => setEventsOpen(true)}
        onOpenWorld={() => { setNotifPanelOpen(false); openWorldMap(); }}
      />
    </SafeAreaView>
  );
}

// ─── local presentational helpers ────────────────────────────────────────────

/** Coloured dot + "Label NN%" — the net-worth allocation pills. */

function DashboardHeading({ title, icon, material }: {
  title: string; icon: GlyphName; material: MaterialName;
}) {
  return <View style={s.sectionHeading}>
    <Icon3D name={icon} size={20} material={material} flat />
    <ValueSm localize size={18} containerStyle={s.shrink}>{title}</ValueSm>
  </View>;
}

function AllocPill({
  label,
  pct,
  color,
}: {
  label: string;
  pct: number;
  color: string;
}) {
  useLanguage();
  return (
    <View style={s.allocPill}>
      <View style={[s.allocDot, { backgroundColor: color }]} />
      <Caption size={11} ink="soft">
        <GameLocalizedMessage message="{{v1}} {{v2}}%" values={{ v1: translateLabel(label), v2: pct }} />
      </Caption>
    </View>
  );
}

/** One cell of the KPI grid. */
/**
 * ⚠️ `Icon3D`, not `theme/icons` — the KPI grid is a ROW that gets compared, and
 * `Icons.income` / `Icons.star` are `createImageGameIcon` BITMAPS: they ignore
 * the `color` prop entirely and fit themselves at 2.4× the requested size with
 * `resizeMode: contain`, so their on-screen height is a function of each PNG's
 * own aspect ratio. Beside a 20px vector they rendered gold and roughly double
 * height, overlapping the value printed beneath. Same defect PortfolioScreen's
 * `Cell` carried, and the same fix: `INK_MATERIAL` makes the mark agree with
 * its own number's ink and match its neighbours' size by construction.
 */
function StatCell({
  icon,
  value,
  label,
  ink,
}: {
  icon: GlyphName;
  value: string;
  label: string;
  ink: InkRole;
}) {
  return (
    <Well style={s.kpiCell} contentStyle={s.kpiInner}>
      <Icon3D name={icon} size={20} material={INK_MATERIAL[ink]} />
      <Value size={17} ink={ink} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Value>
      <Label localize
        size={9}
        ink="primary"
        align="center"
        numberOfLines={2}
        style={s.kpiLabel}
      >
        {label}
      </Label>
    </Well>
  );
}

/**
 * Army status. Only appears once the player actually has an army or something
 * in flight — a brand-new player shouldn't see a war panel on their Dashboard.
 */
function ArmyStatusPanel() {
  const userId = useAuthStore(s => s.user?.id);
  return userId ? <VerifiedArmyStatusPanel userId={userId} /> : <LocalArmyStatusPanel />;
}

function VerifiedArmyStatusPanel({ userId }: { userId: string }) {
  const snapshot = useWorldInbox(s => s.userId === userId ? s.snapshot : null);
  const unreadBattle = useWorldInbox(s => s.userId === userId ? s.snapshot?.reports.filter(r => armyReportGroup(r) === 'battle' && reportIsUnread(r,s.readThrough,s.activityReadThrough)).length ?? 0 : 0);
  const unreadActivity = useWorldInbox(s => s.userId === userId ? s.snapshot?.reports.filter(r => armyReportGroup(r) === 'activity' && reportIsUnread(r,s.readThrough,s.activityReadThrough)).length ?? 0 : 0);
  const openArmy = useArmyNavigation();
  const account = snapshot?.account;
  if (!account) return null;
  const unread = unreadBattle + unreadActivity;
  const wounded = worldArmyCount(account.wounded);
  const deployed = snapshot.jobs.filter(job => ['raid', 'duel', 'spy', 'objective'].includes(job.kind)).length;
  const training = snapshot.jobs.filter(job => job.kind === 'train').reduce((n, job) => n + (job.count ?? 0), 0);
  const incoming = snapshot.incoming.length;
  const subtitle = incoming ? `${incoming} incoming / Home defense ready`
    : deployed ? `${deployed} deployments / ${worldArmyCount(account.troops).toLocaleString()} at home`
      : training ? `${training.toLocaleString()} troops in training`
        : wounded ? `${wounded.toLocaleString()} wounded await treatment` : `${worldArmyCount(account.troops).toLocaleString()} troops ready`;
  return <Panel padding={12}>
    <View style={s.streakRow}>
      <Slot3D size={44} material="orange" icon={<Icon3D name="army" size={22} material="paper" />} />
      <View style={s.shrink}><Value size={15}><GameLocalizedMessage message="Army Power {{v1}}" values={{ v1: fmt(account.power, { noPrefix: true }) }} /></Value>
        <Caption localize size={11}>{subtitle}</Caption><Label localize size={9}>Server verified</Label></View>
      <Btn3D label={incoming ? 'DEFENSE' : unread ? `${unread} NEW` : 'COMMAND'} material={incoming ? 'red' : unread ? 'green' : 'blue'} size="sm"
        onPress={() => openArmy(unread && !incoming ? unreadBattle ? 'reports' : 'activity' : 'forces', wounded && !incoming && !unread ? 'medical' : 'command')} />
    </View>
  </Panel>;
}

function LocalArmyStatusPanel() {
  const navigation = useNavigation<any>();
  const armyPower = useGameStore((s) => s.armyPower);
  const troops = useGameStore((s) => s.troops);
  const activeMarch = useGameStore((s) => s.activeMarch);
  const additionalMarches = useGameStore((s) => s.additionalMarches);
  const trainingQueue = useGameStore((s) => s.trainingQueue);
  const battleReports = useGameStore((s) => s.battleReports);
  const hospital = useGameStore((s) => s.hospital);

  const totalTroops = Object.values(troops ?? {}).reduce((a, b) => a + b, 0);
  const busy = !!activeMarch || trainingQueue.length > 0;
  if (totalTroops === 0 && !busy) return null;

  const unread = battleReports.filter((r) => !r.read).length;
  const wounded = Object.values(hospital ?? {}).reduce((a, b) => a + b, 0);

  const subtitle = activeMarch
    ? additionalMarches.length > 0
      ? `${1 + additionalMarches.length} operations in the field`
      : `Marching on ${activeMarch.targetName}`
    : trainingQueue.length > 0
    ? `${trainingQueue
        .reduce((n, b) => n + b.count, 0)
        .toLocaleString()} in training`
    : wounded > 0
    ? `${wounded.toLocaleString()} wounded need treatment`
    : `${totalTroops.toLocaleString()} troops standing by`;

  return (
    <Panel padding={12}>
      <View style={s.streakRow}>
        <Slot3D
          size={44}
          material="orange"
          icon={<Icon3D name="army" size={22} material="paper" />}
        />
        <View style={s.shrink}>
          <Value size={15}>
            <GameLocalizedMessage message="Army Power {{v1}}" values={{ v1: fmt(armyPower(), { noPrefix: true }) }} />
          </Value>
          <Caption localize size={11}>{subtitle}</Caption>
        </View>
        <Btn3D
          label={unread > 0 ? `${unread} NEW` : "COMMAND"}
          material={unread > 0 ? "green" : "blue"}
          size="sm"
          onPress={() => { requestFocus({tab:'Army'}); navigation.navigate("Army",{townEntry:undefined}); }}
        />
      </View>
    </Panel>
  );
}

const ActiveGoalsCard = React.memo(function ActiveGoalsCard({
  claimedGoalIds,
}: {
  claimedGoalIds: string[];
}) {
  // Evaluated only on a coarse 5s clock instead of every 1s tick
  const now5s = useScreenNow(5_000);
  const toast = useToast();
  const navigation = useNavigation<any>();
  const activeGoals = useMemo(() => {
    const progressState = goalProgressState(useGameStore.getState());
    return ALL_GOALS.filter((g) => !claimedGoalIds.includes(g.id))
      .map((g) => ({ ...g, progress: getGoalProgress(g, progressState) }))
      .filter((g) => g.progress > 0)
      .sort((a, b) => Math.min(1, b.progress / b.targetValue) - Math.min(1, a.progress / a.targetValue))
      .slice(0, 3);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- This sampling key refreshes a getState() snapshot without subscribing the whole screen to every tick.
  }, [claimedGoalIds, now5s]);

  if (activeGoals.length === 0) return null;

  return (
    <Panel
      title="Your next milestones"
      titleIcon={<Icon3D name="target" size={18} material="paper" flat />}
      flush
    >
      {activeGoals.map((goal, i) => {
        const pct = Math.min(goal.progress / goal.targetValue, 1);
        return (
          <Panel.Row key={goal.id} first={i === 0}>
            <View style={s.goalTop}>
              <ValueSm localize size={14} containerStyle={s.shrink}>
                {goal.title}
              </ValueSm>
              <ValueSm size={13} ink="money">
                {fmt(goal.rewardCash)}
              </ValueSm>
            </View>
            <Caption localize size={11} style={s.goalDesc}>
              {goal.description}
            </Caption>
            <Bar3D
              value={pct}
              material="green"
              height={18}
              label={`${formatGoalAmount(
                goal,
                Math.min(goal.progress, goal.targetValue)
              )} / ${formatGoalAmount(goal, goal.targetValue)}  ·  ${Math.round(
                pct * 100
              )}%`}
            />
            {pct >= 1 && <Btn3D label="Claim milestone" sublabel={`${fmt(goal.rewardCash)} + ${goal.rewardXP} XP`} material="green" size="sm"
              style={s.goalClaim} haptic="none" onPress={() => {
                const before = useGameStore.getState();
                if (before.claimedGoalIds.includes(goal.id)) return;
                before.claimGoal(goal.id);
                const claimed = useGameStore.getState().claimedGoalIds.includes(goal.id);
                toast.show(claimed ? { variant: 'success', title: goal.title, amount: goal.rewardCash, subtitle: `+${goal.rewardXP} XP`, dismissAfter: 1500 }
                  : { variant: 'info', title: 'Milestone not ready', dismissAfter: 1500 });
              }} />}
          </Panel.Row>
        );
      })}
      <View style={s.goalsFooter}><Btn3D label="All milestones" material="steel" size="sm" onPress={() => {
        requestFocus({ tab: 'Portfolio', focus: 'goals' }); navigation.navigate('Portfolio',{townEntry:'goals'});
      }} /></View>
    </Panel>
  );
});

/** Severity banner — icon medallion, copy, coloured header band. */
function AlertPanel({
  material,
  icon,
  title,
  body,
}: {
  material: MaterialName;
  icon: GlyphName;
  title: string;
  body: string;
}) {
  return (
    <Panel padding={12}>
      <View style={s.alertRow}>
        <Slot3D
          size={40}
          material={material}
          icon={<Icon3D name={icon} size={19} material={glyphOn(material)} />}
        />
        <View style={s.shrink}>
          <ValueSm localize size={14} numberOfLines={1}>
            {title}
          </ValueSm>
          <Caption localize size={11}>{body}</Caption>
        </View>
      </View>
    </Panel>
  );
}

/** Timed task card — research, operations. */
function TaskPanel({
  icon,
  iconMaterial,
  label,
  name,
  meta,
  progress,
  barMaterial,
}: {
  icon: React.ReactNode;
  iconMaterial: MaterialName;
  label: string;
  name: string;
  meta: string;
  progress: number;
  barMaterial: MaterialName;
}) {
  return (
    <Panel padding={12}>
      <View style={s.taskRow}>
        <Slot3D size={40} material={iconMaterial} icon={icon} />
        <View style={s.shrink}>
          <Label localize size={9} ink="primary">
            {label}
          </Label>
          <ValueSm localize size={14} numberOfLines={1}>
            {name}
          </ValueSm>
        </View>
        <ValueSm size={13} ink="money">
          {meta}
        </ValueSm>
      </View>
      <Bar3D
        value={progress}
        material={barMaterial}
        height={16}
        style={s.taskBar}
      />
    </Panel>
  );
}

// ─── styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safe: { flex: 1, width: '100%', maxWidth: 960, alignSelf: 'center' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 36, gap: 12 },

  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  // The wallet keeps its intrinsic width; the cash label takes the rest.
  heroLabelRow: { flexDirection: "row", alignItems: "center", gap: 8 },

  // HUD header
  headerWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  hudRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  hudIdentity: { flex: 1, minWidth: 0, gap: 3 },
  hudRankRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  hudActions: { flexDirection: "row", gap: 6, flexShrink: 0 },
  hudActionsCompact: { width: 90, flexWrap: "wrap" },
  xpRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
  xpBar: { flex: 1 },

  // Hero
  moneyRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
    marginTop: 2,
    marginBottom: 10,
  },
  moneySuffix: { marginLeft: 1 },
  heroMetrics: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 12 },
  allocation: { gap: 7 },
  allocationBar: { height: 5, flexDirection: 'row', borderRadius: 3, overflow: 'hidden', gap: 2 },
  milestoneTrack: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  milestoneEta: { marginTop: 4 },
  allocRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  allocPill: { flexDirection: "row", alignItems: "center", gap: 5 },
  allocDot: { width: 7, height: 7, borderRadius: 4 },
  msRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 12,
    marginBottom: 6,
  },

  // Auction
  auctionRow: { flexDirection: "row", alignItems: "center", gap: 10 },

  // KPI
  kpiGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  kpiCell: { flexGrow: 1, flexBasis: "22%", minWidth: 78 },
  // Reserve a two-line label slot so long KPI names cannot shift the grid.
  kpiInner: {
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 4,
    gap: 4,
  },
  kpiLabel: { letterSpacing: 0, minHeight: 26 },

  // Status
  statusRow: { flexDirection: "row", gap: 8 },
  columns: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: 16 },
  column: { flexGrow: 1, flexBasis: 300, minWidth: 0, gap: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, paddingBottom: 2 },
  statusCell: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },

  // Alerts / tasks
  alertRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  taskRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  taskBar: { marginTop: 10 },

  // Goals
  goalTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  goalDesc: { marginTop: 1, marginBottom: 8 },
  goalClaim: { marginTop: 10 },
  goalsFooter: { padding: 12 },

  // Streak
  streakRow: { flexDirection: "row", alignItems: "center", gap: 12 },

  // Empty
  emptyBox: { alignItems: "center", gap: 10, paddingVertical: 8 },

});
