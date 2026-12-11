import { translateLabel } from '../i18n';
import { StatStrip, statCellStyle } from '../components/ui/StatStrip';
import { xpForLevel, getPropertyBaseNetPerSecond } from "../data/properties";
import React, { useState, useEffect, useCallback, useMemo, memo } from "react";
import { useScreenNow } from "../context/ClockContext";
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
} from "react-native";
import {
  useGameStore,
  PROPERTY_CATALOG,
  VENTURE_CATALOG,
  DEAL_REFRESH_SEC,
  AUCTION_DURATION_MS,
  CONTRABAND_CATALOG,
  TERRITORY_CATALOG,
  DEAL_RARITY_LABEL,
  getPlayerLevel,
} from "../store/gameStore";
import { StocksDesk } from '../components/stocks/StocksDesk';
// These three sections are gated by the Empire HQ spine (data/empireHQ.ts) —
// the same table the HQ card prints its unlocks from, so the gate and the
// promise cannot drift apart.
import { featureUnlockLevel, hqLevelDef, isFeatureUnlocked, type HQFeature } from "../data/empireHQ";
import { track } from "../lib/analytics";
import { featureBucket } from "../data/telemetry";
import {
  CONTRACT_SLOTS,
  CONTRACT_TIERS,
  STREAK_MAX,
  contractPayout,
  contractProgress,
  formatContractAmount,
  requirementLabel,
  streakMultiplier,
  FACTION_CATALOG,
  FACTION_RIVALS,
  CLAUSE_CATALOG,
  type SpecialClause,
  type ActiveContract,
  type ContractMetric,
  type ContractOffer,
  type ContractResult,
  type ContractTier,
} from "../data/contracts";
import { type VentureSector } from "../data/ventures";
import { type TerritoryId } from "../data/territories";
import { type DealType } from "../data/blackMarket";
import { type AuctionItemType } from "../data/auctions";
import { contractMetrics } from "../store/slices/mergersContractsSlice";
import { NPC_BIDDER_NAMES } from "../data/auctions";
import { CORRUPT_OFFICIALS } from "../data/corruptOfficials";
import {
  mergeCost,
  mergeIncomeGain,
  mergePaybackSec,
  mergeState,
  MERGE_THRESHOLD,
  ENTERPRISE_MULT,
} from "../data/mergers";
// The two-sided quote helpers (`buyCost`/`sellRevenue`/`effectiveHalfSpread`)
// went with the Trading tab. `contrabandMarket.ts` still governs the sell side
// through the slice, and its spread rules are still what stop a round trip
// from printing money — see components/blackmarket/StashTab.tsx.
import { CONTRABAND_GLYPH } from "../components/blackmarket/glyphs";
import { FloorTab } from "../components/blackmarket/FloorTab";
import { StashTab } from "../components/blackmarket/StashTab";
import { ConfirmDialog, EmptyState, useToast } from "../components/ui";
import { useSkinThemeName } from "../theme/skinTheme";
import { Icons } from "../theme/icons";
import { fmt, fmtIPS, fmtMult } from "../theme/tokens";
import {
  Tabs3D,
  Panel,
  Well,
  Btn3D,
  Bar3D,
  Slot3D,
  Surface3D,
  Modal3D,
  Input3D,
  Icon3D,
  T3D,
  Value,
  ValueSm,
  Caption,
  Label,
  materialForColor,
  glyphOn,
  INK_MATERIAL,
  type MaterialName,
  type InkRole,
  type GlyphName,
} from "../components/ui3d";
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { toNumberSafe } from '../lib/num';





// ─── Shared presentation ──────────────────────────────────────────────────────

/**
 * A recessed KPI cell.
 *
 * `hero` is purely a size bump for the one number in a KPI row that deserves
 * top billing (Portfolio Value, Earned, Net Flow, …) — it changes nothing
 * about what's passed in, so every existing call site that doesn't pass it
 * renders exactly as before.
 */
function Cell({
  value,
  label,
  ink = "primary",
  hero = false,
}: {
  value: string;
  label: string;
  ink?: InkRole;
  hero?: boolean;
}) {
  return (
    <View style={statCellStyle}>
      <Value localize
        size={hero ? 18 : 14}
        ink={ink}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Value>
      <Label localize size={hero ? 10 : 9} align="center" numberOfLines={1}>
        {label}
      </Label>
    </View>
  );
}

/** Small material-tinted status chip. */
function Chip({
  label,
  material = "slate",
  icon,
}: {
  label: string;
  material?: MaterialName;
  icon?: GlyphName;
}) {
  return (
    <Surface3D
      material={material}
      radius={8}
      depth={2}
      stroke={1.5}
      grow={false}
      contentStyle={[
        s.chip,
        icon
          ? { flexDirection: "row", alignItems: "center", gap: 4 }
          : undefined,
      ]}
    >
      {icon && <Icon3D name={icon} size={10} material={material} flat />}
      <T3D localize variant="label" size={9} stroke={0}>
        {label}
      </T3D>
    </Surface3D>
  );
}


function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={s.sectionRow}>
      <T3D
        variant="heading"
        size={15}
        containerStyle={s.shrink}
        numberOfLines={1}
      >
        {title}
      </T3D>
      {!!action && <Caption size={11}>{action}</Caption>}
    </View>
  );
}

/**
 * Volatility, as a word.
 *
 * `StockDef.volatility` spans 0.05 (BizCorp) to 0.48 (CryptoBit) — a tenfold
 * difference in how hard a position can move against you — and it was authored
 * in the catalogue and shown nowhere. Three buckets is the right resolution:
 * the player is choosing a risk appetite, not reading a number.
 */
/** `45s` / `12m` / `3h` / `4d` — a payback figure, never more than one unit. */
function fmtTimeShort(sec: number): string {
  if (!Number.isFinite(sec)) return "—";
  if (sec < 60) return `${Math.round(sec)}s`;
  if (sec < 3600) return `${Math.round(sec / 60)}m`;
  if (sec < 86_400) return `${Math.round(sec / 3600)}h`;
  return `${Math.round(sec / 86_400)}d`;
}

// Mergers
const MergerKPIBar = memo(function MergerKPIBar({
  owned,
  totalMerged,
}: {
  owned: any[];
  totalMerged: number;
}) {
  const money = useGameStore((s) => s.money).toNumber();
  const eligible = owned.filter(
    (o: any) => !o.isEnt && o.count >= MERGE_THRESHOLD
  );
  const readyNow = eligible.filter((o: any) => money >= o.cost).length;
  const shortCash = eligible.length - readyNow;

  return (
    <StatStrip>
      <Cell value={String(totalMerged)} label="Merged" ink="money" hero />
      <Cell value={String(owned.length)} label="Lines" />
      <Cell
        value={String(readyNow)}
        label="Can merge"
        ink={readyNow > 0 ? "good" : "muted"}
      />
      <Cell
        value={String(shortCash)}
        label="Need cash"
        ink={shortCash > 0 ? "warn" : "muted"}
      />
    </StatStrip>
  );
});

const MergerCard = memo(function MergerCard({
  row,
  onPress,
}: {
  row: any;
  onPress: (id: string) => void;
}) {
  const { id, count, def, isEnt, cost, gain, payback } = row;
  const canAfford = useGameStore((s) => {
    if (isEnt || count < MERGE_THRESHOLD) return false;
    const m = s.money;
    return typeof m === "number" ? m >= cost : (m as any).gte?.(cost) ?? false;
  });

  const state = isEnt
    ? "merged"
    : count < MERGE_THRESHOLD
    ? "building"
    : canAfford
    ? "ready"
    : "short";
  const progress = Math.min(count / MERGE_THRESHOLD, 1);
  const material: MaterialName = isEnt
    ? "gold"
    : state === "ready"
    ? "green"
    : state === "short"
    ? "orange"
    : materialForColor(def.color, "blue");

  return (
    <Pressable
      onPress={() => onPress(id)}
      accessibilityRole="button"
      accessibilityLabel={def.name}
    >
      <Panel padding={12}>
        <View style={s.row}>
          <Slot3D
            size={44}
            material={material}
            icon={
              <Icon3D
                name={isEnt ? "crown" : "property"}
                size={21}
                material={material}
              />
            }
          />
          <View style={s.shrink}>
            <View style={s.titleRow}>
              <Value
                size={14}
                ink={isEnt ? "money" : "primary"}
                numberOfLines={1}
                containerStyle={s.shrink}
              >
                {def.name}
                {isEnt ? " Enterprise" : ""}
              </Value>
              {isEnt && (
                <Chip label={`${ENTERPRISE_MULT}× ACTIVE`} material="gold" />
              )}
              {state === "ready" && <Chip label="CAN MERGE" material="green" />}
              {state === "short" && (
                <Chip label="NEED CASH" material="orange" />
              )}
            </View>
            <Caption localize size={12} ink={isEnt ? "good" : "soft"} numberOfLines={1}>
              {isEnt
                ? <GameLocalizedMessage message="Income doubled — {{v1}} from this merge" values={{v1: fmtIPS(gain)}} />
                : <GameLocalizedMessage message="{{v1}} / {{v2}} owned · merging adds {{v3}}" values={{v1: String(count), v2: MERGE_THRESHOLD, v3: fmtIPS(gain)}} />}
            </Caption>
          </View>
        </View>
        {!isEnt && (
          <Bar3D
            value={progress}
            material={state === "building" ? material : "gold"}
            height={14}
            style={s.mt10}
            label={
              state === "building"
                ? `${MERGE_THRESHOLD - count} more needed`
                : `${fmt(cost)} · pays back in ${
                    payback === Infinity ? "—" : fmtTimeShort(payback)
                  }`
            }
          />
        )}
      </Panel>
    </Pressable>
  );
});

const MergerModal = memo(function MergerModal({
  selectedItem,
  visible,
  onClose,
  onMerge,
}: {
  selectedItem: any;
  visible: boolean;
  onClose: () => void;
  onMerge: (id: string) => void;
}) {
  const money = useGameStore((s) => s.money).toNumber();
  const toast = useToast();
  if (!selectedItem || !visible) return null;

  const selIsEnt = selectedItem.isEnt;
  const selCanMerge = selectedItem.count >= MERGE_THRESHOLD;
  const selMergeCost = selectedItem.cost;
  const selCanAfford = money >= selMergeCost;
  const accentMat: MaterialName = selIsEnt
    ? "gold"
    : selCanMerge
    ? "green"
    : materialForColor(selectedItem.def.color, "blue");

  return (
    <Modal3D
      visible={visible}
      onClose={onClose}
      title={`${selectedItem.def.name}${selIsEnt ? " Enterprise" : ""}`}
      titleIcon={
        <Icon3D
          name={selIsEnt ? "crown" : "property"}
          size={20}
          material="paper"
          flat
        />
      }
      headerTone={accentMat}
      maxWidth={420}
    >
        <Caption localize size={12}>
        {selIsEnt
          ? "Fully merged enterprise"
          : <GameLocalizedMessage message="{{v1}} / 10 properties owned" values={{v1: String(selectedItem.count)}} />}
      </Caption>

      <StatStrip>
        <Cell value={String(selectedItem.count)} label="Owned" />
        <Cell value={selIsEnt ? "2×" : "—"} label="Boost" ink="money" />
        <Cell value={String(selectedItem.upgradeLevel)} label="Upgrades" />
        <Cell
          value={selectedItem.hasManager ? "Yes" : "No"}
          label="Manager"
          ink={selectedItem.hasManager ? "good" : "muted"}
        />
      </StatStrip>

      <Panel
        flush
        title="Merger Benefits"
        titleIcon={<Icon3D name="target" size={17} material="paper" flat />}
      >
        <Panel.Row first>
          <View style={s.rowBetween}>
            <Caption localize size={12}>Income Multiplier</Caption>
            <ValueSm localize size={13} ink={selIsEnt ? "good" : "muted"}>
              {selIsEnt ? "2× active" : "2× on merge"}
            </ValueSm>
          </View>
        </Panel.Row>
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption localize size={12}>Merge Cost</Caption>
            <ValueSm size={13} ink={selCanAfford ? "primary" : "bad"}>
              {fmt(selMergeCost)}
            </ValueSm>
          </View>
        </Panel.Row>
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption localize size={12}>
              {selIsEnt ? "Income added" : "Income it would add"}
            </Caption>
            <ValueSm size={13} ink="good">
              {fmtIPS(selectedItem.gain)}
            </ValueSm>
          </View>
        </Panel.Row>
        {!selIsEnt && (
          <Panel.Row>
            <View style={s.rowBetween}>
              <Caption localize size={12}>Pays for itself in</Caption>
              <ValueSm size={13} ink="money">
                {fmtTimeShort(selectedItem.payback)}
              </ValueSm>
            </View>
          </Panel.Row>
        )}
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption localize size={12}>Status</Caption>
            <ValueSm localize
              size={13}
              ink={selIsEnt ? "money" : selCanAfford ? "good" : "warn"}
            >
              {selIsEnt
                ? "Enterprise"
                : selCanAfford
                ? "Ready to merge"
                : <GameLocalizedMessage message={"Short {{v1}}"} values={{v1: (fmt(selMergeCost - money))}} />}
            </ValueSm>
          </View>
        </Panel.Row>
      </Panel>

      {!selIsEnt && (
        <Bar3D
          value={Math.min(selectedItem.count / 10, 1)}
          material={selCanMerge ? "gold" : "slate"}
          height={16}
          label={`${selectedItem.count}/10`}
        />
      )}

      {selIsEnt ? (
        <Well contentStyle={s.calloutRow}>
          <Icon3D name="crown" size={17} material="gold" flat />
          <ValueSm localize size={13} ink="money">
            Enterprise active — income is doubled
          </ValueSm>
        </Well>
      ) : selCanMerge ? (
        <Btn3D
          label={
            selCanAfford
              ? "Merge Enterprise"
              : `Need ${fmt(selMergeCost - money)} more`
          }
          sublabel={selCanAfford ? fmt(selMergeCost) : undefined}
          material="gold"
          size="lg"
          fullWidth
          muted={!selCanAfford}
          glow={selCanAfford}
          haptic="success"
          onPress={() => {
            if (!selCanAfford) {
              toast.show({
                variant: "error",
                title: "Insufficient Funds",
                subtitle: `Need ${fmt(selMergeCost)}`,
              });
              return;
            }
            onMerge(selectedItem.id);
            toast.show({
              variant: "success",
              title: `${selectedItem.def.name} Enterprise created!`,
              subtitle: "2× income boost applied permanently",
            });
            onClose();
          }}
        />
      ) : (
        <Well contentStyle={s.calloutRow}>
          <Icon3D name="locked" size={15} material="slate" />
          <Caption size={12} containerStyle={s.shrink} style={s.shrink}>
            Own {10 - selectedItem.count} more {selectedItem.def.name}{" "}
            properties to unlock this merger
          </Caption>
        </Well>
      )}
    </Modal3D>
  );
});

