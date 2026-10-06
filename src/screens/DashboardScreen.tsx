import {
  getPlayerLevel,
  xpLevelPct,
  xpIntoLevel,
  xpLevelSpan,
  getPropertyBaseNetPerSecond,
} from "../data/properties";
import React, { useState, useCallback, useMemo, memo } from "react";
import { useNavigation } from "@react-navigation/native";
import { useScreenNow } from "../context/ClockContext";
import { View, StyleSheet, ScrollView, Pressable, Modal, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Globe, Menu } from "lucide-react-native";
import {
  useGameStore,
  PROPERTY_CATALOG,
  STOCK_CATALOG,
  ECONOMIC_PHASES,
  OPERATION_CATALOG,
  RESEARCH_CATALOG,
} from "../store/gameStore";
import { PowerCardWidget } from "../components/PowerCardModal";
import { ProfileModal, AvatarCircle } from "../components/ProfileModal";
import { LeaderboardModal } from "../components/LeaderboardModal";
import { CommsModal } from "../components/CommsModal";
import { OperationsModal, OperationsBrief, type OperationsSection } from "../components/EmpireOperations";
import { CloudConflictPanel } from "../components/CloudConflictPanel";
import { DashboardDrawer } from "../components/DashboardDrawer";
import { ControlNetworkModal, ControlNetworkBrief, type ControlSection } from "../components/ControlNetwork";
import { WorldModal } from "../components/world/WorldModal";
import { WorldBrief } from "../components/world/WorldBrief";
import { useAuthStore } from "../store/authStore";
import { useWorldInbox } from "../store/worldStore";
import { worldArmyCount } from "../data/world";
import { armyFocus } from "../lib/armyNavigation";
import { useArmyNavigation } from "../hooks/useArmyNavigation";
import { EventsModal, EventBrief } from "../components/EventsModal";
import { DailySpinModal } from "../components/DailySpinModal";
import SettingsScreen from "./SettingsScreen";
import { ToastPortal, useToast } from "../components/ui/Toast";
import { MarketEventBanner } from "../components/MarketEventBanner";
import { EmpireCity } from "../components/city";
import { ExecutiveBoardCard } from "../components/executives/ExecutiveBoardCard";
import { NemesisCard } from "../components/NemesisCard";
import { SeasonCard } from "../components/SeasonCard";
import { AnalystCard } from "../components/AnalystCard";
import { TodaysBriefingCard } from "../components/TodaysBriefingCard";
import { RiskBrief } from "../components/RiskDesk";
import { TurboBoostCard } from "../components/TurboBoostCard";
import { GoldCoinsModal } from "../components/GoldCoinsModal";
import {
  NotificationsPanel,
  useNotifBadge,
} from "../components/NotificationsPanel";
import type { NotifTab, NotifFocus } from "../data/notifications";
import { requestFocus } from "../lib/navFocus";
import { fmt, fmtIPS, fmtTime, fmtMult } from "../theme/tokens";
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
  Body,
  Caption,
  Label,
  Icon3D,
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
  for (const { threshold, suffix } of HERO_TIERS) {
    if (n >= threshold) {
      const val = n / threshold;
      return {
        whole: `$${val < 100 ? val.toFixed(1) : Math.round(val).toString()}`,
        suffix,
        cents: "",
      };
    }
  }
  const abs = Math.abs(n);
  const whole = Math.floor(abs);
  const cents = String(Math.round((abs - whole) * 100)).padStart(2, "0");
  return {
    whole: `$${whole.toLocaleString("en-US")}`,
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
  const money = useGameStore((s) => s.money);
  const nw = useGameStore((s) => s.netWorth());
  const numMoney =
    typeof money === "number" ? money : (money as any).toNumber?.() ?? 0;
  const numNw = typeof nw === "number" ? nw : (nw as any).toNumber?.() ?? 0;
  const ips = useGameStore((s) => s.incomePerSecond());
  const numIps = typeof ips === "number" ? ips : (ips as any).toNumber?.() ?? 0;
  const heroMoney = fmtHero(numMoney);
  const nwParts = useGameStore((s) => s.netWorthParts());
  const pctOf = (v: number) => (numNw > 0 ? Math.round((v / numNw) * 100) : 0);
  const allocations = [
    {
      label: "Cash",
      value: nwParts.cash,
      color: materials.blue.face[0],
      always: true,
    },
    {
      label: "Props",
      value: nwParts.properties,
      color: materials.green.face[0],
      always: true,
    },
    {
      label: "Stocks",
      value: nwParts.stocks,
      color: materials.gold.face[0],
      always: true,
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
  ]
    .filter((a) => a.always || a.value > 0)
    .map((a) => ({
      ...a,
      pct: numNw > 0 ? pctOf(a.value) : a.label === "Cash" ? 100 : 0,
    }));

  const nextMs = MILESTONES.find((m) => numMoney < m) ?? null;
  const prevMs =
    nextMs === null ? 0 : MILESTONES[MILESTONES.indexOf(nextMs) - 1] ?? 0;
  const msPct =
    nextMs === null ? 1 : Math.min((numMoney - prevMs) / (nextMs - prevMs), 1);
  const msEta =
    nextMs !== null && numIps > 0
      ? fmtTime(((nextMs - numMoney) / numIps) * 1000)
      : null;

  const empireNamee = useGameStore((s) => s.empireNamee);
  const goldCoins = useGameStore((s) => s.goldCoins);

  return (
    <Panel padding={16} elevation="lg">
      <View style={s.heroLabelRow}>
        {/* ⚠️ A `Label` names the thing above it — `soft` (the default)
            underperforms `primary` on a light well by nearly 2:1 in measured
            contrast. Same fix as every other bare `<Label>` on this screen. */}
        <Label ink="primary" containerStyle={s.shrink} numberOfLines={1}>
          {empireNamee ? `${empireNamee} · ` : ""}Cash on hand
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
          size={40}
          ink="money"
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {heroMoney.whole}
          {heroMoney.cents}
        </T3D>
        {!!heroMoney.suffix && (
          <T3D variant="hero" size={26} ink="money" style={s.moneySuffix}>
            {heroMoney.suffix}
          </T3D>
        )}
      </View>

      <Well contentStyle={s.allocWell}>
        <View style={s.allocRow}>
          {allocations.map((a) => (
            <AllocPill
              key={a.label}
              label={a.label}
              pct={a.pct}
              color={a.color}
            />
          ))}
          <ValueSm size={13} ink="soft">
            {fmt(numNw)}
          </ValueSm>
        </View>
      </Well>

      <View style={s.msRow}>
        <Caption size={11}>
          {nextMs === null ? "Milestones" : "Next milestone"}
        </Caption>
        <ValueSm size={12} ink="money">
          {nextMs === null ? "All cleared" : fmt(nextMs)}
        </ValueSm>
      </View>
      <Bar3D
        value={msPct}
        material={nextMs === null ? "gold" : "blue"}
        height={20}
        label={
          nextMs === null
            ? "Top of the ladder"
            : `${Math.round(msPct * 100)}%${msEta ? `  ·  ~${msEta}` : ""}`
        }
      />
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
          <ValueSm size={13} ink={npcLeading ? (urgent ? "bad" : "warn") : "good"}>
            {npcLeading ? "NPC outbidding you" : "You're winning"}
          </ValueSm>
          <Caption size={11}>{fmtTime(remaining)} remaining</Caption>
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

function EconomyPhaseCell() {
  const phase = useGameStore(s => s.economicPhase);
  const endsAt = useGameStore(s => s.economicPhaseEndsAt);
  const now = useScreenNow();
  const def = ECONOMIC_PHASES[phase];
  return (
    <Well style={s.flex1} contentStyle={s.statusCell}>
      <Icon3D name={CYCLE_GLYPH[def.id]} size={20} material={materialForColor(def.color, "blue")} />
      <View style={s.shrink}>
        <Label size={9} ink="primary">Economy</Label>
        <ValueSm size={12} numberOfLines={1}>{def.label}</ValueSm>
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
  const maintenanceCostPerSecond = useGameStore(
    (s) => s.maintenanceCostPerSecond
  );
  const stockPrices = useGameStore((s) => s.stockPrices);
  const enterprises = useGameStore((s) => s.enterprises);
  const dailyStreak = useGameStore((s) => s.dailyStreak);
  const reputation = useGameStore((s) => s.reputation);
  const unlockedRegions = useGameStore((s) => s.unlockedRegions);
  const hiredAdvisors = useGameStore((s) => s.hiredAdvisors);
  const claimedGoalIds = useGameStore((s) => s.claimedGoalIds);
  const loans = useGameStore((s) => s.loans);
  const exposure = useGameStore((s) => s.exposure || 0);
  const claimDailyBonus = useGameStore((s) => s.claimDailyBonus);
  const isDailyBonusReady = useGameStore((s) => s.isDailyBonusReady);
  const isDailySpinReady = useGameStore((s) => s.isDailySpinReady);
  const empireNamee = useGameStore((s) => s.empireNamee);
  const avatarId = useGameStore((s) => s.avatarId);
  const toast = useToast();
  const themeName = useSkinThemeName();
  const { width } = useWindowDimensions();

  // ── UI state ───────────────────────────────────────────────────────────────
  const navigation = useNavigation<any>();
  const [profileOpen, setProfileOpen] = useState(false);
  const [hasOpenedProfile, setHasOpenedProfile] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [commsOpen, setCommsOpen] = useState(false);
  const [operationsSection, setOperationsSection] = useState<OperationsSection | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [controlSection, setControlSection] = useState<ControlSection | null>(null);
  const [commsQuery, setCommsQuery] = useState('');
  const [spinModalOpen, setSpinModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [worldOpen, setWorldOpen] = useState(false);
  const [worldQuery, setWorldQuery] = useState('');
  const [commsContact, setCommsContact] = useState('');
  const [notifPanelOpen, setNotifPanelOpen] = useState(false);
  const notifCount = useNotifBadge();

  const openWorldMap = useCallback(() => {
    setWorldQuery('');
    setWorldOpen(true);
  }, []);

  const goTab = useCallback(
    (tab: NotifTab, focus?: NotifFocus) => {
      setNotifPanelOpen(false);
      if (focus) requestFocus({ tab, focus });
      navigation.navigate(tab);
    },
    [navigation]
  );

  const maintenance = maintenanceCostPerSecond();
  const level = getLevel(xp);
  const title = getTitle(level);
  const totalProps = Object.values(ownedProperties ?? {}).reduce(
    (acc, p) => acc + p.count,
    0
  );


  const dailyReady = isDailyBonusReady();
  const spinReady = isDailySpinReady();

  /**
   * ⚠️ MEMOISED: this render body runs EVERY SECOND.
   *
   * `metaSlice.tick()` writes `money: s.money.add(earned)` on a 1s interval and
   * `.add()` returns a new Decimal even when `earned` is 0, so `s.money`
   * selected above re-renders this screen once a second for every player.
   *
   * This walk is O(owned x catalog) — a `PROPERTY_CATALOG.find` per owned
   * property — plus a `Math.pow`, two tier-set lookups and a sort. None of it
   * depends on the clock or on cash: it moves only when the player BUYS
   * something, which is what the dep list says.
   */
  const topPerformers = useMemo(
    () =>
      Object.values(ownedProperties ?? {})
        .map((owned) => {
          const def = PROPERTY_CATALOG.find((p) => p.id === owned.id);
          if (!def) return null;
          const isEnt = enterprises.includes(owned.id);
          return { def, owned, income: getPropertyBaseNetPerSecond(def, owned, isEnt) };
        })
        .filter(Boolean)
        .sort((a, b) => b!.income - a!.income)
        .slice(0, 3) as {
        def: (typeof PROPERTY_CATALOG)[0];
        owned: any;
        income: number;
      }[],
    [ownedProperties, enterprises]
  );

  /** Same reason as `topPerformers`: this moves on the stock tick, not the clock. */
  const movers = useMemo(
    () =>
      STOCK_CATALOG.map((s) => {
        const sp = stockPrices[s.id];
        if (!sp || sp.history.length < 2) return null;
        const change = ((sp.price - sp.history[0]) / sp.history[0]) * 100;
        return { ...s, change };
      })
        .filter(Boolean)
        .sort((a, b) => Math.abs(b!.change) - Math.abs(a!.change))
        .slice(0, 4) as any[],
    [stockPrices]
  );


  // The bell panel lives in components/NotificationsPanel.tsx now — see the
  // note at the top of data/notifications.ts for why 330 lines of
  // `if (…) notifItems.push({…})` inline in this render body was a bug and not
  // just clutter. The badge below polls on its own cheap path.

  // ── render ─────────────────────────────────────────────────────────────────
  const titleGlyph = getTitleGlyph(level);

  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      {/* ══ HUD HEADER ══════════════════════════════════════════════════════ */}
      <View style={s.headerWrap}>
        <Panel padding={10} elevation="md">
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
              <AvatarCircle avatarId={avatarId} size={52} />
            </Pressable>

            {/* Identity */}
            <View style={s.hudIdentity}>
              <Value size={16} numberOfLines={1}>
                {empireName(empireNamee)}
              </Value>
              {/* The level moved to the XP bar's own label (below). It used to
                  sit here as a Chip3D, which cost this 144px-wide column a
                  fixed ~50px and left the rank title 70px — measured on a
                  360dp phone, that clipped 5 of the 7 titles ("Mega
                  Billionaire" needed 81px). The bar underneath had spare room
                  and is where the level actually belongs: next to the XP that
                  earns it. */}
              <View style={s.hudRankRow}>
                <Icon3D name={titleGlyph} size={12} material="gold" flat />
                <Caption size={11} numberOfLines={1} containerStyle={s.shrink}>
                  {title}
                </Caption>
              </View>
            </View>

            {/* Actions */}
            <View style={[s.hudActions, width < 440 && s.hudActionsCompact]}>
              <IconBtn3D
                icon={
                  themeName === "dark" ? (
                    <Icons.sun size={17} color="#FFFFFF" />
                  ) : (
                    <Icons.moon size={16} color="#FFFFFF" />
                  )
                }
                material={themeName === "dark" ? "gold" : "purple"}
                size={38}
                shape="squircle"
                accessibilityLabel="Toggle light/dark skin"
                onPress={toggleSkinTheme}
              />
              <IconBtn3D
                icon={<Icons.bell size={17} color="#FFFFFF" />}
                material={notifCount > 0 ? "gold" : "steel"}
                size={38}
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
                icon={<Globe size={18} color="#FFFFFF" />}
                material="blue"
                size={38}
                shape="squircle"
                accessibilityLabel="Open World Map"
                onPress={openWorldMap}
              />
              <IconBtn3D
                icon={<Menu size={18} color="#FFFFFF" />}
                material="steel"
                size={38}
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
          <Bar3D
            value={xpPct(xp)}
            material="gold"
            height={16}
            label={`LV ${level} · ${xpIntoLevel(xp)} / ${xpLevelSpan(
              level
            )} XP`}
            style={s.xpBar}
          />
        </Panel>
      </View>

      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ══ HERO — CASH ON HAND ═══════════════════════════════════════════ */}
        <HeroPanel
          onOpenWallet={() => {
            haptics.tap();
            setWalletOpen(true);
          }}
        />


        <View style={{ paddingHorizontal: 16 }}>
          <TodaysBriefingCard />
          <RiskBrief />
          <CloudConflictPanel />
          <OperationsBrief />
          <ControlNetworkBrief />
        </View>

        {/* ══ THE ANALYST ═══════════════════════════════════════════════════
            Directly under the cash hero: the money, then the single best thing
            to do with it. Every other surface on this screen reports state;
            this one answers the question the player actually has. Hidden until
            two property lines exist — with one move available there is no
            decision to help with. Owns its own 5s clock, and memoises the
            expensive half on the ownership maps — see AnalystCard.tsx. */}
        {/* == 2x TURBO ================================================
            Between the cash figure and the advice on spending it: turbo is
            the one thing on this screen that changes the number directly
            above it. It hides itself until a property exists -- doubling an
            income of zero is an offer to watch a video for nothing. */}
        <TurboBoostCard />

        <AnalystCard />

        {/* ══ THE CITY ══════════════════════════════════════════════════════
            The number you earn, the advice on spending it, then the thing you
            already spent it on. EmpireCity owns its own clock subscription
            (60s) — do NOT hoist a useNow() up here for it. */}
        <EmpireCity />

        {/* ══ THE NEMESIS ═══════════════════════════════════════════════════
            Directly under the city on purpose: what you built, then the man
            taking a cut of it. Renders nothing until Vale introduces himself. */}
        <NemesisCard />

        <View style={{ marginTop: 12 }} />
        <ExecutiveBoardCard />

        {/* ══ WEEKLY SEASON ══════════════════════════════════════════════════ */}
        <SeasonCard />

        {/* ══ DAILY STREAK ══════════════════════════════════════════════════ */}
        {dailyStreak > 0 && (
          <Panel padding={12}>
            <View style={s.streakRow}>
              <Slot3D
                size={44}
                material="gold"
                icon={
                  <Icon3D name="sparkle" size={22} material={glyphOn("gold")} />
                }
              />
              <View style={s.shrink}>
                <Value size={15}>{dailyStreak}-Day Streak</Value>
                <Caption size={11}>Log in daily for bigger rewards</Caption>
              </View>
              {dailyReady && (
                <Btn3D
                  label="CLAIM"
                  material="green"
                  size="sm"
                  glow
                  haptic="none"
                  onPress={() => {
                    const earned = claimDailyBonus();
                    toast.show(earned > 0
                      ? { variant: "success", title: "Daily bonus claimed", amount: earned }
                      : { variant: "info", title: "Daily bonus already claimed" });
                  }}
                />
              )}
            </View>
          </Panel>
        )}

        {/* ══ DAILY SPIN ════════════════════════════════════════════════════ */}
        <Panel padding={12}>
          <View style={s.streakRow}>
            <Slot3D
              size={44}
              material="purple"
              icon={<Icon3D name="dice" size={22} material="paper" />}
            />
            <View style={s.shrink}>
              <Value size={15}>Daily Spin</Value>
              <Caption size={11}>
                {spinReady
                  ? "One free spin — cash, XP, or a rare prestige token"
                  : "Come back tomorrow for another spin"}
              </Caption>
            </View>
            {spinReady && (
              <Btn3D
                label="SPIN"
                material="green"
                size="sm"
                glow
                haptic="success"
                onPress={() => setSpinModalOpen(true)}
              />
            )}
          </View>
        </Panel>

        {/* ══ ALERT BANNERS ═════════════════════════════════════════════════ */}
        <InvestigationAlert />

        <EventBrief onOpen={() => setEventsOpen(true)} />
        <WorldBrief onOpen={openWorldMap} onOpenArmy={tab => goTab('Army', armyFocus(tab))} />
        <MarketEventBanner />

        <SurgeAlert />

        {/* ══ AUCTION ═══════════════════════════════════════════════════════ */}
        <AuctionPanel />

        <PowerCardWidget />

        {/* ══ KPI GRID ══════════════════════════════════════════════════════ */}
        <View style={s.kpiGrid}>
          <StatCell
            icon="property"
            value={String(totalProps)}
            label="Properties"
            ink="primary"
          />
          <IncomeStatCell />
          {maintenance > 0 && (
            <StatCell
              icon="trendingDown"
              value={fmt(maintenance)}
              label="Maintenance"
              ink="bad"
            />
          )}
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
              <Label size={9} ink="primary">
                Regions
              </Label>
              <ValueSm size={12} numberOfLines={1}>
                {unlockedRegions.length} unlocked
              </ValueSm>
            </View>
            <Caption size={10}>{hiredAdvisors.length} adv</Caption>
          </Well>
        </View>

        {/* ══ ACTIVE RESEARCH ═══════════════════════════════════════════════ */}
        <ActiveResearchPanel />

        {/* ══ ACTIVE OPERATIONS ═════════════════════════════════════════════ */}
        <ActiveOperationsPanels />

        {/* ══ ACTIVE GOALS ══════════════════════════════════════════════════ */}
        <ActiveGoalsCard claimedGoalIds={claimedGoalIds} />

        {/* ══ MARKET TICKER ═════════════════════════════════════════════════ */}
        {movers.length > 0 && (
          <Panel
            title="Market"
            titleIcon={
              <Icon3D name="trending" size={18} material="paper" flat />
            }
            padding={12}
          >
            <View style={s.tickerRow}>
              {movers.map((m) => {
                const up = m.change >= 0;
                return (
                  <View key={m.ticker} style={s.tickerCell}>
                    <Label size={10} ink="primary">
                      {m.ticker}
                    </Label>
                    <View style={s.tickerChange}>
                      {/*
                        ⚠️ `Icons.arrowUp` / `Icons.arrowDown` are
                        `createImageGameIcon` bitmaps — they ignore the `color`
                        prop entirely and fit at 2.4× the requested size, so
                        the direction arrow rendered at a different effective
                        size than the vector marks everywhere else on this
                        screen. `INK_MATERIAL` keeps the arrow's tint locked to
                        the percentage figure beside it in both themes, the
                        same fix `PortfolioScreen`'s `Cell` and this file's own
                        `StatCell` already apply.
                      */}
                      <Icon3D
                        name={up ? "trending" : "trendingDown"}
                        size={13}
                        material={INK_MATERIAL[up ? "good" : "bad"]}
                        flat
                      />
                      <ValueSm size={13} ink={up ? "good" : "bad"}>
                        {Math.abs(m.change).toFixed(1)}%
                      </ValueSm>
                    </View>
                  </View>
                );
              })}
            </View>
          </Panel>
        )}

        {/* ══ TOP PERFORMERS ══════════════════════════════════════════════════ */}
        {topPerformers.length > 0 && (
          <Panel
            title="Top Performers"
            titleIcon={<Icon3D name="trophy" size={18} material="paper" flat />}
            flush
          >
            {topPerformers.map(({ def, owned, income }, idx) => {
              const isEnt = enterprises.includes(def.id);
              return (
                <Panel.Row key={def.id} first={idx === 0}>
                  <View style={s.perfRow}>
                    <Slot3D
                      size={40}
                      material={
                        (["gold", "slate", "blue"] as const)[idx] ?? "slate"
                      }
                      icon={
                        isEnt ? (
                          <Icon3D
                            name="crown"
                            size={18}
                            material={glyphOn(
                              (["gold", "slate", "blue"] as const)[idx] ??
                                "slate"
                            )}
                          />
                        ) : (
                          <Icon3D
                            name="property"
                            size={18}
                            material={glyphOn(
                              (["gold", "slate", "blue"] as const)[idx] ??
                                "slate"
                            )}
                          />
                        )
                      }
                      qty={idx + 1}
                    />
                    <View style={s.shrink}>
                      <ValueSm size={14} numberOfLines={1}>
                        {def.name}
                      </ValueSm>
                      <Caption size={11} numberOfLines={1}>
                        {owned.count} owned
                        {owned.upgradeLevel > 0
                          ? ` · lv${owned.upgradeLevel}`
                          : ""}
                        {isEnt ? " · enterprise" : ""}
                      </Caption>
                    </View>
                    <ValueSm size={13} ink="good">
                      {fmtIPS(income)}
                    </ValueSm>
                  </View>
                </Panel.Row>
              );
            })}
          </Panel>
        )}

        {/* ══ LOANS ═════════════════════════════════════════════════════════ */}
        {loans.length > 0 && (
          <AlertPanel
            material="red"
            icon="warning"
            title={`${loans.length} active loan${loans.length > 1 ? "s" : ""}`}
            body="Repay in Profile → Loans to stop the interest drain"
          />
        )}

        {/* ══ ARMY ══════════════════════════════════════════════════════════ */}
        <ArmyStatusPanel />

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
              <Title align="center">Build Your Empire</Title>
              <Caption align="center">
                Head to Empire → Real Estate to buy your first asset
              </Caption>
            </View>
          </Panel>
        )}
      </ScrollView>

      {operationsSection && <OperationsModal initialSection={operationsSection} onClose={() => setOperationsSection(null)} />}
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
        onOperations={() => setOperationsSection('leases')}
        onControl={() => setControlSection('territory')}
        onEvents={() => setEventsOpen(true)}
        onWorld={openWorldMap}
        onCommunity={() => { setCommsQuery(''); setCommsContact(''); setCommsOpen(true); }}
        onLeaderboard={() => setLeaderboardOpen(true)}
        onProfile={() => { setHasOpenedProfile(true); setProfileOpen(true); }}
        onSettings={() => setSettingsOpen(true)} />}
      {worldOpen && <WorldModal initialPlayerCode={worldQuery} onClose={() => setWorldOpen(false)}
        onContact={code => { setCommsQuery(code); setCommsContact(code); setCommsOpen(true); }}
        onOpenProfile={() => { setHasOpenedProfile(true); setProfileOpen(true); }} />}
      {commsOpen && <CommsModal visible initialQuery={commsQuery} initialContactCode={commsContact} onClose={() => { setCommsOpen(false); setCommsContact(''); }}
        onOpenWorld={code => { setCommsOpen(false); setCommsContact(''); setWorldQuery(code); setWorldOpen(true); }}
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
        onOpenOperations={setOperationsSection}
        onOpenControl={setControlSection}
        onOpenCeoEvent={() => setEventsOpen(true)}
        onOpenWorld={() => { setNotifPanelOpen(false); openWorldMap(); }}
      />
    </SafeAreaView>
  );
}

// ─── local presentational helpers ────────────────────────────────────────────

/** Coloured dot + "Label NN%" — the net-worth allocation pills. */

function AllocPill({
  label,
  pct,
  color,
}: {
  label: string;
  pct: number;
  color: string;
}) {
  return (
    <View style={s.allocPill}>
      <View style={[s.allocDot, { backgroundColor: color }]} />
      <Caption size={11} ink="soft">
        {label} {pct}%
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
      <Label
        size={9}
        ink="primary"
        align="center"
        numberOfLines={1}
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
  const readThrough = useWorldInbox(s => s.userId === userId ? s.readThrough : '');
  const openArmy = useArmyNavigation();
  const account = snapshot?.account;
  if (!account) return null;
  const unread = snapshot.reports.filter(report => Date.parse(report.created_at) > (Date.parse(readThrough) || 0)).length;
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
      <View style={s.shrink}><Value size={15}>Army Power {fmt(account.power, { noPrefix: true })}</Value>
        <Caption size={11}>{subtitle}</Caption><Label size={9}>Server verified</Label></View>
      <Btn3D label={incoming ? 'DEFENSE' : unread ? `${unread} NEW` : 'COMMAND'} material={incoming ? 'red' : unread ? 'green' : 'blue'} size="sm"
        onPress={() => openArmy(unread && !incoming ? 'reports' : 'forces', wounded && !incoming && !unread ? 'medical' : 'command')} />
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
            Army Power {fmt(armyPower(), { noPrefix: true })}
          </Value>
          <Caption size={11}>{subtitle}</Caption>
        </View>
        <Btn3D
          label={unread > 0 ? `${unread} NEW` : "COMMAND"}
          material={unread > 0 ? "green" : "blue"}
          size="sm"
          onPress={() => navigation.navigate("Army")}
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
  const activeGoals = useMemo(() => {
    const progressState = goalProgressState(useGameStore.getState());
    return ALL_GOALS.filter((g) => !claimedGoalIds.includes(g.id))
      .map((g) => ({ ...g, progress: getGoalProgress(g, progressState) }))
      .filter((g) => g.progress > 0 && g.progress < g.targetValue)
      .slice(0, 2);
  }, [claimedGoalIds, now5s]);

  if (activeGoals.length === 0) return null;

  return (
    <Panel
      title="Active Goals"
      titleIcon={<Icon3D name="target" size={18} material="paper" flat />}
      flush
    >
      {activeGoals.map((goal, i) => {
        const pct = Math.min(goal.progress / goal.targetValue, 1);
        return (
          <Panel.Row key={goal.id} first={i === 0}>
            <View style={s.goalTop}>
              <ValueSm size={14} numberOfLines={1} containerStyle={s.shrink}>
                {goal.title}
              </ValueSm>
              <ValueSm size={13} ink="money">
                {fmt(goal.rewardCash)}
              </ValueSm>
            </View>
            <Caption size={11} numberOfLines={1} style={s.goalDesc}>
              {goal.description}
            </Caption>
            <Bar3D
              value={pct}
              material="green"
              height={18}
              label={`${formatGoalAmount(
                goal,
                goal.progress
              )} / ${formatGoalAmount(goal, goal.targetValue)}  ·  ${Math.round(
                pct * 100
              )}%`}
            />
          </Panel.Row>
        );
      })}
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
          <ValueSm size={14} numberOfLines={1}>
            {title}
          </ValueSm>
          <Caption size={11}>{body}</Caption>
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
          <Label size={9} ink="primary">
            {label}
          </Label>
          <ValueSm size={14} numberOfLines={1}>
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
  safe: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 20, gap: 12 },

  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  // The chip keeps its intrinsic width; the label takes the rest and ellipsises,
  // so a long empire name shortens instead of pushing the balance off-screen.
  heroLabelRow: { flexDirection: "row", alignItems: "center", gap: 8 },

  // HUD header
  headerWrap: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 2 },
  hudRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  hudIdentity: { flex: 1, minWidth: 0, gap: 3 },
  hudRankRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  hudActions: { flexDirection: "row", gap: 8 },
  hudActionsCompact: { width: 90, flexWrap: "wrap", flexShrink: 0 },
  xpBar: { marginTop: 10 },

  // Hero
  moneyRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
    marginTop: 2,
    marginBottom: 10,
  },
  moneySuffix: { marginLeft: 1 },
  allocWell: { paddingHorizontal: 10, paddingVertical: 8 },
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
  // ⚠️ The four KPI labels are read as a SET, so the grid is sized by the
  // LONGEST of them. "MAINTENANCE" measured 72px against a 64px content box at
  // 360dp — clipped — while the other three fit in ~62. Two things were
  // spending that width without buying anything: 6px of horizontal padding
  // inside a Well that already insets its own content, and `skin.type3d.label`
  // carrying 0.9px of tracking that was authored for that ramp's 11px and is
  // ~10% of the glyph width once the size is overridden down to 9. Tracking
  // scaled with the size is the general rule; the padding was pure loss.
  // The word itself can't be shortened: `ledger.ts` already spends "upkeep" on
  // the ARMY line, and two different drains cannot share one label.
  kpiInner: {
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 4,
    gap: 4,
  },
  kpiLabel: { letterSpacing: 0.3 },

  // Status
  statusRow: { flexDirection: "row", gap: 8 },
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

  // Ticker
  tickerRow: { flexDirection: "row", justifyContent: "space-between" },
  tickerCell: { alignItems: "center", gap: 3, flex: 1 },
  tickerChange: { flexDirection: "row", alignItems: "center", gap: 3 },

  // Performers
  perfRow: { flexDirection: "row", alignItems: "center", gap: 12 },

  // Streak
  streakRow: { flexDirection: "row", alignItems: "center", gap: 12 },

  // Empty
  emptyBox: { alignItems: "center", gap: 10, paddingVertical: 8 },

  dualBtn: { flexDirection: "row", gap: 10 },

});