const MergersTab = memo(function MergersTab() {
  const ownedProperties = useGameStore((s) => s.ownedProperties);
  const enterprises = useGameStore((s) => s.enterprises);
  const merge = useGameStore((s) => s.mergeToEnterprise);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const owned = Object.entries(ownedProperties)
    .map(([id, o]) => {
      const def = PROPERTY_CATALOG.find((p) => p.id === id)!;
      if (!def) return null;
      const isEnt = enterprises.includes(id);
      const cost = mergeCost(def.cost, o.count);
      const lineIncome = getPropertyBaseNetPerSecond(def, o);
      return {
        ...o,
        id,
        def,
        isEnt,
        cost,
        lineIncome,
        gain: mergeIncomeGain(lineIncome),
        payback: mergePaybackSec(cost, lineIncome),
      };
    })
    .filter(Boolean) as NonNullable<
    ReturnType<typeof Object.entries> extends never ? never : any
  >[];

  owned.sort((a: any, b: any) => {
    const aOrder = a.isEnt ? 2 : a.count >= MERGE_THRESHOLD ? 0 : 1;
    const bOrder = b.isEnt ? 2 : b.count >= MERGE_THRESHOLD ? 0 : 1;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return b.count - a.count;
  });

  const totalMerged = enterprises.length;
  const selectedItem: any = selectedId
    ? owned.find((o: any) => o.id === selectedId)
    : null;

  const handleSelect = useCallback((id: string) => {
    setSelectedId(id);
  }, []);

  const handleClose = useCallback(() => {
    setSelectedId(null);
  }, []);

  const handleMerge = useCallback(
    (id: string) => {
      merge(id);
    },
    [merge]
  );

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <MergerKPIBar owned={owned} totalMerged={totalMerged} />

      <Panel
        padding={12}
        headerTone="gold"
        title="Enterprise Mergers"
        titleIcon={<Icon3D name="crown" size={19} material="paper" flat />}
      >
        <Caption localize size={12}><GameLocalizedMessage2 message={"Consolidate {{v1}} properties of one type into an Enterprise for a permanent {{v2}}× income boost on that line — forever."} values={{v1: (MERGE_THRESHOLD), v2: (ENTERPRISE_MULT)}} /></Caption>
        <Caption localize size={11} ink="warn" style={s.mt8}>
          The merge price grows with the size of the line — merging early is
          cheaper.
        </Caption>
      </Panel>

      {owned.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D
              size={56}
              material="slate"
              icon={<Icon3D name="property" size={27} material="paper" />}
            />
            <Value localize size={15} align="center">
              No Properties Yet
            </Value>
            <Caption localize size={12} align="center">
              Buy properties in the Real Estate tab to unlock merger
              opportunities
            </Caption>
          </View>
        </Panel>
      ) : (
        owned.map((row: any) => (
          <MergerCard key={row.id} row={row} onPress={handleSelect} />
        ))
      )}

      <MergerModal
        selectedItem={selectedItem}
        visible={!!selectedId}
        onClose={handleClose}
        onMerge={handleMerge}
      />

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// CONTRACTS TAB
//
// A rotating board of client jobs. Every contract measures a DELTA from the
// moment you sign it, so the screen's job is to make three things legible at a
// glance: what you promised, how far along you are, and how long you have left.
// ────────────────────────────────────────────────────────────────────────────

const TIER_MATERIAL: Record<ContractTier, MaterialName> = {
  bronze: "orange",
  silver: "slate",
  gold: "gold",
  platinum: "purple",
};

const OUTCOME_STYLE: Record<
  ContractResult["outcome"],
  {
    ink: InkRole;
    material: MaterialName;
    icon: "success" | "error";
    verb: string;
  }
> = {
  completed: {
    ink: "good",
    material: "green",
    icon: "success",
    verb: "Delivered",
  },
  failed: { ink: "bad", material: "red", icon: "error", verb: "Missed" },
  // 'Walked' is an OUTCOME in a history list, not a disabled control. `dim`
  // means "locked / unaffordable" in skin.ts, so an abandoned contract read as
  // a row you were forbidden from touching rather than one you chose to drop.
  abandoned: { ink: "warn", material: "slate", icon: "error", verb: "Walked" },
};

/** Formats a duration as the coarsest unit that still reads precisely. */
function fmtLeft(ms: number): string {
  if (ms <= 0) return "0s";
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const sec = Math.floor((ms % 60_000) / 1000);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

/**
 * Countdown leaf.
 *
 * `useScreenNow` lives HERE and not at the top of the tab on purpose — a clock
 * subscription in the parent re-renders every card, every offer and every
 * progress bar once a second. This component is the only thing that has to.
 */
function Countdown({
  endsAt,
  urgentMs = 60_000,
  warnMs = 180_000,
}: {
  endsAt: number;
  urgentMs?: number;
  warnMs?: number;
}) {
  const now = useScreenNow(1000);
  const left = Math.max(0, endsAt - now);
  const ink: InkRole =
    left < urgentMs ? "bad" : left < warnMs ? "warn" : "soft";
  return (
    <Well radius={8} style={s.timerChip} contentStyle={s.timerChipInner}>
      {/* ⚠️ `Icon3D`, not `Icons.timer`. Two defects in one line:
          `createImageGameIcon` multiplies its source by `scaleMultiplier`
          (2.4 by default) inside an unclipped `size × size` box, so `size={11}`
          drew a 26px PNG straddling a chip 11px tall — it overlapped the digits
          it sits next to. And being a bitmap it ignored the `color` prop
          entirely, so the urgency ink (`bad` under a minute) never reached it.
          `INK_MATERIAL` gives the mark the same accent as the number. */}
      <Icon3D name="clock" size={11} material={INK_MATERIAL[ink]} flat />
      <T3D variant="label" size={9} ink={ink} stroke={0}>
        {fmtLeft(left)}
      </T3D>
    </Well>
  );
}

/** Board rotation countdown — same leaf discipline as `Countdown`. */
function BoardTimer({ refreshAt }: { refreshAt: number }) {
  const now = useScreenNow(1000);
  return (
    <Caption localize size={11}><GameLocalizedMessage2 message={"New offers in {{v1}}"} values={{v1: (fmtLeft(Math.max(0, refreshAt - now)))}} /></Caption>
  );
}

/**
 * The mark for each contract metric.
 *
 * ⚠️ Seven DISTINCT silhouettes — the requirement lines are read down a board of
 * offers, so two metrics sharing a mark is the same failure the tab bar
 * documents. `transportEarn` (money moved) takes the truck and `buyFleet`
 * (vehicles bought) takes the wheel rather than both taking the truck, which is
 * what the old `theme/icons` keys did.
 */
const METRIC_GLYPH: Record<ContractMetric, GlyphName> = {
  earn: "money",
  transportEarn: "truck",
  incomeGrowth: "trending",
  buyProperties: "property",
  buyFleet: "wheel",
  openRoutes: "pin",
  stockProfit: "coins",
};

/**
 * The mark for each venture SECTOR.
 *
 * Sector, not risk: risk is already the chip beside the name and the panel
 * material, whereas the sector was previously carried only by a caption. Eight
 * distinct silhouettes for a catalogue read as one scrolling column — `wheel`
 * for Automotive against `rocket` for Aerospace, `terminal` for Tech against
 * `brain` for Deep Tech.
 */
const VENTURE_GLYPH: Record<VentureSector, GlyphName> = {
  "Food & Bev": "store",
  Tech: "terminal",
  Energy: "bolt",
  Healthcare: "research",
  Finance: "money",
  Automotive: "wheel",
  Aerospace: "rocket",
  "Deep Tech": "brain",
};

/**
 * Marks for the three remaining catalogues that were drawing emoji bitmaps.
 *
 * All three are exhaustive over a union, so a new deal type / auction lot /
 * territory is a compile error rather than a silent fallback — the rule
 * `SECTOR_GLYPH` and `CONTRABAND_GLYPH` already follow. Within each map no two
 * entries share a silhouette, because each is read as one scrolling column.
 */
const DEAL_GLYPH: Record<DealType, GlyphName> = {
  cash_drop: "money",
  stock_dump: "trendingDown",
  rep_boost: "star",
  research_skip: "research",
  property_discount: "property",
  income_surge: "bolt",
};

export const AUCTION_GLYPH: Record<AuctionItemType, GlyphName> = {
  cash_package: "money",
  income_surge: "bolt",
  stock_bundle: "trending",
  prestige_tokens: "gem",
  rep_mega: "star",
  research_data: "research",
  venture_slot: "rocket",
  global_rush: "globe",
  income_asset: "factory",
};

/** Turf, in the order it is claimed — corner → alley → docks → yards → banks → the city. */
const TERRITORY_GLYPH: Record<TerritoryId, GlyphName> = {
  street_corner: "pin",
  back_alley: "mask",
  dockyard: "truck",
  warehouse_district: "factory",
  financial_quarter: "money",
  downtown_district: "crown",
};

/** One requirement line: metric icon + what was promised. */
function RequirementLine({ offer }: { offer: ContractOffer }) {
  return (
    <View style={s.reqRow}>
      <Icon3D
        name={METRIC_GLYPH[offer.metric]}
        size={13}
        material="gold"
        flat
      />
      <ValueSm size={12} ink="money" numberOfLines={1}>
        {requirementLabel(offer)}
      </ValueSm>
    </View>
  );
}

const ContractBriefingModal = memo(function ContractBriefingModal({
  item,
  streak,
  onClose,
  onAccept,
  onAbandon,
}: {
  item: ContractOffer | ActiveContract | null;
  streak: number;
  onClose: () => void;
  onAccept?: (offer: ContractOffer) => void;
  onAbandon?: (ac: ActiveContract) => void;
}) {
  if (!item) return null;
  const isActive = "acceptedAt" in item;
  const faction = item.factionId ? FACTION_CATALOG[item.factionId] : undefined;
  const clause = item.specialClause
    ? CLAUSE_CATALOG[item.specialClause]
    : undefined;
  const material = TIER_MATERIAL[item.tier];
  const mins = Math.round(item.durationMs / 60_000);
  const termStr =
    mins >= 60 ? `${Math.round(mins / 60)}h term` : `${mins}m term`;
  const streakBonus = Math.round(
    item.rewardCash * (streakMultiplier(streak) - 1)
  );

  return (
    <Modal3D
      visible={!!item}
      onClose={onClose}
      title="Contract Briefing"
      headerTone={clause ? clause.material : material}
    >
      <View style={s.briefingHead}>
        <Slot3D
          size={50}
          material={material}
          icon={
            <Icon3D
              name={(faction?.glyph || METRIC_GLYPH[item.metric]) as any}
              size={24}
              material={glyphOn(material)}
            />
          }
        />
        <View style={s.shrink}>
          <Value localize size={15} numberOfLines={1}>
            {item.title}
          </Value>
          <Caption localize size={11} ink="soft"><GameLocalizedMessage2 message={"{{v1}} · {{v2}} Grade"} values={{v1: (item.clientName), v2: (CONTRACT_TIERS[item.tier].label)}} translateValues={["v2"]} /></Caption>
        </View>
        <Chip label={termStr} material="slate" />
      </View>

      <Well style={s.mt8} contentStyle={s.p10}>
        <Label localize size={10}>OPERATIONAL OBJECTIVE</Label>
        <ValueSm size={14} ink="money" style={s.mt4}>
          {requirementLabel(item)}
        </ValueSm>
        <Caption size={11} style={s.mt4}>
          {item.brief}
        </Caption>
      </Well>

      {clause && (
        <Panel padding={10} headerTone={clause.material} style={s.mt8}>
          <View style={s.row}>
            <Slot3D
              size={32}
              material={clause.material}
              icon={
                <Icon3D
                  name={clause.glyph as any}
                  size={16}
                  material="paper"
                  flat
                />
              }
            />
            <View style={s.shrink}>
              <ValueSm size={13}>{clause.badge}</ValueSm>
              <Caption localize size={10}>{clause.description}</Caption>
            </View>
          </View>
        </Panel>
      )}

      <Well style={s.mt8} contentStyle={s.briefingBreakdown}>
        <Label localize size={10}>COMPENSATION & ESCROW TERMS</Label>
        <View style={[s.rowBetween, s.mt4]}>
          <Caption localize size={11}>Base Reward</Caption>
          <ValueSm size={12} ink="money">
            +{fmt(item.rewardCash)}
          </ValueSm>
        </View>
        {streakBonus > 0 && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11}><GameLocalizedMessage2 message={"Standing Bonus (+{{v1}}%)"} values={{v1: (Math.round((streakMultiplier(streak) - 1) * 100))}} /></Caption>
            <ValueSm size={12} ink="good">
              +{fmt(streakBonus)}
            </ValueSm>
          </View>
        )}
        {item.speedBonusCash && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11}>Express Bonus (+50% in first half)</Caption>
            <ValueSm size={12} ink="warn">
              +{fmt(item.speedBonusCash)}
            </ValueSm>
          </View>
        )}
        {item.upfrontCost > 0 && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11}>
              {clause?.id === "collateral_bond"
                ? "Collateral Escrow (+35% yield)"
                : "Advance Escrow"}
            </Caption>
            <ValueSm size={12} ink="bad">
              -{fmt(item.upfrontCost)}
            </ValueSm>
          </View>
        )}
        {item.incomeBoost > 1 && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11}>Income Run-rate Multiplier</Caption>
            <ValueSm localize size={12} ink="good"><GameLocalizedMessage2 message={"+{{v1}}% passive"} values={{v1: (Math.round((item.incomeBoost - 1) * 100))}} /></ValueSm>
          </View>
        )}
        {faction && FACTION_RIVALS[faction.id] && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11} ink="bad">
              Rivalry Penalty
            </Caption>
            <ValueSm localize size={12} ink="bad"><GameLocalizedMessage2 message={"Costs standing with {{v1}}"} values={{v1: (FACTION_CATALOG[FACTION_RIVALS[faction.id]].name)}} translateValues={["v1"]} /></ValueSm>
          </View>
        )}
      </Well>

      <View style={s.mt10}>
        {!isActive && onAccept && (
          <Btn3D
            label="Sign Contract"
            sublabel={
              item.upfrontCost > 0
                ? `Deposit ${fmt(item.upfrontCost)}`
                : "Execute Agreement"
            }
            material="green"
            size="md"
            fullWidth
            onPress={() => {
              onAccept(item);
              onClose();
            }}
          />
        )}
        {isActive && onAbandon && (
          <Btn3D
            label="Abandon Contract"
            sublabel="Forfeits escrow & streak"
            material="red"
            size="md"
            fullWidth
            onPress={() => {
              onAbandon(item as ActiveContract);
              onClose();
            }}
          />
        )}
      </View>
    </Modal3D>
  );
});

const ActiveContractCard = memo(function ActiveContractCard({
  ac,
  streak,
  onAbandon,
  onInspect,
}: {
  ac: ActiveContract;
  streak: number;
  onAbandon: (ac: ActiveContract) => void;
  onInspect: (ac: ActiveContract) => void;
}) {
  const metrics = contractMetrics(useGameStore.getState());
  const material = TIER_MATERIAL[ac.tier];
  const done = Math.max(0, contractProgress(ac, metrics));
  const pct = Math.min(done / ac.target, 1);
  const complete = pct >= 1;
  const payout = contractPayout(ac.rewardCash, streak);
  const faction = ac.factionId ? FACTION_CATALOG[ac.factionId] : undefined;
  const clause = ac.specialClause
    ? CLAUSE_CATALOG[ac.specialClause]
    : undefined;
  const now = useScreenNow();

  const isSpeedRushActive =
    ac.specialClause === "speed_rush" &&
    !!ac.speedBonusEligibleUntil &&
    now <= ac.speedBonusEligibleUntil;
  const speedRushSecLeft = isSpeedRushActive
    ? Math.ceil((ac.speedBonusEligibleUntil! - now) / 1000)
    : 0;

  return (
    <Pressable onPress={() => onInspect(ac)}>
      <Panel padding={12} headerTone={clause ? clause.material : material}>
        <View style={s.row}>
          <Slot3D
            size={42}
            material={material}
            icon={
              <Icon3D
                name={(faction?.glyph || METRIC_GLYPH[ac.metric]) as any}
                size={20}
                material={glyphOn(material)}
              />
            }
          />
          <View style={s.shrink}>
            <Value localize size={14} numberOfLines={1}>
              {ac.title}
            </Value>
            <Caption size={11} numberOfLines={1}>
              {ac.clientName}
            </Caption>
          </View>
          <View style={s.alignEnd}>
            <Chip label={CONTRACT_TIERS[ac.tier].label} material={material} />
            {clause && <Chip label={clause.badge} material={clause.material} />}
          </View>
        </View>

        <View style={s.mt8}>
          <RequirementLine offer={ac} />
        </View>

        <Bar3D
          value={pct}
          material={complete ? "green" : material}
          height={18}
          style={s.mt8}
          label={
            complete
              ? "DELIVERED — ready to claim"
              : `${formatContractAmount(
                  ac.metric,
                  done
                )} / ${formatContractAmount(ac.metric, ac.target)}`
          }
        />

        {isSpeedRushActive && !complete && (
          <Well style={s.mt8} contentStyle={s.speedRushRow}>
            <Icon3D name="clock" size={14} material="gold" flat />
            <Caption localize size={11} ink="warn" containerStyle={s.shrink}><GameLocalizedMessage2 message={"Express Window: {{v1}}m {{v2}}s left (+{{v3}} bonus)"} values={{v1: (Math.floor(speedRushSecLeft / 60)), v2: (speedRushSecLeft % 60), v3: (fmt(ac.speedBonusCash || 0))}} /></Caption>
          </Well>
        )}

        <View style={s.footerRow}>
          <Countdown endsAt={ac.acceptedAt + ac.durationMs} />
          <Chip label={`+${fmt(payout)}`} material="gold" />
          {ac.incomeBoost > 1 && (
            <Chip
              label={`+${Math.round((ac.incomeBoost - 1) * 100)}% income`}
              material="green"
            />
          )}
          <View style={s.spacer} />
          <Btn3D
            label="Abandon"
            material="red"
            size="sm"
            onPress={() => onAbandon(ac)}
          />
        </View>
      </Panel>
    </Pressable>
  );
});

const ContractOfferCard = memo(function ContractOfferCard({
  offer,
  slotsFull,
  onAccept,
  onInspect,
}: {
  offer: ContractOffer;
  slotsFull: boolean;
  onAccept: (offer: ContractOffer) => void;
  onInspect: (offer: ContractOffer) => void;
}) {
  const canAfford = useGameStore((st) => {
    if (offer.upfrontCost <= 0) return true;
    const m = st.money;
    return typeof m === "number"
      ? m >= offer.upfrontCost
      : (m as any).gte?.(offer.upfrontCost) ?? false;
  });
  const shortfall = useGameStore((st) => {
    if (offer.upfrontCost <= 0) return 0;
    const m =
      typeof st.money === "number"
        ? st.money
        : (st.money as any).toNumber?.() ?? 0;
    return Math.max(0, offer.upfrontCost - m);
  });
  const enabled = !slotsFull && canAfford;
  const material = TIER_MATERIAL[offer.tier];
  const mins = Math.round(offer.durationMs / 60_000);
  const termStr =
    mins >= 60 ? `${Math.round(mins / 60)}h term` : `${mins}m term`;
  const faction = offer.factionId
    ? FACTION_CATALOG[offer.factionId]
    : undefined;
  const clause = offer.specialClause
    ? CLAUSE_CATALOG[offer.specialClause]
    : undefined;

  const now = useScreenNow(5000);
  // 'poachedAt' is durationMs * 0.5 into the future when generated.
  // "Halfway point" to being poached is when 25% of durationMs remains until poachedAt.
  const isAtRisk =
    offer.poachedAt && now >= offer.poachedAt - offer.durationMs * 0.25;

  return (
    <Pressable onPress={() => onInspect(offer)}>
      <Panel padding={12} headerTone={clause ? clause.material : undefined}>
        <View style={s.row}>
          <Slot3D
            size={40}
            material={material}
            icon={
              <Icon3D
                name={(faction?.glyph || METRIC_GLYPH[offer.metric]) as any}
                size={19}
                material={glyphOn(material)}
              />
            }
          />
          <View style={s.shrink}>
            <ValueSm localize size={13} numberOfLines={1}>
              {offer.title}
            </ValueSm>
            <Caption size={11} numberOfLines={1}>
              {offer.clientName}
            </Caption>
          </View>
          <View style={s.alignEnd}>
            <Chip
              label={CONTRACT_TIERS[offer.tier].label}
              material={material}
            />
            {clause && <Chip label={clause.badge} material={clause.material} />}
          </View>
        </View>

        <Caption size={12} style={s.mt8}>
          {offer.brief}
        </Caption>

        <Well style={s.mt8} contentStyle={s.offerTerms}>
          <RequirementLine offer={offer} />
          <View style={s.termsRow}>
            {isAtRisk ? (
              <Chip
                label={`⚠️ POACHING ATTEMPT BY ${
                  offer.poachedByRivalId
                    ? offer.poachedByRivalId.toUpperCase()
                    : "RIVAL"
                }`}
                material="red"
              />
            ) : (
              <Chip label={termStr} material="slate" />
            )}
            <Chip label={`+${fmt(offer.rewardCash)}`} material="gold" />
            {faction && <Chip label="+10 Rep" material="blue" />}
            {clause?.id === "speed_rush" && (
              <Chip
                label={`+${fmt(offer.speedBonusCash || 0)} Rush`}
                material="gold"
              />
            )}
            {offer.incomeBoost > 1 && (
              <Chip
                label={`+${Math.round((offer.incomeBoost - 1) * 100)}% income`}
                material="green"
              />
            )}
            {offer.upfrontCost > 0 && (
              <Chip
                label={
                  clause?.id === "collateral_bond"
                    ? `Escrow ${fmt(offer.upfrontCost)}`
                    : `Advance ${fmt(offer.upfrontCost)}`
                }
                material="red"
              />
            )}
          </View>
        </Well>

        <View style={s.actionRow}>
          <Btn3D
            label="Briefing"
            material="slate"
            size="sm"
            style={s.flex1}
            onPress={() => onInspect(offer)}
          />
          <Btn3D
            label={
              slotsFull
                ? "Slots Full"
                : !canAfford
                ? `Need ${fmt(shortfall)}`
                : "Sign Contract"
            }
            material={enabled ? "green" : "dim"}
            size="sm"
            style={s.flex1}
            muted={!enabled}
            haptic="success"
            onPress={() => onAccept(offer)}
          />
        </View>
      </Panel>
    </Pressable>
  );
});

const ContractsTab = memo(function ContractsTab() {
  const activeContracts = useGameStore((st) => st.activeContracts);
  const board = useGameStore((st) => st.contractBoard);
  const boardRefreshAt = useGameStore((st) => st.contractBoardRefreshAt);
  const rerollAt = useGameStore((st) => st.contractRerollAt);
  const completed = useGameStore((st) => st.contractsCompleted);
  const failedCount = useGameStore((st) => st.contractsFailed);
  const streak = useGameStore((st) => st.contractStreak);
  const earnings = useGameStore((st) => st.totalContractEarnings);
  const results = useGameStore((st) => st.contractResults);
  const accept = useGameStore((st) => st.acceptContract);
  const abandon = useGameStore((st) => st.abandonContract);
  const refreshBoard = useGameStore((st) => st.refreshContractBoard);
  const claimAll = useGameStore((st) => st.claimAllContracts);

  const factionRep = useGameStore((st) => (st as any).factionReputation) || {};

  const toast = useToast();
  const now = Date.now();
  const [abandonTarget, setAbandonTarget] = useState<ActiveContract | null>(
    null
  );
  const [briefingItem, setBriefingItem] = useState<
    ContractOffer | ActiveContract | null
  >(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);

  const slotsUsed = activeContracts.length;
  const slotsFull = slotsUsed >= CONTRACT_SLOTS;
  const bonusPct = Math.round((streakMultiplier(streak) - 1) * 100);
  const streakPct = Math.min(streak / STREAK_MAX, 1);
  const rerollIn = Math.max(0, rerollAt - now);
  const canReroll = rerollIn === 0;

  const metrics = contractMetrics(useGameStore.getState());
  const readyContracts = activeContracts.filter(
    (ac) => contractProgress(ac, metrics) >= ac.target
  );

  const handleAccept = useCallback(
    (offer: ContractOffer) => {
      if (accept(offer.id)) {
        toast.show({
          variant: "success",
          title: "Contract signed",
          subtitle: offer.title,
        });
      } else {
        toast.show({
          variant: "error",
          title: "Could not sign",
          subtitle: "Terms are no longer available",
        });
      }
    },
    [accept, toast]
  );

  const handleAbandon = useCallback((ac: ActiveContract) => {
    setAbandonTarget(ac);
  }, []);

  const handleInspect = useCallback((item: ContractOffer | ActiveContract) => {
    setBriefingItem(item);
  }, []);

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Faction Reputations ─────────────────────────────────────────────── */}
      <Panel padding={12} headerTone="gold">
        <View style={s.row}>
          <Slot3D
            size={42}
            material="gold"
            icon={<Icon3D name="contract" size={20} material="steel" />}
          />
          <View style={s.shrink}>
            <Value localize size={14} numberOfLines={1}>
              Faction Reputation
            </Value>
            <Caption localize size={11} numberOfLines={2}>
              Complete jobs for factions to build reputation and unlock
              permanent perks.
            </Caption>
          </View>
        </View>

        <View style={s.mt10}>
          {Object.values(FACTION_CATALOG).map((faction) => {
            const rep = factionRep[faction.id] || 0;
            const perkVal =
              faction.id === "cartel"
                ? `+${(rep * 0.5).toFixed(0)}% heat decay`
                : faction.id === "gov"
                ? `-${(rep * 0.1).toFixed(1)}% tax rate`
                : faction.id === "megatech"
                ? `+${(rep * 0.3).toFixed(0)}% R&D speed`
                : `+${(rep * 0.25).toFixed(0)}% transit rev`;
            return (
              <View key={faction.id} style={[s.row, s.mt4]}>
                <Slot3D
                  size={28}
                  material={rep > 0 ? "green" : "slate"}
                  icon={
                    <Icon3D
                      name={faction.glyph as any}
                      size={14}
                      material={rep > 0 ? "green" : "slate"}
                      flat
                    />
                  }
                />
                <View style={s.shrink}>
                  <Value localize size={13}>{faction.name}</Value>
                  <Caption size={10}>
                    {faction.perkDescription} ·{" "}
                    <ValueSm size={10} ink="good">
                      {perkVal}
                    </ValueSm>
                  </Caption>
                </View>
                <Chip
                  label={`${rep}/100`}
                  material={rep > 0 ? "green" : "slate"}
                />
              </View>
            );
          })}
        </View>

        <StatStrip>
          <Cell value={String(completed)} label="Delivered" ink="good" />
          <Cell
            value={String(failedCount)}
            label="Missed"
            ink={failedCount > 0 ? "bad" : "muted"}
          />
          <Cell value={fmt(earnings)} label="Earned" ink="money" hero />
        </StatStrip>

        <Btn3D
          label={`Ledger · ${results.length}`}
          material="slate"
          size="sm"
          muted={results.length === 0}
          style={s.mt8}
          onPress={() => {
            if (results.length > 0) setLedgerOpen(true);
          }}
        />
      </Panel>

      {/* ── Active contracts ────────────────────────────────────────────── */}
      <SectionTitle
        title="Active Contracts"
        action={`${slotsUsed}/${CONTRACT_SLOTS} slots`}
      />

      {readyContracts.length > 0 && (
        <Btn3D
          label={`Claim Completed Contracts (${readyContracts.length})`}
          material="gold"
          size="md"
          glow
          haptic="success"
          onPress={() => {
            claimAll();
            toast.show({
              variant: "success",
              title: "Contracts Settled",
              subtitle: `${readyContracts.length} jobs claimed!`,
            });
          }}
        />
      )}

      {activeContracts.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D
              size={56}
              material="slate"
              icon={<Icon3D name="contract" size={27} material="paper" />}
            />
            <Value localize size={14} align="center">
              No Signed Contracts
            </Value>
            <Caption localize size={11} align="center">
              Take a job from the board below. Every contract measures what you
              do AFTER signing — and boosts your income the whole time it runs.
            </Caption>
          </View>
        </Panel>
      ) : (
        activeContracts.map((ac) => (
          <ActiveContractCard
            key={ac.id}
            ac={ac}
            streak={streak}
            onAbandon={handleAbandon}
            onInspect={handleInspect}
          />
        ))
      )}

      {/* ── The board ───────────────────────────────────────────────────── */}
      <SectionTitle title="Contract Board" />

      <Panel padding={10}>
        <View style={s.row}>
          <View style={s.shrink}>
            <BoardTimer refreshAt={boardRefreshAt} />
            <Caption localize size={10}>
              Offers are priced against your current income
            </Caption>
          </View>
          <Btn3D
            label={canReroll ? "New Offers" : fmtLeft(rerollIn)}
            material={canReroll ? "blue" : "dim"}
            size="sm"
            muted={!canReroll}
            onPress={() => {
              if (!refreshBoard(true)) return;
              toast.show({
                variant: "info",
                title: "Board refreshed",
                subtitle: "New offers posted",
              });
            }}
          />
        </View>
      </Panel>

      {board.length === 0 && (
        <Caption localize size={12} align="center" style={s.mt10}>
          No offers posted — the board rotates shortly.
        </Caption>
      )}

      {board.map((offer) => (
        <ContractOfferCard
          key={offer.id}
          offer={offer}
          slotsFull={slotsFull}
          onAccept={handleAccept}
          onInspect={handleInspect}
        />
      ))}

      <ContractBriefingModal
        item={briefingItem}
        streak={streak}
        onClose={() => setBriefingItem(null)}
        onAccept={handleAccept}
        onAbandon={handleAbandon}
      />

      <ConfirmDialog
        visible={!!abandonTarget}
        variant="warning"
        title="Abandon Contract"
        description={
          abandonTarget
            ? `Walk away from "${
                abandonTarget.title
              }"? Your standing streak resets to zero${
                abandonTarget.upfrontCost > 0
                  ? ` and the ${fmt(
                      abandonTarget.upfrontCost
                    )} advance is not refunded`
                  : ""
              }.`
            : ""
        }
        confirmLabel="Abandon"
        onConfirm={() => {
          if (abandonTarget) abandon(abandonTarget.id);
          setAbandonTarget(null);
          toast.show({
            variant: "warning",
            title: "Contract abandoned",
            subtitle: "Standing reset",
          });
        }}
        onCancel={() => setAbandonTarget(null)}
      />

      <Modal3D
        visible={ledgerOpen}
        onClose={() => setLedgerOpen(false)}
        title="Contract Ledger"
      >
        <ScrollView style={s.ledgerScroll} showsVerticalScrollIndicator={false}>
          {results.map((r, i) => {
            const o = OUTCOME_STYLE[r.outcome];
            const Icon = Icons[o.icon];
            return (
              <Well
                key={`${r.id}-${i}`}
                style={s.mt8}
                contentStyle={s.ledgerRow}
              >
                <Slot3D
                  size={32}
                  material={o.material}
                  icon={<Icon size={15} color="#FFFFFF" />}
                />
                <View style={s.shrink}>
                  <ValueSm localize size={12} numberOfLines={1}>
                    {r.title}
                  </ValueSm>
                  <Caption size={10} numberOfLines={1}>
                    {o.verb} · {r.clientName}
                  </Caption>
                </View>
                <ValueSm size={12} ink={o.ink}>
                  {r.outcome === "completed" ? `+${fmt(r.payout)}` : "—"}
                </ValueSm>
              </Well>
            );
          })}
        </ScrollView>
      </Modal3D>

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// VENTURES TAB
// ────────────────────────────────────────────────────────────────────────────
const ActiveVentureCard = memo(function ActiveVentureCard({ av }: { av: any }) {
  const def = VENTURE_CATALOG.find((v) => v.id === av.ventureId);
  const now = useScreenNow();
  if (!def) return null;
  const doneAt = av.investedAt + def.durationHours * 3_600_000;
  const remaining = Math.max(0, doneAt - now);
  const elapsed = now - av.investedAt;
  const duration = def.durationHours * 3_600_000;
  const pct = Math.min(elapsed / duration, 1);
  const hrs = Math.floor(remaining / 3_600_000);
  const mins = Math.floor((remaining % 3_600_000) / 60_000);
  const secs = Math.floor((remaining % 60_000) / 1000);
  const etaStr =
    remaining > 0
      ? hrs > 0
        ? `${hrs}h ${mins}m`
        : mins > 0
        ? `${mins}m ${secs}s`
        : `${secs}s`
      : "Resolving…";
  const maxPayout = Math.floor(av.amount * def.maxReturn);
  const material = materialForColor(def.color, "blue");

  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D
          size={42}
          material={material}
          image={def.image}
          icon={
            <Icon3D
              name={VENTURE_GLYPH[def.sector]}
              size={20}
              material={glyphOn(material)}
            />
          }
        />
        <View style={s.shrink}>
          <Value localize size={14}>{def.name}</Value>
          <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} · Invested {{v2}}"} values={{v1: (def.sector), v2: (fmt(av.amount))}} /></Caption>
        </View>
        <View style={s.alignEnd}>
          <Caption localize size={11}><GameLocalizedMessage2 message={"up to {{v1}}"} values={{v1: (fmt(maxPayout))}} /></Caption>
        </View>
      </View>
      <Bar3D
        value={pct}
        material={pct >= 1 ? "green" : material}
        height={14}
        style={s.mt8}
        label={etaStr}
      />
    </Panel>
  );
});

const VentureOpportunityCard = memo(function VentureOpportunityCard({
  def,
  isActive,
  slotsAvail,
  rawAmt,
  onAmtChange,
  onInvest,
}: {
  def: any;
  isActive: boolean;
  slotsAvail: boolean;
  rawAmt: string;
  onAmtChange: (val: string) => void;
  onInvest: (id: string, amount: number) => void;
}) {
  const parsedAmt = parseFloat(rawAmt.replace(/,/g, "")) || def.minInvest;
  const clampedAmt = Math.max(
    def.minInvest,
    Math.min(def.maxInvest, parsedAmt)
  );
  const canInvest = useGameStore((s) => {
    if (isActive || !slotsAvail) return false;
    const m = s.money;
    return typeof m === "number"
      ? m >= clampedAmt
      : (m as any).gte?.(clampedAmt) ?? false;
  });
  const material = materialForColor(def.color, "blue");
  const riskMat: MaterialName =
    def.riskLevel === "low"
      ? "green"
      : def.riskLevel === "medium"
      ? "gold"
      : def.riskLevel === "high"
      ? "orange"
      : "red";
  const durationStr =
    def.durationHours < 1
      ? `${Math.round(def.durationHours * 60)}m`
      : `${def.durationHours}h`;

  const handleMax = useCallback(() => {
    const currentMoney =
      typeof useGameStore.getState().money === "number"
        ? (useGameStore.getState().money as any)
        : toNumberSafe(useGameStore.getState().money);
    onAmtChange(String(Math.min(def.maxInvest, currentMoney)));
  }, [def.maxInvest, onAmtChange]);

  return (
    <Panel padding={12} style={isActive ? s.dim : undefined}>
      <View style={s.row}>
        <Slot3D
          size={44}
          material={material}
          image={def.image}
          icon={
            <Icon3D
              name={VENTURE_GLYPH[def.sector as VentureSector]}
              size={21}
              material={glyphOn(material)}
            />
          }
        />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value size={14} numberOfLines={1} containerStyle={s.shrink}>
              {def.name}
            </Value>
            <Chip label={def.riskLevel} material={riskMat} />
          </View>
          <Caption size={11}>
            {def.sector} · {durationStr} · {Math.round(def.successPct * 100)}%
            success
          </Caption>
          <Caption localize size={11}>{def.description}</Caption>
        </View>
      </View>

      <View style={s.mt8}>
        <Caption size={12}>
          Return:{" "}
          <ValueSm size={12} ink="good">
            {fmtMult(def.minReturn)}
          </ValueSm>{" "}
          —{" "}
          <ValueSm size={12} ink="money">
            {fmtMult(def.maxReturn)}
          </ValueSm>{" "}
          on success
        </Caption>
      </View>

      {!isActive && (
        <>
          <Well style={s.mt10} contentStyle={s.investRow}>
            <T3D variant="value" size={14} ink="good">
              $
            </T3D>
            <Input3D
              style={s.input}
              keyboardType="numeric"
              placeholder={fmt(def.minInvest)}
              value={rawAmt}
              onChangeText={onAmtChange}
            />
            <Pressable
              onPress={() => onAmtChange(String(def.minInvest))}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Set minimum investment"
            >
              <ValueSm localize size={11} ink="money">
                MIN
              </ValueSm>
            </Pressable>
            <Pressable
              onPress={handleMax}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Set maximum investment"
            >
              <ValueSm localize size={11} ink="money">
                MAX
              </ValueSm>
            </Pressable>
          </Well>
          <Btn3D
            label={slotsAvail ? "Invest" : "Full"}
            material={material}
            size="sm"
            fullWidth
            muted={!canInvest}
            haptic="success"
            style={s.mt10}
            onPress={() => onInvest(def.id, clampedAmt)}
          />
        </>
      )}
      <Caption size={11} style={s.mt8}>
        {fmt(def.minInvest)} — {fmt(def.maxInvest)}
      </Caption>
    </Panel>
  );
});

const VenturesTab = memo(function VenturesTab() {
  const activeVentures = useGameStore((s) => s.activeVentures);
  const totalVentureProfit = useGameStore((s) => s.totalVentureProfit);
  const completedCount = useGameStore((s) => s.completedVentureCount);
  const investInVenture = useGameStore((s) => s.investInVenture);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const slots = 3;
  const slotsUsed = activeVentures.length;
  const slotsAvail = slotsUsed < slots;

  const handleAmtChange = useCallback((id: string, val: string) => {
    setAmounts((p) => ({ ...p, [id]: val }));
  }, []);

  const handleInvest = useCallback(
    (id: string, amt: number) => {
      investInVenture(id, amt);
    },
    [investInVenture]
  );

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <StatStrip>
        <Cell
          value={`${totalVentureProfit >= 0 ? "+" : ""}${fmt(
            totalVentureProfit
          )}`}
          label="Total P&L"
          ink={totalVentureProfit >= 0 ? "good" : "bad"}
          hero
        />
        <Cell
          value={`${slotsUsed}/${slots}`}
          label="Slots"
          ink={slotsUsed >= slots ? "bad" : "primary"}
        />
        <Cell value={String(completedCount)} label="Completed" />
      </StatStrip>

      {activeVentures.length > 0 && (
        <>
          <SectionTitle title="Active Investments" />
          {activeVentures.map((av) => (
            <ActiveVentureCard key={av.instanceId} av={av} />
          ))}
        </>
      )}

      <SectionTitle title="Opportunities" />
      {VENTURE_CATALOG.map((def) => (
        <VentureOpportunityCard
          key={def.id}
          def={def}
          isActive={activeVentures.some((av) => av.ventureId === def.id)}
          slotsAvail={slotsAvail}
          rawAmt={amounts[def.id] ?? ""}
          onAmtChange={(val: string) => handleAmtChange(def.id, val)}
          onInvest={handleInvest}
        />
      ))}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// BLACK MARKET TAB
// ────────────────────────────────────────────────────────────────────────────
/**
 * `trading` is gone. It was a price ticker with Buy/Sell buttons — the stock
 * screen with a different catalogue, and therefore a system with no identity of
 * its own. It split into two verbs that stocks does not have: bidding against
 * named rivals for a timed lot (`floor`) and setting your own ask and fielding
 * offers (`stash`). See `components/blackmarket/`.
 */
type BmSubTab = "floor" | "stash" | "contacts" | "territory" | "deals";

function HeatBar({ heat }: { heat: number }) {
  const material: MaterialName =
    heat >= 90 ? "red" : heat >= 70 ? "gold" : heat >= 40 ? "orange" : "green";
  return (
    <View>
      <View style={s.rowBetween}>
        <Label localize>Heat</Label>
        <ValueSm
          size={13}
          ink={heat >= 70 ? (heat >= 90 ? "bad" : "warn") : "good"}
        >
          {Math.round(heat)}%
        </ValueSm>
      </View>
      <Bar3D value={heat / 100} material={material} height={14} style={s.mt4} />
    </View>
  );
}

const OfficialCard = memo(function OfficialCard({
  off,
  bribed,
  infamy,
  bribeOfficial,
}: {
  off: (typeof CORRUPT_OFFICIALS)[number];
  bribed: boolean;
  infamy: number;
  bribeOfficial: (id: string) => boolean;
}) {
  const toast = useToast();
  const locked = infamy < off.minInfamy;
  const canAfford = useGameStore((s) => {
    if (locked || bribed) return false;
    const m = s.money;
    return typeof m === "number"
      ? m >= off.bribeCost
      : (m as any).gte?.(off.bribeCost) ?? false;
  });
  // UI polish: the slot used to be hard-coded 'dim' any time `!bribed`, so an
  // official you could fully afford to bribe right now still read as locked.
  // `canAfford` is already false while `locked` is true, so this one check
  // covers both "can't act yet" reasons without adding a new condition.
  const slotMaterial: MaterialName = bribed
    ? "green"
    : canAfford
    ? "blue"
    : "dim";

  return (
    <Panel padding={12} style={locked && !bribed ? s.dim : undefined}>
      <View style={s.row}>
        <Slot3D
          size={44}
          material={slotMaterial}
          locked={locked}
          image={off.image}
          icon={<Icon3D name="legal" size={21} material={slotMaterial} />}
        />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value localize size={14} numberOfLines={1} containerStyle={s.shrink}>
              {off.name}
            </Value>
            {bribed && <Chip label="Active" material="green" />}
            {!bribed && !locked && canAfford && (
              <Chip label="Can Bribe" material="blue" />
            )}
          </View>
          <Caption localize size={11}>{off.title}</Caption>
          <ValueSm size={12} ink="good">
            {off.benefit}
          </ValueSm>
          {locked && (
            <Caption localize size={11} style={s.mt4}><GameLocalizedMessage2 message={"Requires {{v1}} infamy to approach"} values={{v1: (off.minInfamy)}} /></Caption>
          )}
        </View>
      </View>
      {!locked && !bribed && (
        <Btn3D
          label="Bribe"
          sublabel={fmt(off.bribeCost)}
          material="blue"
          size="md"
          fullWidth
          muted={!canAfford}
          glow={canAfford}
          haptic="success"
          style={s.mt10}
          onPress={() => {
            const ok = bribeOfficial(off.id);
            if (ok)
              toast.show({
                variant: "success",
                title: `${off.name} Bribed`,
                subtitle: "They will now look the other way",
              });
            else
              toast.show({
                variant: "error",
                title: "Cannot Afford",
                subtitle: `Needs ${fmt(off.bribeCost)}`,
              });
          }}
        />
      )}
    </Panel>
  );
});

const TerritoryCard = memo(function TerritoryCard({
  def,
  owned,
  influence,
  streetCred,
  buyTerritory,
}: {
  def: (typeof TERRITORY_CATALOG)[number];
  owned: boolean;
  influence: number;
  streetCred: number;
  buyTerritory: (id: TerritoryId) => void;
}) {
  const canAfford = influence >= def.cost;
  const hasMinCred = streetCred >= def.minStreetCred;
  const blocked = !canAfford || !hasMinCred;
  // UI polish: a territory you could already afford still rendered as
  // permanently 'dim' (= locked/unaffordable in this kit's own vocabulary)
  // until you actually claimed it — the same "can act, painted like you
  // can't" mismatch this codebase already fixed on the Crime tab's Execute
  // button and on `MergerCard`. `claimable` just names the two booleans
  // this card was already computing.
  const claimable = !owned && !blocked;
  const material = materialForColor(def.color, "blue");
  const slotMaterial: MaterialName = owned
    ? material
    : claimable
    ? "green"
    : "dim";

  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D
          size={44}
          material={slotMaterial}
          icon={
            <Icon3D
              name={TERRITORY_GLYPH[def.id]}
              size={21}
              material={glyphOn(
                slotMaterial === "dim" ? "slate" : slotMaterial
              )}
            />
          }
        />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value localize
              size={14}
              ink={owned ? "good" : "primary"}
              numberOfLines={1}
              containerStyle={s.shrink}
            >
              {def.name}
            </Value>
            {owned && <Chip label="Owned" material={material} />}
            {claimable && <Chip label="Can Claim" material="green" />}
          </View>
          <Caption localize size={11}>{def.description}</Caption>
          <View style={s.titleRow}>
            <Chip label={`−${def.heatDecayBonus}/min heat`} material="green" />
            <Chip
              label={`+${def.influencePerMin}/min influence`}
              material="blue"
            />
            {def.passiveIncome > 0 && (
              <Chip label={`+${fmtIPS(def.passiveIncome)}/s`} material="gold" />
            )}
          </View>
        </View>
      </View>
      {!owned && (
        <View style={s.rowBetween}>
          <ValueSm localize size={12} ink={canAfford ? "primary" : "bad"}><GameLocalizedMessage2 message={"{{v1}}/{{v2}} influence"} values={{v1: (influence.toFixed(0)), v2: (def.cost)}} /></ValueSm>
          <Btn3D
            label={
              !hasMinCred ? "Need Cred" : canAfford ? "Claim" : "Not Enough"
            }
            material={material}
            size="sm"
            muted={blocked}
            glow={claimable}
            haptic="success"
            onPress={() => buyTerritory(def.id)}
          />
        </View>
      )}
      {!owned && !hasMinCred && (
        <Caption localize size={11} ink="bad" style={s.mt4}><GameLocalizedMessage2 message={"Requires {{v1}} street cred"} values={{v1: (def.minStreetCred)}} /></Caption>
      )}
    </Panel>
  );
});

const BlackMarketDealCard = memo(function BlackMarketDealCard({
  deal,
  buyBlackMarketDeal,
}: {
  deal: any;
  buyBlackMarketDeal: (id: string) => boolean;
}) {
  const toast = useToast();
  const canBuy = useGameStore((s) => {
    const m = s.money;
    return typeof m === "number"
      ? m >= deal.cost
      : (m as any).gte?.(deal.cost) ?? false;
  });
  const rarity = deal.rarity ?? "common";
  const rarityMat: MaterialName =
    rarity === "legendary" ? "gold" : rarity === "rare" ? "purple" : "blue";
  const DEAL_MATERIAL: Record<string, MaterialName> = {
    cash_drop: "gold",
    stock_dump: "green",
    rep_boost: "blue",
    research_skip: "purple",
    property_discount: "orange",
    income_surge: "red",
  };
  const material = DEAL_MATERIAL[deal.type] ?? "blue";

  return (
    <Panel padding={12} headerTone={material}>
      <View style={s.row}>
        <Slot3D
          size={48}
          material={material}
          icon={
            <Icon3D
              name={DEAL_GLYPH[deal.type as DealType]}
              size={24}
              material={glyphOn(material)}
            />
          }
        />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value size={14} numberOfLines={1} containerStyle={s.shrink}>
              {deal.name}
            </Value>
            <Chip
              label={
                DEAL_RARITY_LABEL[rarity as keyof typeof DEAL_RARITY_LABEL]
              }
              material={rarityMat}
            />
          </View>
          <Caption localize size={11}>{deal.description}</Caption>
          {deal.repCost > 0 && (
            <ValueSm size={11} ink="bad">
              −{deal.repCost} reputation
            </ValueSm>
          )}
        </View>
      </View>
      <Btn3D
        label="Buy"
        sublabel={fmt(deal.cost)}
        material={material}
        size="md"
        fullWidth
        muted={!canBuy}
        haptic="success"
        style={s.mt10}
        onPress={() => {
          const ok = buyBlackMarketDeal(deal.id);
          if (ok)
            toast.show({
              variant: "success",
              title: `${deal.name} activated`,
              subtitle: deal.description,
            });
          else
            toast.show({
              variant: "error",
              title: "Cannot buy",
              subtitle:
                deal.type === "research_skip"
                  ? "No active research or not enough cash"
                  : "Not enough cash",
            });
        }}
      />
    </Panel>
  );
});

const DealsSubTab = memo(function DealsSubTab({
  blackMarketDeals,
  blackMarketRefreshAt,
  heat,
  bmRerollCount,
  buyBlackMarketDeal,
  refreshBlackMarket,
  rerollBlackMarket,
  checkBlackMarketRefresh,
}: {
  blackMarketDeals: any[];
  blackMarketRefreshAt: number;
  heat: number;
  bmRerollCount: number;
  buyBlackMarketDeal: (id: string) => boolean;
  refreshBlackMarket: () => void;
  rerollBlackMarket: () => boolean;
  checkBlackMarketRefresh: () => void;
}) {
  const now = useScreenNow();
  const toast = useToast();

  useEffect(() => {
    checkBlackMarketRefresh();
  }, [now, checkBlackMarketRefresh]);

  const dealRefreshIn = Math.max(0, (blackMarketRefreshAt ?? 0) - now);
  const dealMins = Math.floor(dealRefreshIn / 60_000);
  const dealSecs = Math.floor((dealRefreshIn % 60_000) / 1000);

  const ips = useGameStore((s) => toNumberSafe(s.incomePerSecond()));
  const rerollCost =
    Math.max(5_000, ips * 60) * Math.pow(2, bmRerollCount ?? 0);
  const canAffordReroll = useGameStore((s) => {
    const m = s.money;
    return typeof m === "number"
      ? m >= rerollCost
      : (m as any).gte?.(rerollCost) ?? false;
  });
  const heatBonus = heat >= 60;

  return (
    <>
      <Panel
        padding={12}
        headerTone="purple"
        title="Underground Deals"
        titleIcon={<Icons.stealth size={17} color="#FFFFFF" />}
        titleRight={
          <Chip
            label={
              dealRefreshIn > 0
                ? `${dealMins}m ${String(dealSecs).padStart(2, "0")}s`
                : "Ready"
            }
            material="blue"
          />
        }
      >
        <Caption localize size={12}><GameLocalizedMessage2 message={"Rotating offers, each buyable once.{{v1}}"} values={{v1: (heatBonus
            ? " Your heat earned a 4th deal slot."
            : " Reach 60 heat for a 4th deal slot.")}} translateValues={["v1"]} /></Caption>
        <Bar3D
          value={Math.max(0, 1 - dealRefreshIn / (DEAL_REFRESH_SEC * 1000))}
          material="purple"
          height={12}
          style={s.mt10}
        />
        <Btn3D
          label={
            bmRerollCount > 0
              ? `Pay Off Fixer (re-roll ${bmRerollCount + 1})`
              : "Pay Off Fixer — new deals now"
          }
          sublabel={fmt(rerollCost)}
          material="slate"
          size="md"
          fullWidth
          muted={!canAffordReroll}
          style={s.mt10}
          onPress={() => {
            const ok = rerollBlackMarket();
            if (ok)
              toast.show({
                variant: "success",
                title: "Fresh deals on the table",
                subtitle: "The fixer found new sellers",
              });
            else
              toast.show({
                variant: "error",
                title: "Cannot afford fixer",
                subtitle: `Needs ${fmt(rerollCost)}`,
              });
          }}
        />
      </Panel>

      {blackMarketDeals.length === 0 && (
        <EmptyState
          icon="stealth"
          title="No active deals"
          caption="The fixer has nothing on offer right now."
          action={{ label: "Contact Fixer", onPress: refreshBlackMarket }}
        />
      )}

      {blackMarketDeals.map((deal) => (
        <BlackMarketDealCard
          key={deal.id}
          deal={deal}
          buyBlackMarketDeal={buyBlackMarketDeal}
        />
      ))}
    </>
  );
});

const BlackMarketTab = memo(function BlackMarketTab() {
  const dirtyMoney = useGameStore((s) => s.dirtyMoney);
  const heat = useGameStore((s) => s.heat);
  const streetCred = useGameStore((s) => s.streetCred);
  const influence = useGameStore((s) => s.influence);
  const ownedTerritories = useGameStore((s) => s.ownedTerritories);
  const raidActive = useGameStore((s) => s.raidActive);
  const raidLossAmt = useGameStore((s) => s.raidLossAmt);
  const blackMarketDeals = useGameStore((s) => s.blackMarketDeals);
  const blackMarketRefreshAt = useGameStore((s) => s.blackMarketRefreshAt);
  const bribedOfficials = useGameStore((s) => s.bribedOfficials);
  const bribeOfficial = useGameStore((s) => s.bribeOfficial);
  const infamy = useGameStore((s) => s.infamy);
  const buyTerritory = useGameStore((s) => s.buyTerritory);
  const dismissRaid = useGameStore((s) => s.dismissRaid);
  const buyBlackMarketDeal = useGameStore((s) => s.buyBlackMarketDeal);
  const refreshBlackMarket = useGameStore((s) => s.refreshBlackMarket);
  const rerollBlackMarket = useGameStore((s) => s.rerollBlackMarket);
  const bmRerollCount = useGameStore((s) => s.bmRerollCount);
  const checkBlackMarketRefresh = useGameStore(
    (s) => s.checkBlackMarketRefresh
  );

  const [bmTab, setBmTab] = useState<BmSubTab>("floor");

  // Street cred still decides what the room will sell you — the goods below
  // this line never come up on the floor.
  const lockedGoods = useMemo(
    () => CONTRABAND_CATALOG.filter((c) => streetCred < c.minCred),
    [streetCred]
  );

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      {raidActive && (
        <Panel
          padding={12}
          headerTone="red"
          title="Police Raid"
          titleIcon={<Icons.warning size={17} color="#FFFFFF" />}
        >
          <Caption localize size={12}><GameLocalizedMessage2 message={"You lost {{v1}} and some inventory was seized."} values={{v1: (fmt(raidLossAmt))}} /></Caption>
          <Btn3D
            label="Dismiss"
            material="slate"
            size="sm"
            style={s.mt10}
            onPress={dismissRaid}
          />
        </Panel>
      )}

      {/* The bar only earns its row once there is heat to show; at 0% the strip says it. */}
      {heat >= 1 && <Panel padding={12}>
        <HeatBar heat={heat} />
      </Panel>}

      <StatStrip>
        <Cell value={`${Math.round(heat)}%`} label="Heat" ink={heat >= 90 ? "bad" : heat >= 40 ? "warn" : "good"} />
        {/* ⚠️ FLOOR, not `toFixed(1)`. Both stats are compared against INTEGER
            thresholds that this same screen prints bare — "Requires 200 Street
            Cred" three panels down, and every territory `def.cost` — so a tile
            reading "400.0" beside a gate reading "400" invents a precision the
            rest of the surface does not use. Flooring is also the safe
            direction: rounding would print 400 at 399.6 and the gate would
            still refuse you. `credPerSale` is fractional (0.2/unit), so the
            fraction is real — it just isn't what the number is FOR. */}
        <Cell
          value={Math.floor(streetCred).toLocaleString()}
          label="Street Cred"
          ink="money"
          hero
        />
        <Cell
          value={Math.floor(influence).toLocaleString()}
          label="Influence"
        />
        <Cell value={fmt(dirtyMoney)} label="Dirty money" ink={dirtyMoney > 0 ? "bad" : "primary"} />
      </StatStrip>

      {dirtyMoney > 0 && (
        <Panel
          padding={12}
          headerTone="gold"
          title={`${fmt(dirtyMoney)} dirty money`}
          titleIcon={
            <Icon3D name="money" size={17} material={glyphOn("gold")} flat />
          }
        >
          <Caption localize size={12}>Launder it in Underworld › Crime › Overview before a raid takes a cut.</Caption>
        </Panel>
      )}

      <Tabs3D
        tabs={[
          { key: "floor", label: "Floor", glyph: "coins" },
          { key: "stash", label: "Stash", glyph: "briefcase" },
          { key: "contacts", label: "Contacts", glyph: "user" },
          { key: "territory", label: "Territory", glyph: "globe" },
          { key: "deals", label: "Deals", glyph: "contract" },
        ]}
        active={bmTab}
        onChange={(k) => setBmTab(k as BmSubTab)}
        material="purple"
        scrollable
      />

      {/* ── FLOOR ── the buy side: bid against named rivals for a timed lot */}
      {bmTab === "floor" && (
        <>
          {heat >= 70 && (
            <Panel padding={10}>
              <Caption localize size={12} ink="warn">
                {heat >= 90
                  ? "Extreme heat: a raid is close. Sell goods or lie low."
                  : "High heat: owned territory cools it faster."}
              </Caption>
            </Panel>
          )}
          <FloorTab />
          {lockedGoods.length > 0 && (
            <>
              {/* One panel, one sentence: five cards each repeating "these never
                  come up on the floor" said the same thing five times. */}
              <Panel padding={12} title="Unlocks with Street Cred" headerTone="purple"
                titleIcon={<Icon3D name="locked" size={17} material={glyphOn("purple")} flat />}>
                <Caption localize size={11}>The floor only auctions goods your Street Cred covers. Sell on the Stash desk to earn more.</Caption>
                {lockedGoods.map((def: any) => (
                  <View key={def.id} style={s.lockedRow} testID="bm-locked-good">
                    <Icon3D name={CONTRABAND_GLYPH[def.category as keyof typeof CONTRABAND_GLYPH] ?? "store"} size={18} material="dim" />
                    <ValueSm size={13} style={s.flex1} numberOfLines={1}>{def.name}</ValueSm>
                    <Caption size={11} ink="soft">{`${Math.floor(streetCred).toLocaleString()} / ${def.minCred.toLocaleString()}`}</Caption>
                  </View>
                ))}
              </Panel>
            </>
          )}
        </>
      )}

      {/* ── STASH ── the sell side: your ask, their offers */}
      {bmTab === "stash" && <StashTab />}

      {/* ── CONTACTS ── */}
      {bmTab === "contacts" && (
        <>
          <Panel
            padding={12}
            headerTone="purple"
            title="Corrupt Officials"
            titleIcon={
              <Icon3D name="user" size={17} material={glyphOn("purple")} flat />
            }
          >
            <Caption localize size={12}>
              The right people on your payroll make problems disappear. One-time
              bribe — benefits apply permanently.
            </Caption>
          </Panel>

          <StatStrip>
            <Cell value={String(infamy)} label="Infamy" ink="bad" />
            <Cell
              value={`${(bribedOfficials ?? []).length}/${
                CORRUPT_OFFICIALS.length
              }`}
              label="On Payroll"
              ink="good"
            />
          </StatStrip>

          {CORRUPT_OFFICIALS.map((off) => (
            <OfficialCard
              key={off.id}
              off={off}
              bribed={(bribedOfficials ?? []).includes(off.id)}
              infamy={infamy}
              bribeOfficial={bribeOfficial}
            />
          ))}
        </>
      )}

      {/* ── TERRITORY ── */}
      {bmTab === "territory" && (
        <>
          <Panel
            padding={12}
            headerTone="purple"
            title="Territory Control"
            titleIcon={
              <Icon3D
                name="globe"
                size={17}
                material={glyphOn("purple")}
                flat
              />
            }
          >
            <Caption localize size={12}>
              Claim turf to decay heat faster, generate Influence, and earn
              passive income. Cost is paid in Influence — earn it from owned
              territories.
            </Caption>
          </Panel>

          {TERRITORY_CATALOG.map((def) => (
            <TerritoryCard
              key={def.id}
              def={def}
              owned={ownedTerritories.includes(def.id)}
              influence={influence}
              streetCred={streetCred}
              buyTerritory={buyTerritory}
            />
          ))}
        </>
      )}

      {/* ── DEALS ── */}
      {bmTab === "deals" && (
        <DealsSubTab
          blackMarketDeals={blackMarketDeals}
          blackMarketRefreshAt={blackMarketRefreshAt ?? 0}
          heat={heat}
          bmRerollCount={bmRerollCount}
          buyBlackMarketDeal={buyBlackMarketDeal}
          refreshBlackMarket={refreshBlackMarket}
          rerollBlackMarket={rerollBlackMarket}
          checkBlackMarketRefresh={checkBlackMarketRefresh}
        />
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// AUCTION TAB
// ────────────────────────────────────────────────────────────────────────────
const QUICK_BID_MULTS = [1.05, 1.1, 1.25, 1.5] as const;
const QUICK_BID_LABELS = ["+5%", "+10%", "+25%", "+50%"] as const;

const AuctionNextInCell = memo(function AuctionNextInCell({
  lastEnd,
  hasAuction,
}: {
  lastEnd: number;
  hasAuction: boolean;
}) {
  const now = useScreenNow();
  if (hasAuction) return <Cell value="—" label="Next In" />;
  const nextAuctionIn = Math.max(
    0,
    Math.ceil((lastEnd + 10 * 60_000 - now) / 1000)
  );
  const nextMins = Math.floor(nextAuctionIn / 60);
  const nextSecs = nextAuctionIn % 60;
  return (
    <Cell
      value={
        nextAuctionIn > 0
          ? `${nextMins}m ${String(nextSecs).padStart(2, "0")}s`
          : "NOW"
      }
      label="Next In"
    />
  );
});

const AuctionWaitingCard = memo(function AuctionWaitingCard({
  lastEnd,
  onTryStart,
}: {
  lastEnd: number;
  onTryStart: () => void;
}) {
  const now = useScreenNow();
  const nextAuctionIn = Math.max(
    0,
    Math.ceil((lastEnd + 10 * 60_000 - now) / 1000)
  );
  const nextMins = Math.floor(nextAuctionIn / 60);
  const nextSecs = nextAuctionIn % 60;

  return (
    <Panel padding={20} headerTone="gold" elevation="lg">
      <View style={s.center}>
        <Slot3D
          size={72}
          material="gold"
          icon={<Icon3D name="trophy" size={34} material={glyphOn("gold")} />}
        />
        <T3D localize variant="title" size={17} align="center" style={s.mt10}>
          {nextAuctionIn > 0
            ? <GameLocalizedMessage message={"Next auction in {{v1}}m {{v2}}s"} values={{v1: (nextMins), v2: (String(nextSecs).padStart(
                2,
                "0"
              ))}} />
            : "Auction House Ready"}
        </T3D>
        <Caption localize size={12} align="center" style={s.mt4}>
          Rare assets, income generators, and power items up for bid every 10
          minutes.
        </Caption>
        {nextAuctionIn === 0 ? (
          <Btn3D
            label="Start Auction"
            material="gold"
            size="lg"
            fullWidth
            glow
            haptic="success"
            style={s.mt10}
            onPress={onTryStart}
          />
        ) : (
          <Bar3D
            value={Math.min(1 - nextAuctionIn / 600, 1)}
            material="gold"
            height={14}
            style={s.mt10}
          />
        )}
      </View>
    </Panel>
  );
});

const QuickBidBtn = memo(function QuickBidBtn({
  mult,
  label,
  currentBid,
  onBid,
}: {
  mult: number;
  label: string;
  currentBid: number;
  onBid: (amt: number) => boolean;
}) {
  const amt = Math.ceil(currentBid * mult);
  const canAfford = useGameStore((s) => {
    const m = s.money;
    return typeof m === "number" ? m >= amt : (m as any).gte?.(amt) ?? false;
  });

  return (
    <Btn3D
      label={label}
      sublabel={fmt(amt)}
      material="blue"
      size="sm"
      style={s.flex1}
      muted={!canAfford}
      disabled={!canAfford}
      haptic="none"
      onPress={() => onBid(amt)}
    />
  );
});

const LiveAuctionView = memo(function LiveAuctionView({
  auction,
  onBid,
}: {
  auction: any;
  onBid: (amt: number) => boolean;
}) {
  const now = useScreenNow();
  const [bidInput, setBidInput] = useState("");

  const remaining = Math.max(0, auction.endsAt - now);
  const elapsed = AUCTION_DURATION_MS - remaining;
  const pct = Math.min(elapsed / AUCTION_DURATION_MS, 1);
  const urgent = remaining < 60_000;
  const warning = !urgent && remaining < 180_000;
  const timerMat: MaterialName = urgent ? "red" : warning ? "gold" : "green";
  const aMinutes = Math.floor(remaining / 60_000);
  const aSeconds = Math.floor((remaining % 60_000) / 1000);
  const minBid = Math.ceil(auction.currentBid * 1.05);
  const customAmt = parseFloat(bidInput.replace(/,/g, "")) || 0;
  const canBidCustom = useGameStore((s) => {
    if (!Number.isSafeInteger(customAmt) || customAmt < minBid) return false;
    const m = s.money;
    return typeof m === "number"
      ? m >= customAmt
      : (m as any).gte?.(customAmt) ?? false;
  });
  const isLeading = auction.bidLeader === "player";
  const isAsset = auction.type === "income_asset";
  const assetIPS = isAsset ? Math.floor(auction.payload / 1000) / 100 : 0;
  const assetHours = isAsset ? auction.payload % 1000 : 0;

  const handleCustomBid = () => {
    if (canBidCustom && onBid(customAmt)) setBidInput("");
  };

  return (
    <>
      <Panel
        padding={10}
        headerTone={
          isLeading ? "green" : auction.bidLeader === "npc" ? "red" : "slate"
        }
      >
        <View style={s.statusRow}>
          <Icon3D
            name={
              isLeading
                ? "trophy"
                : auction.bidLeader === "npc"
                ? "warning"
                : "clock"
            }
            size={14}
            material={
              isLeading
                ? "green"
                : auction.bidLeader === "npc"
                ? "red"
                : "slate"
            }
            flat
          />
          <ValueSm localize
            size={13}
            ink={
              isLeading ? "good" : auction.bidLeader === "npc" ? "bad" : "soft"
            }
            align="center"
            numberOfLines={2}
            containerStyle={s.shrink}
          >
            {isLeading
              ? <GameLocalizedMessage message={"You're winning — {{v1}}"} values={{v1: (fmt(auction.currentBid))}} />
              : auction.bidLeader === "npc"
              ? <GameLocalizedMessage message={"Outbid — {{v1}} at {{v2}}"} values={{v1: (NPC_BIDDER_NAMES[
                    auction.bidLog.length % NPC_BIDDER_NAMES.length
                  ]), v2: (fmt(auction.currentBid))}} />
              : "No bids yet. Be first!"}
          </ValueSm>
        </View>
      </Panel>

      <Panel
        padding={12}
        headerTone={isLeading ? "green" : "gold"}
        elevation="lg"
      >
        <View style={s.row}>
          <Slot3D
            size={52}
            material="gold"
            icon={
              <Icon3D
                name={AUCTION_GLYPH[auction.type as AuctionItemType]}
                size={26}
                material={glyphOn("gold")}
              />
            }
          />
          <View style={s.shrink}>
            <Value size={15}>{auction.name}</Value>
            <View style={s.titleRow}>
              <Chip label={auction.type.replace("_", " ")} material="gold" />
              <Chip
                label={`Est. value ${fmt(auction.npcMaxBid * 1.3)}`}
                material="slate"
              />
            </View>
            <Caption localize size={12}>{auction.description}</Caption>
            {isAsset && (
              <Well contentStyle={s.assetHighlight} style={s.mt8}>
                <ValueSm localize size={12} ink="good"><GameLocalizedMessage2 message={"+{{v1}}/s for {{v2}}h"} values={{v1: (fmt(assetIPS)), v2: (assetHours)}} /></ValueSm>
                <ValueSm localize size={12} ink="money"><GameLocalizedMessage2 message={"Total: {{v1}}"} values={{v1: (fmt(assetIPS * 3600 * assetHours))}} /></ValueSm>
              </Well>
            )}
          </View>
        </View>

        <Bar3D
          value={1 - pct}
          material={timerMat}
          height={18}
          style={s.mt10}
          label={`${aMinutes}:${String(aSeconds).padStart(2, "0")}`}
        />
      </Panel>

      <Panel padding={12}>
        <View style={s.rowBetween}>
          <View>
            <Label localize>Current Bid</Label>
            <T3D variant="hero" size={22} ink={isLeading ? "good" : "primary"}>
              {fmt(auction.currentBid)}
            </T3D>
          </View>
          <View style={s.alignEnd}>
            <Label localize size={9}>Min Raise</Label>
            <ValueSm size={13}>{fmt(minBid)}</ValueSm>
          </View>
        </View>

        <Label localize style={s.mt10}>Quick Bid</Label>
        <Caption localize size={10}>Payment settles at close. Keep the bid available.</Caption>
        <View style={s.actionRow}>
          {QUICK_BID_MULTS.map((mult, idx) => (
            <QuickBidBtn
              key={mult}
              mult={mult}
              label={QUICK_BID_LABELS[idx]}
              currentBid={auction.currentBid}
              onBid={onBid}
            />
          ))}
        </View>

        <Well style={s.mt10} contentStyle={s.investRow}>
          <Input3D
            style={s.input}
            keyboardType="numeric"
            placeholder={`Custom bid (min ${fmt(minBid)})`}
            value={bidInput}
            onChangeText={setBidInput}
          />
        </Well>
        <Btn3D
          label="Bid"
          material="gold"
          size="md"
          fullWidth
          muted={!canBidCustom}
          disabled={!canBidCustom}
          haptic="none"
          style={s.mt8}
          onPress={handleCustomBid}
        />
      </Panel>

      {auction.bidLog.length > 0 && (
        <Panel
          flush
          title="Live Bid Feed"
          titleIcon={<Icons.book size={16} color="#FFFFFF" />}
        >
          {[...auction.bidLog]
            .reverse()
            .slice(0, 5)
            .map((entry: any, i: number) => {
              const isPlayer = entry.who === "player";
              const npcName =
                NPC_BIDDER_NAMES[
                  (i + auction.bidLog.length) % NPC_BIDDER_NAMES.length
                ];
              return (
                <Panel.Row key={i} first={i === 0}>
                  <View style={s.rowBetween}>
                    <View style={s.bidderRow}>
                      <Icon3D
                        name={isPlayer ? "user" : "terminal"}
                        size={13}
                        material={isPlayer ? "green" : "slate"}
                        flat
                      />
                      <ValueSm
                        size={12}
                        ink={isPlayer ? "good" : "soft"}
                        numberOfLines={1}
                      >
                        {isPlayer ? "You" : npcName}
                      </ValueSm>
                    </View>
                    <ValueSm size={13} ink={isPlayer ? "good" : "primary"}>
                      {fmt(entry.amount)}
                    </ValueSm>
                  </View>
                </Panel.Row>
              );
            })}
        </Panel>
      )}
    </>
  );
});

const AuctionTab = memo(function AuctionTab() {
  const auction = useGameStore((s) => s.activeAuction);
  const wonCount = useGameStore((s) => s.auctionWonCount);
  const lastEnd = useGameStore((s) => s.lastAuctionEnd);
  const placeBid = useGameStore((s) => s.placeBid);
  const tryStart = useGameStore((s) => s.tryStartAuction);
  const toast = useToast();
  const handleBid = useCallback((amount: number) => {
    const placed = placeBid(amount);
    toast.show(placed
      ? { variant: 'success', title: 'Bid placed', subtitle: `${fmt(amount)} is now the leading bid.` }
      : { variant: 'error', title: 'Bid rejected', subtitle: 'Check your balance, amount, and auction timer.' });
    return placed;
  }, [placeBid, toast]);

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <StatStrip>
        <Cell value={String(wonCount)} label="Won" ink="money" hero />
        <Cell
          value={auction ? "LIVE" : "Waiting"}
          label="Status"
          ink={auction ? "good" : "muted"}
        />
        <AuctionNextInCell lastEnd={lastEnd} hasAuction={!!auction} />
      </StatStrip>

      {!auction ? (
        <AuctionWaitingCard lastEnd={lastEnd} onTryStart={tryStart} />
      ) : (
        <LiveAuctionView auction={auction} onBid={handleBid} />
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// HISTORY TAB
// ────────────────────────────────────────────────────────────────────────────
/**
 * ⚠️ `GlyphName`, not `keyof typeof Icons`.
 *
 * The ledger is the longest un-broken LIST in the app — seventeen transaction
 * types scrolling past in one column — which makes it the purest form of the
 * compare-them-in-a-row case the nav-icon note documents. Seven of the old keys
 * (`income`, `incomeDown`, `sparkles`, `clock`, `locked`, `coins`, `crown`)
 * resolved to `createImageGameIcon` BITMAPS, which multiply their source by
 * `scaleMultiplier` (2.4) inside an unclipped box and ignore the `color` prop —
 * so a 16px request drew a 38px picture in its own palette, overflowing the 36px
 * `Slot3D` it was supposed to sit inside, while the row above it drew a tidy
 * white vector. Every mark is an `Icon3D` glyph now, so all seventeen are the
 * same size and take the slot's material by construction.
 *
 * The pairs that share a concept are separated by MATERIAL, not by glyph:
 * property purchase/sale is one `property` mark in red vs green, which is the
 * "carry the category, never the item" rule. The one exception is stocks, where
 * `trending`/`trendingDown` is the direction itself.
 */
type TxMeta = { icon: GlyphName; material: MaterialName; label: string };

function getTxMeta(type: string, amount: number): TxMeta {
  const isIncome = amount >= 0;
  switch (type) {
    case "buy_property":
      return { icon: "property", material: "red", label: "Property Purchase" };
    case "sell_property":
      return { icon: "property", material: "green", label: "Property Sale" };
    case "upgrade":
      return { icon: "upgrade", material: "blue", label: "Upgrade" };
    case "stock_buy":
      return { icon: "trending", material: "red", label: "Stock Purchase" };
    case "stock_sell":
      return { icon: "trendingDown", material: "green", label: "Stock Sale" };
    case "goal":
      return { icon: "target", material: "gold", label: "Goal Reward" };
    case "challenge":
      return { icon: "trophy", material: "blue", label: "Challenge Reward" };
    case "daily_bonus":
      return { icon: "gift", material: "gold", label: "Daily Bonus" };
    case "contract":
      return { icon: "contract", material: "green", label: "Contract Payout" };
    case "venture":
      return { icon: "rocket", material: "green", label: "Venture Return" };
    case "offline":
      return { icon: "clock", material: "blue", label: "Offline Earnings" };
    case "crime":
      return { icon: "mask", material: "orange", label: "Crime Payout" };
    case "launder":
      return { icon: "sparkle", material: "blue", label: "Laundered Funds" };
    case "tax":
      return { icon: "legal", material: "red", label: "Tax Payment" };
    case "loan":
      return {
        icon: "money",
        material: isIncome ? "green" : "red",
        label: isIncome ? "Loan Received" : "Loan Repayment",
      };
    case "advisor":
      return { icon: "user", material: "red", label: "Advisor Salary" };
    case "prestige":
      return { icon: "crown", material: "gold", label: "Prestige Bonus" };
    default:
      return {
        icon: "coins",
        material: isIncome ? "green" : "red",
        label: "Transaction",
      };
  }
}

function fmtTxTime(ts: number, now: number): string {
  const diff = Math.max(0, now - ts);
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}h ago`;
  return `${Math.floor(diff / 86400_000)}d ago`;
}

const HistoryTab = memo(function HistoryTab() {
  const transactions = useGameStore((s) => s.transactions);
  const now = useScreenNow(60_000);
  const [filter, setFilter] = useState<"all" | "income" | "expense">("all");

  const totalIn = transactions
    .filter((t) => t.amount > 0)
    .reduce((sum, t) => sum + t.amount, 0);
  const totalOut = Math.abs(
    transactions
      .filter((t) => t.amount < 0)
      .reduce((sum, t) => sum + t.amount, 0)
  );
  const netFlow = totalIn - totalOut;

  const visible = transactions.filter((tx) => {
    if (filter === "income") return tx.amount > 0;
    if (filter === "expense") return tx.amount < 0;
    return true;
  });

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <StatStrip>
        <Cell value={fmt(totalIn)} label="Recent In" ink="good" />
        <Cell value={fmt(totalOut)} label="Recent Out" ink="bad" />
        <Cell
          value={`${netFlow >= 0 ? "+" : ""}${fmt(netFlow)}`}
          label="Recent Net"
          ink={netFlow >= 0 ? "good" : "bad"}
          hero
        />
      </StatStrip>

      <Tabs3D
        tabs={[
          { key: "all", label: `All · ${transactions.length}` },
          { key: "income", label: "Income" },
          { key: "expense", label: "Expenses" },
        ]}
        active={filter}
        onChange={(k) => setFilter(k as any)}
        material="blue"
      />

      {visible.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            {/* `slate`, not `dim` — an empty ledger is an absence, not a
                disabled control. Same rule the avatar picker follows. */}
            <Slot3D
              size={56}
              material="slate"
              icon={<Icon3D name="ledger" size={27} material="paper" />}
            />
            <Value localize size={15} align="center">
              No Transactions
            </Value>
            <Caption localize size={12} align="center">
              {filter === "all"
                ? "Activity will appear here as you play."
                : <GameLocalizedMessage message={"No {{v1}} transactions recorded yet."} values={{v1: (filter)}} />}
            </Caption>
          </View>
        </Panel>
      ) : (
        <Panel flush>
          {visible.map((tx, i) => {
            const meta = getTxMeta(tx.type, tx.amount);
            const isPos = tx.amount > 0;
            return (
              <Panel.Row key={tx.id} first={i === 0}>
                <View style={s.row}>
                  <Slot3D
                    size={36}
                    material={meta.material}
                    icon={
                      <Icon3D
                        name={meta.icon}
                        size={16}
                        material={glyphOn(meta.material)}
                      />
                    }
                  />
                  <View style={s.shrink}>
                    <ValueSm localize size={13} numberOfLines={1}>
                      {tx.label}
                    </ValueSm>
                    <View style={s.titleRow}>
                      <Chip label={meta.label} material={meta.material} />
                      <Caption size={10}>{fmtTxTime(tx.t, now)}</Caption>
                    </View>
                  </View>
                  <ValueSm size={13} ink={isPos ? "good" : "bad"}>
                    {isPos ? "+" : ""}
                    {fmt(tx.amount)}
                  </ValueSm>
                </View>
              </Panel.Row>
            );
          })}
        </Panel>
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// LOCKED FEATURE SCREEN
// ────────────────────────────────────────────────────────────────────────────
function LockedFeature({
  feature,
  featureName,
  teaser,
  glyph,
}: {
  feature: HQFeature;
  featureName: string;
  teaser: string;
  glyph: GlyphName;
}) {
  const hqLevel = useGameStore((s) => s.hqLevel);
  const requiredLevel = featureUnlockLevel(feature);
  const pct = Math.min(1, Math.max(0, (hqLevel - 1) / Math.max(1, requiredLevel - 1)));
  useEffect(() => { track('hq_locked_view', { bucket: featureBucket(feature) }); }, [feature]);

  return (
    <View style={s.lockedRoot}>
      <Panel padding={24} elevation="lg">
        <View style={s.center}>
          <Slot3D
            size={80}
            material="purple"
            locked
            icon={<Icon3D name={glyph} size={32} material="purple" flat />}
          />
          <T3D variant="title" size={20} align="center" style={s.mt10}>
            {featureName}
          </T3D>
          <ValueSm localize size={13} ink="money" align="center"><GameLocalizedMessage2 message={"Unlocks at HQ level {{v1}}"} values={{v1: (requiredLevel)}} /></ValueSm>
          <Caption size={13} align="center" style={s.mt8}>
            {teaser}
          </Caption>

          <Well style={s.mt10} contentStyle={s.lockedProgress}>
            <View style={s.rowBetween}>
              <Label localize size={9}>Your HQ</Label>
              <ValueSm localize size={12} ink="money"><GameLocalizedMessage2 message={"{{v1}} → {{v2}}"} values={{v1: translateLabel(hqLevelDef(hqLevel).title), v2: translateLabel(hqLevelDef(requiredLevel).title)}} /></ValueSm>
            </View>
            <Bar3D value={pct} material="purple" height={14} style={s.mt8} />
            <Caption localize size={11} style={s.mt8}>Follow your Boss's Orders on the Dashboard to upgrade your HQ.</Caption>
          </Well>
        </View>
      </Panel>
    </View>
  );
}

/** Primitive selector — returns a boolean, never a fresh object. */
const useHQFeature = (feature: HQFeature) =>
  useGameStore((s) => isFeatureUnlocked(s.hqLevel, feature, s.hqLegacyAccess));

// ────────────────────────────────────────────────────────────────────────────
// CONTENT EXPORTS (consumed by EmpireScreen)
// ────────────────────────────────────────────────────────────────────────────
export function BlackMarketContent() {
  const open = useHQFeature('blackMarket');
  if (!open)
    return (
      <LockedFeature
        feature="blackMarket"
        featureName="Black Market"
        glyph="crime"
        teaser="Trade contraband, bribe officials, and move through underground networks. High risk. Extreme reward."
      />
    );
  return <BlackMarketTab />;
}
export function StocksContent() {
  return <StocksDesk />;
}
export function ContractsContent() {
  return <ContractsTab />;
}
export function VenturesContent() {
  const open = useHQFeature('ventures');
  if (!open)
    return (
      <LockedFeature
        feature="ventures"
        featureName="Ventures"
        glyph="sparkle"
        teaser="High-return investment opportunities with fixed timelines. Put your capital to work in cutting-edge deals."
      />
    );
  return <VenturesTab />;
}
export function MergersContent() {
  return <MergersTab />;
}
export function AuctionContent() {
  const open = useHQFeature('auctions');
  if (!open)
    return (
      <LockedFeature
        feature="auctions"
        featureName="Auction House"
        glyph="hq"
        teaser="Bid on rare income assets, power surges, and exclusive items. Compete against live rivals in timed auctions."
      />
    );
  return <AuctionTab />;
}
export function HistoryContent() {
  return <HistoryTab />;
}

// ────────────────────────────────────────────────────────────────────────────
// STYLES
// ────────────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },

  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  spacer: { flex: 1 },
  alignEnd: { alignItems: "flex-end", gap: 1 },
  center: { alignItems: "center" },
  dim: { opacity: 0.5 },

  cell: {
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 4,
    gap: 2,
  },
  cellHero: {
    alignItems: "center",
    paddingVertical: 11,
    paddingHorizontal: 4,
    gap: 3,
  },
  lockedRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 10 },
  tileRow: { flexDirection: "row", gap: 8 },

  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    marginTop: 2,
  },
  bidderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginTop: 6,
    marginLeft: 4,
  },

  chip: { paddingHorizontal: 7, paddingVertical: 2 },

  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  mt12: { marginTop: 12 },

  actionRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
  },
  spacerFooter: { flex: 1 },

  timerChip: { alignSelf: "flex-start" },
  timerChipInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },

  rewardFooter: { gap: 8, marginTop: 10 },
  rewardChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },

  emptyBox: { alignItems: "center", gap: 8, paddingVertical: 6 },

  // Contracts
  reqRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  offerTerms: { gap: 8, padding: 10 },
  termsRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  ledgerScroll: { maxHeight: 380 },
  ledgerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 8,
  },
  speedRushRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  briefingHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 6,
  },
  briefingBreakdown: { gap: 6, padding: 10 },
  p10: { padding: 10 },


  // Ventures / auction inputs
  investRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    color: "#FFFFFF",
    fontFamily: "Fredoka_500Medium",
    fontSize: 14,
    padding: 0,
  },

  calloutRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  assetHighlight: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
  },

  lockedRoot: { flex: 1, padding: 12, justifyContent: "center" },
  lockedProgress: { padding: 12 },

  bottomPad: { height: 24 },
});
