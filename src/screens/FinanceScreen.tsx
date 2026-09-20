import { xpForLevel } from "../data/properties";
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
  STOCK_CATALOG,
  PROPERTY_CATALOG,
  VENTURE_CATALOG,
  DEAL_REFRESH_SEC,
  AUCTION_DURATION_MS,
  CONTRABAND_CATALOG,
  TERRITORY_CATALOG,
  DEAL_RARITY_LABEL,
  getPlayerLevel,
  PREMIUM_MEGA_TIERS,
  PREMIUM_HIGH_TIERS,
} from "../store/gameStore";
import {
  type StockDef,
  type StockShortPosition,
  type StockWhisper,
  type StockTradeWindow,
} from "../data/stocks";
// The three level gates live in one table with the LEVEL_UNLOCKS list the
// level-up celebration reads, so a retune moves the gate and the promise the
// modal made about it together, and cannot move only one.
import {
  VENTURES_LEVEL,
  BLACK_MARKET_LEVEL,
  AUCTION_LEVEL,
} from "../data/adBoosts";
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
import { BOARDROOM_CATALOG } from "../data/boardrooms";
import { BoardroomModal } from "../components/BoardroomModal";
import Svg, {
  Path as SvgPath,
  Circle as SvgCircle,
  Defs,
  LinearGradient as SvgGradient,
  Stop,
} from "react-native-svg";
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
  resolveMaterial,
  inkOnDark,
  glyphOn,
  INK_MATERIAL,
  type MaterialName,
  type InkRole,
  type GlyphName,
} from "../components/ui3d";

/**
 * UI POLISH PASS (presentation only)
 * ───────────────────────────────────
 * Nothing below changes what the store returns, what a handler computes, or
 * which branch any condition takes — every `useGameStore` selector,
 * calculation and `onPress` body is untouched. The edits are limited to:
 *
 *  1. A `hero` size on the shared `Cell` tile, so each tab's headline KPI
 *     (Portfolio Value, Merged, Earned, Total P&L, Street Cred, Won, Net
 *     Flow) reads at a glance instead of tying visually with its neighbours.
 *  2. Swapping the Stocks trading-limit strip from a hard-coded dark box
 *     (#131B2E / #1F2C47) to a themed `Well`, so it actually renders
 *     correctly in light mode instead of only in the dark skin it was
 *     authored against.
 *  3. Two "looks locked, isn't" fixes in Black Market (`TerritoryCard`,
 *     `OfficialCard`): both slots were hard-coded to the kit's `dim`
 *     ("locked / unaffordable") material any time the item hadn't been
 *     claimed yet — even once it was fully affordable. Both now reuse the
 *     `canAfford`/`blocked` booleans the card already computed to show the
 *     real state, with a small "Can Claim" / "Can Bribe" chip mirroring the
 *     "CAN MERGE" chip `MergerCard` already uses for the same moment.
 *  4. Small consistency passes: matching empty-state icon sizing/material
 *     across tabs, a `glow` on a few genuinely rare, worth-noticing CTAs
 *     (claim dividends, claim territory, bribe an official) rather than the
 *     high-frequency buy/sell/sign buttons, and tightened spacing in a
 *     couple of panels.
 */

/**
 * Sector → glyph.
 *
 * The catalogue is 1:1 sector-to-stock, so this is effectively a per-stock
 * glyph — but keying it on SECTOR means a new listing in an existing sector
 * inherits the right mark for free, and a new sector is a compile error here
 * rather than a silent fallback in the list.
 *
 * Replaces `stock.emoji`, which had the usual two problems in a compared
 * column: the system emoji font differs per device, and `₿`, `🏛️` and `✈️`
 * arrive at wildly different optical weights beside each other.
 */
const SECTOR_GLYPH: Record<string, GlyphName> = {
  Business: "briefcase",
  "Real Estate": "property",
  Finance: "money",
  Consumer: "crown",
  Industrial: "factory",
  Technology: "terminal",
  Mining: "gem",
  Aviation: "plane",
  Aerospace: "rocket",
  Crypto: "coins",
};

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
    <Well style={s.flex1} contentStyle={hero ? s.cellHero : s.cell}>
      <Value
        size={hero ? 18 : 14}
        ink={ink}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </Value>
      <Label size={hero ? 10 : 9} align="center" numberOfLines={1}>
        {label}
      </Label>
    </Well>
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
      <T3D variant="label" size={9} stroke={0}>
        {label}
      </T3D>
    </Surface3D>
  );
}

function volLabel(v: number): string {
  return v >= 0.18 ? "VOLATILE" : v >= 0.1 ? "NORMAL" : "STABLE";
}
function volMaterial(v: number): MaterialName {
  return v >= 0.18 ? "red" : v >= 0.1 ? "orange" : "green";
}
function volIcon(v: number): GlyphName {
  return v >= 0.18 ? "trending" : v >= 0.1 ? "legal" : "shield";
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

/** Tiny 20-tick sparkline. Kept as a plain View bar chart — no kit primitive needed. */
/**
 * The price sparkline.
 *
 * ── Why this is a LINE and not the bar chart it replaced ────────────────────
 * The old version drew twenty `<View>`s per stock, each with its height set to
 * `(v − min) / range`. Two problems, one visual and one structural:
 *
 * · **It normalised away the thing you wanted to see.** Every stock filled the
 *   full height of the box regardless of how much it had actually moved, so
 *   CryptoBit swinging 40% and BizCorp drifting 1% drew the identical jagged
 *   shape. The range row under the card is the only reason the difference was
 *   readable at all.
 * · **240 views.** Ten stocks × twenty bars, all re-rendering on every price
 *   tick, on a screen that also mounts a five-segment `Tabs3D` per card.
 *
 * One `<Svg>` with two paths and a dot is four nodes instead of twenty, and a
 * continuous line is what a price series actually looks like. The fill under
 * the line is what makes the direction legible at 54×22 without a legend.
 */
const MiniChart = React.memo(function MiniChart({
  history,
  width = 54,
  height = 22,
}: {
  history: number[];
  width?: number;
  height?: number;
}) {
  const pts = history.slice(-24);
  if (pts.length < 2) return <View style={{ width, height }} />;

  const min = Math.min(...pts);
  const max = Math.max(...pts);
  const range = max - min || 1;
  const up = pts[pts.length - 1] >= pts[0];
  const c = up ? inkOnDark.good : inkOnDark.bad;

  const dx = width / (pts.length - 1);
  const yOf = (v: number) => height - 2 - ((v - min) / range) * (height - 4);
  const line = pts
    .map(
      (v, i) =>
        `${i === 0 ? "M" : "L"}${(i * dx).toFixed(1)} ${yOf(v).toFixed(1)}`
    )
    .join(" ");
  const area = `${line} L${width.toFixed(1)} ${height} L0 ${height} Z`;
  const gid = `spark-${up ? "u" : "d"}`;

  return (
    <Svg width={width} height={height}>
      <Defs>
        <SvgGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c} stopOpacity={0.38} />
          <Stop offset="1" stopColor={c} stopOpacity={0} />
        </SvgGradient>
      </Defs>
      <SvgPath d={area} fill={`url(#${gid})`} />
      <SvgPath
        d={line}
        fill="none"
        stroke={c}
        strokeWidth={1.6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <SvgCircle cx={width} cy={yOf(pts[pts.length - 1])} r={2} fill={c} />
    </Svg>
  );
});

// ────────────────────────────────────────────────────────────────────────────
// STOCKS TAB
// ────────────────────────────────────────────────────────────────────────────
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

type StockFilter = "all" | "owned" | "gainers" | "losers";
const STOCK_QTY_OPTS = [
  { key: "x1", label: "×1" },
  { key: "x10", label: "×10" },
  { key: "x25", label: "×25" },
  { key: "x100", label: "×100" },
  { key: "max", label: "MAX" },
];

interface StockCardProps {
  stock: StockDef;
  sp: { price: number; history: number[] };
  held: number;
  avgCost: number;
  changePct: number;
  unrealized: number;
  holdVal: number;
  shortPos?: StockShortPosition;
  whisper?: StockWhisper;
  qtySel: string;
  buyQty: number;
  buyCost: number;
  sellQty: number;
  sellProceeds: number;
  remainingBuy: number;
  remainingSell: number;
  maxPerMin: number;
  buySecLeft: number;
  sellSecLeft: number;
  onSelectQty: (stockId: string, qtyKey: string) => void;
  onBuy: (
    stockId: string,
    qty: number,
    cost: number,
    ticker: string,
    remainingBuy: number,
    buySecLeft: number
  ) => void;
  onSell: (
    stockId: string,
    qty: number,
    price: number,
    avgCost: number,
    ticker: string,
    remainingSell: number,
    sellSecLeft: number
  ) => void;
  onShort: (stockId: string, qty: number, ticker: string) => void;
  onCover: (stockId: string) => void;
  onOpenBoardroom?: (stockId: string) => void;
}

const StockCard = React.memo(function StockCard({
  stock,
  sp,
  held,
  avgCost,
  changePct,
  unrealized,
  holdVal,
  shortPos,
  whisper,
  qtySel,
  buyQty,
  buyCost,
  sellQty,
  sellProceeds,
  remainingBuy,
  remainingSell,
  maxPerMin,
  buySecLeft,
  sellSecLeft,
  onSelectQty,
  onBuy,
  onSell,
  onShort,
  onCover,
  onOpenBoardroom,
}: StockCardProps) {
  const canBuy = useGameStore((s) => {
    if (buyQty <= 0) return false;
    return typeof s.money === "number"
      ? s.money >= buyCost
      : (s.money as any).gte?.(buyCost) ?? false;
  });
  const shortNotional = sp.price * buyQty;
  const shortCollateral = Math.ceil(shortNotional * 0.5);
  const shortTotalReq = Math.ceil(shortCollateral * 1.02);
  const canShort = useGameStore((s) => {
    return typeof s.money === "number"
      ? s.money >= shortTotalReq
      : (s.money as any).gte?.(shortTotalReq) ?? false;
  });

  const shortUnrealized = shortPos
    ? (shortPos.entryPrice - sp.price) * shortPos.shares
    : 0;
  const boardroomDef = BOARDROOM_CATALOG[stock.id];
  const boardroom = useGameStore((s) => s.boardrooms?.[stock.id]);
  const isChairman = !!boardroom?.takenOver;
  const floatPct = boardroomDef
    ? Math.min(100, (held / boardroomDef.totalShares) * 100)
    : 0;

  const up = changePct >= 0;
  const material = materialForColor(stock.color, "blue");
  const histMin = sp.history.length ? Math.min(...sp.history) : sp.price;
  const histMax = sp.history.length ? Math.max(...sp.history) : sp.price;
  const rangePos =
    histMax > histMin ? (sp.price - histMin) / (histMax - histMin) : 0.5;
  const divPerClaim = sp.price * Math.max(held, 1) * stock.dividendPct;

  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D
          size={44}
          material={material}
          icon={
            <Icon3D
              name={SECTOR_GLYPH[stock.sector] ?? "trending"}
              size={21}
              material={material}
            />
          }
        />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value size={15} numberOfLines={1}>
              {stock.ticker}
            </Value>
            <Chip
              label={volLabel(stock.volatility)}
              material={volMaterial(stock.volatility)}
              icon={volIcon(stock.volatility)}
            />
          </View>
          <Caption size={11} numberOfLines={1}>
            {stock.name} · {stock.sector}
          </Caption>
        </View>
        <MiniChart history={sp.history} />
        <View style={s.alignEnd}>
          <ValueSm size={14}>{fmt(sp.price)}</ValueSm>
          <View style={s.pctRow}>
            {up ? (
              <Icons.arrowUp size={12} color={inkOnDark.good} />
            ) : (
              <Icons.arrowDown size={12} color={inkOnDark.bad} />
            )}
            <Caption size={11} ink={up ? "good" : "bad"}>
              {Math.abs(changePct).toFixed(1)}%
            </Caption>
          </View>
        </View>
      </View>

      {/* Price Range Bar */}
      <View style={s.rangeRow}>
        <Caption size={9}>Low {fmt(histMin)}</Caption>
        <View style={s.rangeTrack}>
          <View
            style={[
              s.rangeDot,
              {
                left: `${rangePos * 100}%`,
                backgroundColor: up ? inkOnDark.good : inkOnDark.bad,
              },
            ]}
          />
        </View>
        <Caption size={9}>High {fmt(histMax)}</Caption>
      </View>

      {/* Quick Stats Row */}
      <View style={[s.rowBetween, s.mt4]}>
        <Caption size={10} ink="muted">
          Div Yield: {(stock.dividendPct * 100 * 60).toFixed(2)}%/hr
        </Caption>
        <Caption size={10} ink="muted">
          Vol: {(stock.volatility * 100).toFixed(0)}% · Fee: 2%
        </Caption>
      </View>

      {/* Inline Whisper/Intel */}
      {whisper && (
        <Well contentStyle={{ padding: 8 }} style={s.mt8}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Chip
              label={whisper.sentiment === "bullish" ? "BULL" : "BEAR"}
              material={whisper.sentiment === "bullish" ? "green" : "red"}
              icon={
                whisper.sentiment === "bullish" ? "trending" : "trendingDown"
              }
            />
            <View style={s.shrink}>
              <Caption size={10} ink="primary" numberOfLines={2}>
                {whisper.headline}
              </Caption>
              <Caption size={9} ink="muted">
                {whisper.source}
              </Caption>
            </View>
          </View>
        </Well>
      )}

      {/* Holdings Summary */}
      {held > 0 && (
        <Well contentStyle={s.wellPad} style={s.mt8}>
          <View style={s.rowBetween}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Icon3D name="portfolio" size={12} material="slate" flat />
              <Caption size={11}>
                {held.toLocaleString()} shares @ avg {fmt(avgCost)}
              </Caption>
            </View>
            <ValueSm size={12}>{fmt(holdVal)}</ValueSm>
          </View>
          <View style={[s.rowBetween, s.mt4]}>
            <Caption size={11}>Unrealized P&L</Caption>
            <ValueSm size={12} ink={unrealized >= 0 ? "good" : "bad"}>
              {unrealized >= 0 ? "+" : ""}
              {fmt(unrealized)}
              {avgCost > 0
                ? ` (${unrealized >= 0 ? "+" : ""}${(
                    (sp.price / avgCost - 1) *
                    100
                  ).toFixed(1)}%)`
                : ""}
            </ValueSm>
          </View>
          <View style={[s.rowBetween, s.mt4]}>
            <Caption size={11}>Est. Dividend Payout</Caption>
            <ValueSm size={12} ink="ambient">
              {fmt(divPerClaim)} / 30m
            </ValueSm>
          </View>
        </Well>
      )}

      {/* Short Position */}
      {shortPos && (
        <Well
          contentStyle={s.wellPad}
          style={[
            s.mt8,
            shortPos.marginCallWarning
              ? { borderColor: inkOnDark.bad, borderWidth: 1 }
              : undefined,
          ]}
        >
          <View style={s.rowBetween}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Caption size={11} ink="bad">
                SHORT: {shortPos.shares.toLocaleString()} shares @{" "}
                {fmt(shortPos.entryPrice)}
              </Caption>
              {shortPos.marginCallWarning && (
                <Chip label="MARGIN CALL" material="red" icon="warning" />
              )}
            </View>
            <ValueSm size={12}>{fmt(shortPos.collateral)} Margin</ValueSm>
          </View>
          <View style={[s.rowBetween, s.mt4]}>
            <Caption size={11}>Unrealized Short P&L</Caption>
            <ValueSm size={12} ink={shortUnrealized >= 0 ? "good" : "bad"}>
              {shortUnrealized >= 0 ? "+" : ""}
              {fmt(shortUnrealized)}
            </ValueSm>
          </View>
          <Btn3D
            label="Cover Short Position"
            sublabel={
              shortUnrealized >= 0
                ? `+${fmt(shortUnrealized)} profit`
                : `${fmt(shortUnrealized)} loss`
            }
            material={shortUnrealized >= 0 ? "green" : "orange"}
            size="sm"
            style={s.mt8}
            onPress={() => onCover(stock.id)}
          />
        </Well>
      )}

      {/* Quantity Selector */}
      <Tabs3D
        tabs={STOCK_QTY_OPTS}
        active={qtySel}
        onChange={(v) => onSelectQty(stock.id, v)}
        material={material}
        scrollable
        height={34}
        style={s.mt10}
      />

      {/* Trading Quota & 1-Minute Cooldown */}
      <Well style={s.mt6} contentStyle={s.quotaRow}>
        <View style={s.quotaSide}>
          <Icon3D
            name="property"
            size={11}
            material={remainingBuy > 0 ? "green" : "dim"}
            flat
          />
          <Caption
            size={10}
            ink={
              buySecLeft > 0 && remainingBuy === 0
                ? "bad"
                : remainingBuy > 0
                ? "primary"
                : "muted"
            }
          >
            Buy: {remainingBuy.toLocaleString()}/{maxPerMin.toLocaleString()}
          </Caption>
          {buySecLeft > 0 && (
            <Chip
              label={`${buySecLeft}s`}
              material={remainingBuy === 0 ? "red" : "green"}
              icon="legal"
            />
          )}
        </View>

        <View style={s.quotaSide}>
          <Icon3D
            name="money"
            size={11}
            material={remainingSell > 0 ? "red" : "dim"}
            flat
          />
          <Caption
            size={10}
            ink={
              sellSecLeft > 0 && remainingSell === 0
                ? "bad"
                : remainingSell > 0
                ? "primary"
                : "muted"
            }
          >
            Sell: {remainingSell.toLocaleString()}/{maxPerMin.toLocaleString()}
          </Caption>
          {sellSecLeft > 0 && (
            <Chip
              label={`${sellSecLeft}s`}
              material={remainingSell === 0 ? "red" : "orange"}
              icon="legal"
            />
          )}
        </View>
      </Well>

      {/* Action Buttons */}
      <View style={[s.actionRow, s.mt8, { gap: 6 }]}>
        <Btn3D
          label={
            buySecLeft > 0 && remainingBuy === 0
              ? `Buy Limit (${buySecLeft}s)`
              : buyQty > 0
              ? canBuy
                ? `Buy ×${buyQty.toLocaleString()}`
                : "Need Cash"
              : buySecLeft > 0
              ? `Limit (${buySecLeft}s)`
              : "Limit Reached"
          }
          sublabel={buyQty > 0 && canBuy ? fmt(buyCost) : undefined}
          material={buyQty > 0 && canBuy ? "green" : "dim"}
          size="sm"
          style={s.flex1}
          muted={buyQty === 0 || !canBuy}
          haptic="success"
          onPress={() =>
            onBuy(
              stock.id,
              buyQty,
              buyCost,
              stock.ticker,
              remainingBuy,
              buySecLeft
            )
          }
        />
        {held > 0 && (
          <Btn3D
            label={
              sellSecLeft > 0 && remainingSell === 0
                ? `Sell Limit (${sellSecLeft}s)`
                : sellQty > 0
                ? `Sell ×${sellQty.toLocaleString()}`
                : sellSecLeft > 0
                ? `Limit (${sellSecLeft}s)`
                : "Limit Reached"
            }
            sublabel={sellQty > 0 ? `+${fmt(sellProceeds)}` : undefined}
            material={sellQty > 0 ? "red" : "dim"}
            size="sm"
            style={s.flex1}
            muted={sellQty === 0}
            haptic="success"
            onPress={() =>
              onSell(
                stock.id,
                sellQty,
                sp.price,
                avgCost,
                stock.ticker,
                remainingSell,
                sellSecLeft
              )
            }
          />
        )}
        <Btn3D
          label={
            buyQty > 0 ? `Short ×${buyQty.toLocaleString()}` : "Limit Reached"
          }
          sublabel={buyQty > 0 ? `${fmt(shortCollateral)} margin` : ""}
          material={buyQty > 0 && canShort ? "orange" : "dim"}
          size="sm"
          style={s.flex1}
          muted={buyQty === 0 || !canShort}
          haptic="heavy"
          onPress={() => onShort(stock.id, buyQty, stock.ticker)}
        />
      </View>

      {/* Explain row */}
      <Caption size={9} ink="muted" style={s.mt4}>
        Buy = go long · Sell = cash out · Short = bet price falls (50% margin
        required)
      </Caption>

      {/* Boardroom */}
      {boardroomDef && (
        <Btn3D
          icon={
            isChairman ? (
              <Icon3D name="crown" size={14} material="gold" flat />
            ) : floatPct >= 51 ? (
              <Icon3D name="hq" size={14} material="gold" flat />
            ) : undefined
          }
          label={
            isChairman
              ? "Boardroom: Chairman"
              : floatPct >= 51
              ? "Takeover Ready (51% Float)"
              : `Board Seat (${floatPct.toFixed(1)}% / 51%)`
          }
          sublabel={
            isChairman
              ? "Policy & Hourly Dividends"
              : floatPct >= 51
              ? "Execute Majority Takeover"
              : `${held.toLocaleString()} / ${boardroomDef.takeoverReqShares.toLocaleString()} shares`
          }
          material={isChairman ? "gold" : floatPct >= 51 ? "gold" : "slate"}
          size="sm"
          fullWidth
          glow={floatPct >= 51}
          style={s.mt8}
          haptic="tap"
          onPress={() => onOpenBoardroom?.(stock.id)}
        />
      )}
    </Panel>
  );
});

const DividendClaimButton = memo(function DividendClaimButton({
  lastDividendTick,
  estDividend,
  claimDividends,
}: {
  lastDividendTick: number;
  estDividend: number;
  claimDividends: () => number;
}) {
  const now = useScreenNow();
  const toast = useToast();
  const DIVIDEND_INTERVAL_MS = 1_800_000; // 30 mins
  const divReady = now - lastDividendTick >= DIVIDEND_INTERVAL_MS;

  return (
    <Btn3D
      label={
        divReady
          ? "Claim Dividends"
          : `Ready in ${Math.ceil(
              (DIVIDEND_INTERVAL_MS - (now - lastDividendTick)) / 60_000
            )}m`
      }
      sublabel={divReady ? fmt(estDividend) : undefined}
      material="blue"
      size="sm"
      style={s.flex1}
      muted={!divReady}
      glow={divReady}
      haptic="success"
      onPress={() => {
        const paid = claimDividends();
        if (paid > 0)
          toast.show({
            variant: "success",
            title: `+${fmt(paid)} dividends`,
            subtitle: "Paid out across your holdings",
          });
      }}
    />
  );
});

const StocksTab = memo(function StocksTab() {
  const now = useScreenNow();
  const stockPrices = useGameStore((s) => s.stockPrices);
  const stockHoldings = useGameStore((s) => s.stockHoldings);
  const stockAvgCost = useGameStore((s) => s.stockAvgCost);
  const shortHoldings = useGameStore((s) => s.shortHoldings);
  const whispers = useGameStore((s) => s.whispers);
  const totalStockProfit = useGameStore((s) => s.totalStockProfit);
  const portfolioValue = useGameStore((s) => s.stockPortfolioValue)();
  const buyStock = useGameStore((s) => s.buyStock);
  const sellStock = useGameStore((s) => s.sellStock);
  const sellAllStocks = useGameStore((s) => s.sellAllStocks);
  const shortStock = useGameStore((s) => s.shortStock);
  const coverShort = useGameStore((s) => s.coverShort);
  const claimDividends = useGameStore((s) => s.claimDividends);
  const lastDividendTick = useGameStore((s) => s.lastDividendTick);
  const stockTradeWindows = useGameStore((s) => s.stockTradeWindows ?? {});
  const xp = useGameStore((s) => s.xp);
  const money = useGameStore((s) => s.money);
  const level = getPlayerLevel(xp);
  const maxPerMin = Math.max(50, level * 50);

  const [qtySel, setQtySel] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<StockFilter | "shorts">("all");
  const [confirmSellAll, setConfirmSellAll] = useState(false);
  const [boardroomStockId, setBoardroomStockId] = useState<string | null>(null);
  const toast = useToast();

  const totalHeld = Object.values(stockHoldings).reduce((a, b) => a + b, 0);
  const totalShortsCount = Object.keys(shortHoldings).length;

  const rows = STOCK_CATALOG.map((stock) => {
    const sp = stockPrices[stock.id] || {
      price: stock.basePrice,
      history: [] as number[],
    };
    const held = stockHoldings[stock.id] || 0;
    const avgCost = stockAvgCost[stock.id] ?? sp.price;
    const changePct =
      sp.history.length > 1
        ? ((sp.price - sp.history[0]) / sp.history[0]) * 100
        : 0;
    const unrealized = held > 0 ? (sp.price - avgCost) * held : 0;
    return {
      stock,
      sp,
      held,
      avgCost,
      changePct,
      unrealized,
      holdVal: held * sp.price,
    };
  });

  const ownedRows = rows.filter((r) => r.held > 0);
  const totalVal = ownedRows.reduce((a, r) => a + r.holdVal, 0) || 1;
  const totalUnrealized = ownedRows.reduce((a, r) => a + r.unrealized, 0);
  const estDividend = ownedRows.reduce(
    (a, r) => a + r.sp.price * r.held * r.stock.dividendPct,
    0
  );

  const sorted = [...rows].sort((a, b) => b.changePct - a.changePct);
  const topMover = sorted[0];
  const worstMover = sorted[sorted.length - 1];

  const filtered = rows.filter((r) =>
    filter === "all"
      ? true
      : filter === "owned"
      ? r.held > 0
      : filter === "shorts"
      ? !!shortHoldings[r.stock.id]
      : filter === "gainers"
      ? r.changePct >= 0
      : r.changePct < 0
  );

  function getBuyQty(
    stockId: string,
    price: number,
    remainingBuy: number
  ): number {
    if (remainingBuy <= 0) return 0;
    const sel = qtySel[stockId] ?? "x1";
    if (sel === "max") {
      const curMoney =
        typeof money === "number" ? money : (money as any).toNumber?.() ?? 0;
      const affordable = Math.floor(curMoney / (price * 1.02));
      return Math.max(0, Math.min(affordable, remainingBuy));
    }
    const requested = parseInt(sel.replace("x", ""), 10) || 1;
    return Math.min(requested, remainingBuy);
  }

  function getSellQty(
    stockId: string,
    held: number,
    remainingSell: number
  ): number {
    if (held <= 0 || remainingSell <= 0) return 0;
    const sel = qtySel[stockId] ?? "x1";
    if (sel === "max") {
      return Math.min(held, remainingSell);
    }
    const requested = parseInt(sel.replace("x", ""), 10) || 1;
    return Math.min(requested, held, remainingSell);
  }

  const handleSelectQty = useCallback((stockId: string, v: string) => {
    setQtySel((p) => ({ ...p, [stockId]: v }));
  }, []);

  const handleBuy = useCallback(
    (
      stockId: string,
      buyQty: number,
      buyCost: number,
      ticker: string,
      remainingBuy: number,
      buySecLeft: number
    ) => {
      if (buyQty <= 0) {
        if (remainingBuy <= 0 && buySecLeft > 0) {
          toast.show({
            variant: "warning",
            title: "Buy Limit Active",
            subtitle: `Limit: ${maxPerMin.toLocaleString()} shares/min (Lvl ${level}). Resets in ${buySecLeft}s.`,
          });
        } else {
          toast.show({
            variant: "error",
            title: "Cannot buy",
            subtitle: "Select a valid quantity within your cash & quota.",
          });
        }
        return;
      }
      const ok = buyStock(stockId, buyQty);
      if (ok) {
        const left = Math.max(0, remainingBuy - buyQty);
        toast.show({
          variant: "success",
          title: `Bought ${buyQty.toLocaleString()}× ${ticker}`,
          subtitle: `${fmt(
            buyCost
          )} incl. 2% fee · ${left.toLocaleString()} limit left this min`,
        });
      } else {
        toast.show({
          variant: "error",
          title: "Cannot buy",
          subtitle: "Not enough cash or trading limit reached",
        });
      }
    },
    [buyStock, toast, maxPerMin, level]
  );

  const handleSell = useCallback(
    (
      stockId: string,
      qty: number,
      price: number,
      avgCost: number,
      ticker: string,
      remainingSell: number,
      sellSecLeft: number
    ) => {
      if (qty <= 0) {
        if (remainingSell <= 0 && sellSecLeft > 0) {
          toast.show({
            variant: "warning",
            title: "Sell Limit Active",
            subtitle: `Limit: ${maxPerMin.toLocaleString()} shares/min (Lvl ${level}). Resets in ${sellSecLeft}s.`,
          });
        } else {
          toast.show({
            variant: "error",
            title: "Cannot sell",
            subtitle: "Select a valid quantity within your holdings & quota.",
          });
        }
        return;
      }
      const proceeds = price * qty * 0.98;
      const pnl = proceeds - avgCost * qty;
      const ok = sellStock(stockId, qty);
      if (ok) {
        const left = Math.max(0, remainingSell - qty);
        toast.show({
          variant: pnl >= 0 ? "success" : "warning",
          title: `+${fmt(proceeds)} from ${ticker}`,
          subtitle: `${pnl >= 0 ? "Profit" : "Loss"}: ${
            pnl >= 0 ? "+" : ""
          }${fmt(pnl)} · ${left.toLocaleString()} limit left this min`,
        });
      } else {
        toast.show({
          variant: "error",
          title: "Cannot sell",
          subtitle: "Trading limit or share count exceeded",
        });
      }
    },
    [sellStock, toast, maxPerMin, level]
  );

  const handleShort = useCallback(
    (stockId: string, qty: number, ticker: string) => {
      const ok = shortStock(stockId, qty);
      if (ok)
        toast.show({
          variant: "warning",
          title: `Short Sold ${qty}× ${ticker}`,
          subtitle: "50% cash collateral reserved in margin escrow",
        });
      else
        toast.show({
          variant: "error",
          title: "Cannot short",
          subtitle: "Need 50% margin collateral + 2% borrow fee",
        });
    },
    [shortStock, toast]
  );

  const handleCover = useCallback(
    (stockId: string) => {
      const res = coverShort(stockId);
      if (res) {
        toast.show({
          variant: res.pnl >= 0 ? "success" : "warning",
          title: `Covered short (${res.pnl >= 0 ? "+" : ""}${fmt(res.pnl)})`,
          subtitle: `Collateral + P&L released: ${fmt(res.returnedCash)}`,
        });
      }
    },
    [coverShort, toast]
  );

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <Label size={10} ink="muted" style={s.mt4}>
        MARKET OVERVIEW
      </Label>
      <View style={s.tileRow}>
        <Cell value={fmt(portfolioValue)} label="Portfolio Value" hero />
        <Cell
          value={`${totalUnrealized >= 0 ? "+" : ""}${fmt(totalUnrealized)}`}
          label="Unrealized P&L"
          ink={totalUnrealized >= 0 ? "good" : "bad"}
        />
        <Cell
          value={`${totalStockProfit >= 0 ? "+" : ""}${fmt(totalStockProfit)}`}
          label="Realized P&L"
          ink={totalStockProfit >= 0 ? "good" : "bad"}
        />
      </View>

      {topMover && worstMover && topMover !== worstMover && (
        <View style={s.pulseRow}>
          <Well style={s.flex1} contentStyle={s.pulseCell}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <Icon3D name="trending" size={10} material="green" flat />
              <Caption size={8} ink="good">
                HOT
              </Caption>
            </View>
            <ValueSm size={13} color={materialColor(topMover.stock.color)}>
              {topMover.stock.ticker}
            </ValueSm>
            <ValueSm size={12} ink="good">
              +{topMover.changePct.toFixed(1)}%
            </ValueSm>
          </Well>
          <Well style={s.flex1} contentStyle={s.pulseCell}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
            >
              <Icon3D name="trendingDown" size={10} material="red" flat />
              <Caption size={8} ink="bad">
                COLD
              </Caption>
            </View>
            <ValueSm size={13} color={materialColor(worstMover.stock.color)}>
              {worstMover.stock.ticker}
            </ValueSm>
            <ValueSm size={12} ink="bad">
              {worstMover.changePct.toFixed(1)}%
            </ValueSm>
          </Well>
        </View>
      )}

      {/* Wall Street Whisper Network */}
      {whispers.length > 0 && (
        <Panel padding={12} style={{ marginBottom: 10 }}>
          <View style={s.rowBetween}>
            <View
              style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
            >
              <Icon3D name="terminal" size={16} material="blue" />
              <Label size={10} ink="primary">
                Wall Street Whisper Network
              </Label>
            </View>
            <Chip label="LIVE INTEL" material="teal" />
          </View>
          <View style={{ marginTop: 8, gap: 6 }}>
            {whispers.map((w) => (
              <Well key={w.id} contentStyle={{ padding: 8 }}>
                <View style={s.rowBetween}>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Chip
                      label={w.sentiment.toUpperCase()}
                      material={w.sentiment === "bullish" ? "green" : "red"}
                    />
                    <ValueSm size={12}>{w.ticker}</ValueSm>
                  </View>
                  <Caption size={10}>{w.source}</Caption>
                </View>
                <Caption size={11} style={{ marginTop: 4 }}>
                  {w.headline}
                </Caption>
              </Well>
            ))}
          </View>
        </Panel>
      )}

      {ownedRows.length > 0 && (
        <Panel padding={12}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              marginBottom: 8,
            }}
          >
            <Icon3D name="portfolio" size={12} material="slate" flat />
            <Label size={10}>PORTFOLIO ALLOCATION</Label>
          </View>
          <View style={s.allocBar}>
            {ownedRows.map((r) => (
              <View
                key={r.stock.id}
                style={{
                  flex: r.holdVal / totalVal,
                  backgroundColor: r.stock.color,
                }}
              />
            ))}
          </View>
          <View style={s.allocLegend}>
            {ownedRows.map((r) => (
              <View key={r.stock.id} style={s.allocLegendItem}>
                <View
                  style={[s.allocDot, { backgroundColor: r.stock.color }]}
                />
                <Caption size={11}>
                  {r.stock.ticker} {((r.holdVal / totalVal) * 100).toFixed(0)}%
                </Caption>
              </View>
            ))}
          </View>
        </Panel>
      )}

      {totalHeld > 0 && (
        <View style={s.actionRow}>
          <DividendClaimButton
            lastDividendTick={lastDividendTick}
            estDividend={estDividend}
            claimDividends={claimDividends}
          />
          <Btn3D
            label="Sell All"
            material="slate"
            size="sm"
            style={s.flex1}
            onPress={() => setConfirmSellAll(true)}
          />
        </View>
      )}

      {/* Market Guide */}
      <Panel padding={12} style={s.guidePanel}>
        <T3D variant="heading" size={14}>
          Global Stock Market
        </T3D>
        <Caption size={11} style={s.mt4}>
          Buy, hold, or short shares to build your wealth.
        </Caption>
        <View style={s.guideList}>
          <Caption size={11} ink="muted">
            • Trading Limit: Buy & sell up to {maxPerMin.toLocaleString()}{" "}
            shares per stock every minute (Level {level} × 50). Trading starts a
            60-second limit timer.
          </Caption>
          <Caption size={11} ink="muted">
            • Dividends: Paid automatically every 30 mins on owned shares.
          </Caption>
          <Caption size={11} ink="muted">
            • Shorting: Requires a 50% margin collateral. You profit if the
            stock price goes down!
          </Caption>
        </View>
      </Panel>

      {/* Filter tabs */}
      <Tabs3D
        tabs={[
          { key: "all", label: "All", glyph: "hq" },
          {
            key: "owned",
            label: `Owned${ownedRows.length ? ` ${ownedRows.length}` : ""}`,
            glyph: "briefcase",
          },
          {
            key: "shorts",
            label: `Shorts${totalShortsCount ? ` ${totalShortsCount}` : ""}`,
            glyph: "trendingDown",
          },
          { key: "gainers", label: "Gainers", glyph: "trending" },
          { key: "losers", label: "Losers", glyph: "trendingDown" },
        ]}
        active={filter}
        onChange={(k) => setFilter(k as StockFilter | "shorts")}
        material="green"
        scrollable
      />

      {filtered.map(
        ({ stock, sp, held, avgCost, changePct, unrealized, holdVal }) => {
          const window = stockTradeWindows[stock.id] ?? {
            buyWindowStart: 0,
            boughtInWindow: 0,
            sellWindowStart: 0,
            soldInWindow: 0,
          };

          const buyElapsed = now - (window.buyWindowStart || 0);
          const buyActive = window.buyWindowStart > 0 && buyElapsed < 60_000;
          const buySecLeft = buyActive
            ? Math.ceil((60_000 - buyElapsed) / 1000)
            : 0;
          const boughtSoFar = buyActive ? window.boughtInWindow || 0 : 0;
          const remainingBuy = Math.max(0, maxPerMin - boughtSoFar);

          const sellElapsed = now - (window.sellWindowStart || 0);
          const sellActive = window.sellWindowStart > 0 && sellElapsed < 60_000;
          const sellSecLeft = sellActive
            ? Math.ceil((60_000 - sellElapsed) / 1000)
            : 0;
          const soldSoFar = sellActive ? window.soldInWindow || 0 : 0;
          const remainingSell = Math.max(0, maxPerMin - soldSoFar);

          const buyQty = getBuyQty(stock.id, sp.price, remainingBuy);
          const buyCost = sp.price * buyQty * 1.02;
          const sellQty = getSellQty(stock.id, held, remainingSell);
          const sellProceeds = sp.price * sellQty * 0.98;
          const whisper = whispers.find((w) => w.ticker === stock.ticker);

          return (
            <StockCard
              key={stock.id}
              stock={stock}
              sp={sp}
              held={held}
              avgCost={avgCost}
              changePct={changePct}
              unrealized={unrealized}
              holdVal={holdVal}
              shortPos={shortHoldings[stock.id]}
              qtySel={qtySel[stock.id] ?? "x1"}
              buyQty={buyQty}
              buyCost={buyCost}
              sellQty={sellQty}
              sellProceeds={sellProceeds}
              remainingBuy={remainingBuy}
              remainingSell={remainingSell}
              maxPerMin={maxPerMin}
              buySecLeft={buySecLeft}
              sellSecLeft={sellSecLeft}
              whisper={whisper}
              onSelectQty={handleSelectQty}
              onBuy={handleBuy}
              onSell={handleSell}
              onShort={handleShort}
              onCover={handleCover}
              onOpenBoardroom={setBoardroomStockId}
            />
          );
        }
      )}

      {filtered.length === 0 && (
        <EmptyState
          icon="chart"
          title={filter === "owned" ? "No holdings yet" : "Nothing here"}
          caption={
            filter === "owned"
              ? "Buy shares from the All tab to build your portfolio."
              : "No stocks match this filter right now."
          }
        />
      )}

      <ConfirmDialog
        visible={confirmSellAll}
        variant="warning"
        title="Liquidate Portfolio"
        description={`Sell available shares across your portfolio for ~${fmt(
          portfolioValue * 0.98
        )} (2% fee, capped at ${maxPerMin.toLocaleString()} shares/stock this min)? Unrealized P&L: ${
          totalUnrealized >= 0 ? "+" : ""
        }${fmt(totalUnrealized)}.`}
        confirmLabel="Sell Everything"
        onConfirm={() => {
          const r = sellAllStocks();
          setConfirmSellAll(false);
          if (r.revenue > 0)
            toast.show({
              variant: r.profit >= 0 ? "success" : "warning",
              title: `+${fmt(r.revenue)} liquidated`,
              subtitle: `${r.profit >= 0 ? "Total profit" : "Total loss"}: ${
                r.profit >= 0 ? "+" : ""
              }${fmt(r.profit)}`,
            });
        }}
        onCancel={() => setConfirmSellAll(false)}
      />

      {boardroomStockId && (
        <BoardroomModal
          stockId={boardroomStockId}
          onClose={() => setBoardroomStockId(null)}
        />
      )}

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

/** Route a hex through the material palette and hand back its ink colour — for
 * spots (ticker labels next to a MiniChart) that need a plain string colour
 * rather than a <T3D> consuming SurfaceContext. */
function materialColor(hex: string): string {
  return resolveMaterial(materialForColor(hex, "blue")).ink;
}

// ────────────────────────────────────────────────────────────────────────────
// MERGERS TAB
// ────────────────────────────────────────────────────────────────────────────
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
    <View style={s.tileRow}>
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
    </View>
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
            <Caption size={12} ink={isEnt ? "good" : "soft"} numberOfLines={1}>
              {isEnt
                ? `Income doubled — ${fmtIPS(gain)} from this merge`
                : `${count} / ${MERGE_THRESHOLD} owned · merging adds ${fmtIPS(
                    gain
                  )}`}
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
      tone="steel"
      maxWidth={420}
    >
      <Caption size={12}>
        {selIsEnt
          ? "Fully merged enterprise"
          : `${selectedItem.count} / 10 properties owned`}
      </Caption>

      <View style={s.tileRow}>
        <Cell value={String(selectedItem.count)} label="Owned" />
        <Cell value={selIsEnt ? "2×" : "—"} label="Boost" ink="money" />
        <Cell value={String(selectedItem.upgradeLevel)} label="Upgrades" />
        <Cell
          value={selectedItem.hasManager ? "Yes" : "No"}
          label="Manager"
          ink={selectedItem.hasManager ? "good" : "muted"}
        />
      </View>

      <Panel
        flush
        title="Merger Benefits"
        titleIcon={<Icon3D name="target" size={17} material="paper" flat />}
      >
        <Panel.Row first>
          <View style={s.rowBetween}>
            <Caption size={12}>Income Multiplier</Caption>
            <ValueSm size={13} ink={selIsEnt ? "good" : "muted"}>
              {selIsEnt ? "2× active" : "2× on merge"}
            </ValueSm>
          </View>
        </Panel.Row>
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption size={12}>Merge Cost</Caption>
            <ValueSm size={13} ink={selCanAfford ? "primary" : "bad"}>
              {fmt(selMergeCost)}
            </ValueSm>
          </View>
        </Panel.Row>
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption size={12}>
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
              <Caption size={12}>Pays for itself in</Caption>
              <ValueSm size={13} ink="money">
                {fmtTimeShort(selectedItem.payback)}
              </ValueSm>
            </View>
          </Panel.Row>
        )}
        <Panel.Row>
          <View style={s.rowBetween}>
            <Caption size={12}>Status</Caption>
            <ValueSm
              size={13}
              ink={selIsEnt ? "money" : selCanAfford ? "good" : "warn"}
            >
              {selIsEnt
                ? "Enterprise"
                : selCanAfford
                ? "Ready to merge"
                : `Short ${fmt(selMergeCost - money)}`}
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
          <ValueSm size={13} ink="money">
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
      const isMega = PREMIUM_MEGA_TIERS.has(def.tier);
      const isHigh = PREMIUM_HIGH_TIERS.has(def.tier);
      const upgBase = isMega ? 1.06 : isHigh ? 1.08 : 1.4;
      const lineIncome =
        def.baseIncome *
        o.count *
        Math.pow(upgBase, o.upgradeLevel) *
        (o.hasManager ? 2 : 1);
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
        <Caption size={12}>
          Consolidate {MERGE_THRESHOLD} properties of one type into an
          Enterprise for a permanent {ENTERPRISE_MULT}× income boost on that
          line — forever.
        </Caption>
        <Caption size={11} ink="warn" style={s.mt8}>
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
            <Value size={15} align="center">
              No Properties Yet
            </Value>
            <Caption size={12} align="center">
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
    <Caption size={11}>
      New offers in {fmtLeft(Math.max(0, refreshAt - now))}
    </Caption>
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
          <Value size={15} numberOfLines={1}>
            {item.title}
          </Value>
          <Caption size={11} ink="soft">
            {item.clientName} · {CONTRACT_TIERS[item.tier].label} Grade
          </Caption>
        </View>
        <Chip label={termStr} material="slate" />
      </View>

      <Well style={s.mt8} contentStyle={s.p10}>
        <Label size={10}>OPERATIONAL OBJECTIVE</Label>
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
              <Caption size={10}>{clause.description}</Caption>
            </View>
          </View>
        </Panel>
      )}

      <Well style={s.mt8} contentStyle={s.briefingBreakdown}>
        <Label size={10}>COMPENSATION & ESCROW TERMS</Label>
        <View style={[s.rowBetween, s.mt4]}>
          <Caption size={11}>Base Reward</Caption>
          <ValueSm size={12} ink="money">
            +{fmt(item.rewardCash)}
          </ValueSm>
        </View>
        {streakBonus > 0 && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption size={11}>
              Standing Bonus (+
              {Math.round((streakMultiplier(streak) - 1) * 100)}%)
            </Caption>
            <ValueSm size={12} ink="good">
              +{fmt(streakBonus)}
            </ValueSm>
          </View>
        )}
        {item.speedBonusCash && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption size={11}>Express Bonus (+50% in first half)</Caption>
            <ValueSm size={12} ink="warn">
              +{fmt(item.speedBonusCash)}
            </ValueSm>
          </View>
        )}
        {item.upfrontCost > 0 && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption size={11}>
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
            <Caption size={11}>Income Run-rate Multiplier</Caption>
            <ValueSm size={12} ink="good">
              +{Math.round((item.incomeBoost - 1) * 100)}% passive
            </ValueSm>
          </View>
        )}
        {faction && FACTION_RIVALS[faction.id] && (
          <View style={[s.rowBetween, s.mt2]}>
            <Caption size={11} ink="bad">
              Rivalry Penalty
            </Caption>
            <ValueSm size={12} ink="bad">
              Costs standing with{" "}
              {FACTION_CATALOG[FACTION_RIVALS[faction.id]].name}
            </ValueSm>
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
            <Value size={14} numberOfLines={1}>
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
            <Caption size={11} ink="warn" containerStyle={s.shrink}>
              Express Window: {Math.floor(speedRushSecLeft / 60)}m{" "}
              {speedRushSecLeft % 60}s left (+{fmt(ac.speedBonusCash || 0)}{" "}
              bonus)
            </Caption>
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
            <ValueSm size={13} numberOfLines={1}>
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
  const bestStreak = useGameStore((st) => st.contractBestStreak);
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
            <Value size={14} numberOfLines={1}>
              Faction Reputation
            </Value>
            <Caption size={11} numberOfLines={2}>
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
                  <Value size={13}>{faction.name}</Value>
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

        <View style={s.tileRow}>
          <Cell value={String(completed)} label="Delivered" ink="good" />
          <Cell
            value={String(failedCount)}
            label="Missed"
            ink={failedCount > 0 ? "bad" : "muted"}
          />
          <Cell value={fmt(earnings)} label="Earned" ink="money" hero />
        </View>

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
            <Value size={14} align="center">
              No Signed Contracts
            </Value>
            <Caption size={11} align="center">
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
            <Caption size={10}>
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
        <Caption size={12} align="center" style={s.mt10}>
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
                  <ValueSm size={12} numberOfLines={1}>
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
          <Value size={14}>{def.name}</Value>
          <Caption size={11}>
            {def.sector} · Invested {fmt(av.amount)}
          </Caption>
        </View>
        <View style={s.alignEnd}>
          <Caption size={11}>up to {fmt(maxPayout)}</Caption>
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
        : useGameStore.getState().money.toNumber();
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
          <Caption size={11}>{def.description}</Caption>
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
              <ValueSm size={11} ink="money">
                MIN
              </ValueSm>
            </Pressable>
            <Pressable
              onPress={handleMax}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Set maximum investment"
            >
              <ValueSm size={11} ink="money">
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
      <View style={s.tileRow}>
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
      </View>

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
        <Label>Heat</Label>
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
            <Value size={14} numberOfLines={1} containerStyle={s.shrink}>
              {off.name}
            </Value>
            {bribed && <Chip label="Active" material="green" />}
            {!bribed && !locked && canAfford && (
              <Chip label="Can Bribe" material="blue" />
            )}
          </View>
          <Caption size={11}>{off.title}</Caption>
          <ValueSm size={12} ink="good">
            {off.benefit}
          </ValueSm>
          {locked && (
            <Caption size={11} style={s.mt4}>
              Requires {off.minInfamy} infamy to approach
            </Caption>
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
            <Value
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
          <Caption size={11}>{def.description}</Caption>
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
          <ValueSm size={12} ink={canAfford ? "primary" : "bad"}>
            {influence.toFixed(0)}/{def.cost} influence
          </ValueSm>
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
        <Caption size={11} ink="bad" style={s.mt4}>
          Requires {def.minStreetCred} street cred
        </Caption>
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
          <Caption size={11}>{deal.description}</Caption>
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

  const ips = useGameStore((s) => s.incomePerSecond().toNumber());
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
        <Caption size={12}>
          Rotating offers, each buyable once.
          {heatBonus
            ? " Your heat earned a 4th deal slot."
            : " Reach 60 heat for a 4th deal slot."}
        </Caption>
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
          <Caption size={12}>
            You lost {fmt(raidLossAmt)} and some inventory was seized.
          </Caption>
          <Btn3D
            label="Dismiss"
            material="slate"
            size="sm"
            style={s.mt10}
            onPress={dismissRaid}
          />
        </Panel>
      )}

      <Panel padding={12}>
        <HeatBar heat={heat} />
      </Panel>

      <View style={s.tileRow}>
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
        <Cell value={fmt(dirtyMoney)} label="Dirty $" ink="bad" />
      </View>

      {dirtyMoney > 0 && (
        <Panel
          padding={12}
          headerTone="gold"
          title={`${fmt(dirtyMoney)} dirty money`}
          titleIcon={
            <Icon3D name="money" size={17} material={glyphOn("gold")} flat />
          }
        >
          <Caption size={12}>Go to Crime tab → Overview to launder it.</Caption>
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
              <Caption size={12} ink="warn">
                {heat >= 90
                  ? "EXTREME RISK — Raid imminent! Move goods or cool down."
                  : "HIGH HEAT — Reduce heat by owning territories."}
              </Caption>
            </Panel>
          )}
          <FloorTab />
          {lockedGoods.length > 0 && (
            <>
              <SectionTitle title="Locked — Need More Street Cred" />
              {lockedGoods.map((def: any) => (
                <Panel key={def.id} padding={12} style={s.dim}>
                  <View style={s.row}>
                    <Slot3D
                      size={40}
                      material="dim"
                      locked
                      image={def.image}
                      icon={
                        <Icon3D
                          name={
                            CONTRABAND_GLYPH[
                              def.category as keyof typeof CONTRABAND_GLYPH
                            ] ?? "store"
                          }
                          size={19}
                          material="dim"
                        />
                      }
                    />
                    <View style={s.shrink}>
                      <Value size={14}>{def.name}</Value>
                      <Caption size={11}>
                        Requires {def.minCred} Street Cred — these never come up
                        on the floor
                      </Caption>
                    </View>
                  </View>
                </Panel>
              ))}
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
            <Caption size={12}>
              The right people on your payroll make problems disappear. One-time
              bribe — benefits apply permanently.
            </Caption>
          </Panel>

          <View style={s.tileRow}>
            <Cell value={String(infamy)} label="Infamy" ink="bad" />
            <Cell
              value={`${(bribedOfficials ?? []).length}/${
                CORRUPT_OFFICIALS.length
              }`}
              label="On Payroll"
              ink="good"
            />
          </View>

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
            <Caption size={12}>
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
        <T3D variant="title" size={17} align="center" style={s.mt10}>
          {nextAuctionIn > 0
            ? `Next auction in ${nextMins}m ${String(nextSecs).padStart(
                2,
                "0"
              )}s`
            : "Auction House Ready"}
        </T3D>
        <Caption size={12} align="center" style={s.mt4}>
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
  onBid: (amt: number) => void;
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
      haptic="success"
      onPress={() => onBid(amt)}
    />
  );
});

const LiveAuctionView = memo(function LiveAuctionView({
  auction,
  onBid,
}: {
  auction: any;
  onBid: (amt: number) => void;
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
    if (customAmt < minBid) return false;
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
    if (customAmt <= 0) return;
    onBid(customAmt);
    setBidInput("");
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
          <ValueSm
            size={13}
            ink={
              isLeading ? "good" : auction.bidLeader === "npc" ? "bad" : "soft"
            }
            align="center"
            numberOfLines={2}
            containerStyle={s.shrink}
          >
            {isLeading
              ? `You're winning — ${fmt(auction.currentBid)}`
              : auction.bidLeader === "npc"
              ? `Outbid — ${
                  NPC_BIDDER_NAMES[
                    auction.bidLog.length % NPC_BIDDER_NAMES.length
                  ]
                } at ${fmt(auction.currentBid)}`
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
            <Caption size={12}>{auction.description}</Caption>
            {isAsset && (
              <Well contentStyle={s.assetHighlight} style={s.mt8}>
                <ValueSm size={12} ink="good">
                  +{fmt(assetIPS)}/s for {assetHours}h
                </ValueSm>
                <ValueSm size={12} ink="money">
                  Total: {fmt(assetIPS * 3600 * assetHours)}
                </ValueSm>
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
            <Label>Current Bid</Label>
            <T3D variant="hero" size={22} ink={isLeading ? "good" : "primary"}>
              {fmt(auction.currentBid)}
            </T3D>
          </View>
          <View style={s.alignEnd}>
            <Label size={9}>Min Raise</Label>
            <ValueSm size={13}>{fmt(minBid)}</ValueSm>
          </View>
        </View>

        <Label style={s.mt10}>Quick Bid</Label>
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
          haptic="success"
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

  return (
    <ScrollView
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={s.tileRow}>
        <Cell value={String(wonCount)} label="Won" ink="money" hero />
        <Cell
          value={auction ? "LIVE" : "Waiting"}
          label="Status"
          ink={auction ? "good" : "muted"}
        />
        <AuctionNextInCell lastEnd={lastEnd} hasAuction={!!auction} />
      </View>

      {!auction ? (
        <AuctionWaitingCard lastEnd={lastEnd} onTryStart={tryStart} />
      ) : (
        <LiveAuctionView auction={auction} onBid={placeBid} />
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

function fmtTxTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}h ago`;
  return `${Math.floor(diff / 86400_000)}d ago`;
}

const HistoryTab = memo(function HistoryTab() {
  const transactions = useGameStore((s) => s.transactions);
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
      <View style={s.tileRow}>
        <Cell value={fmt(totalIn)} label="Total In" ink="good" />
        <Cell value={fmt(totalOut)} label="Total Out" ink="bad" />
        <Cell
          value={`${netFlow >= 0 ? "+" : ""}${fmt(netFlow)}`}
          label="Net Flow"
          ink={netFlow >= 0 ? "good" : "bad"}
          hero
        />
      </View>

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
            <Value size={15} align="center">
              No Transactions
            </Value>
            <Caption size={12} align="center">
              {filter === "all"
                ? "Activity will appear here as you play."
                : `No ${filter} transactions recorded yet.`}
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
                    <ValueSm size={13} numberOfLines={1}>
                      {tx.label}
                    </ValueSm>
                    <View style={s.titleRow}>
                      <Chip label={meta.label} material={meta.material} />
                      <Caption size={10}>{fmtTxTime(tx.t)}</Caption>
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
  requiredLevel,
  featureName,
  teaser,
  glyph,
}: {
  requiredLevel: number;
  featureName: string;
  teaser: string;
  glyph: GlyphName;
}) {
  const currentLevel = useGameStore((s) => getPlayerLevel(s.xp));
  const xpLeft = xpForLevel(requiredLevel) - useGameStore((s) => s.xp);
  const progress = useGameStore((s) => s.xp) - xpForLevel(requiredLevel - 1);
  const span = xpForLevel(requiredLevel) - xpForLevel(requiredLevel - 1);
  const pct = Math.min(1, Math.max(0, progress / span));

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
          <ValueSm size={13} ink="money" align="center">
            Unlocks at Level {requiredLevel}
          </ValueSm>
          <Caption size={13} align="center" style={s.mt8}>
            {teaser}
          </Caption>

          <Well style={s.mt10} contentStyle={s.lockedProgress}>
            <View style={s.rowBetween}>
              <Label size={9}>Your Level</Label>
              <ValueSm size={12} ink="money">
                Lv {currentLevel} → {requiredLevel}
              </ValueSm>
            </View>
            <Bar3D value={pct} material="purple" height={14} style={s.mt8} />
            <Caption size={11} style={s.mt8}>
              {xpLeft > 0 ? `${xpLeft} XP needed` : "Enough XP — level up!"}
            </Caption>
          </Well>
        </View>
      </Panel>
    </View>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CONTENT EXPORTS (consumed by EmpireScreen)
// ────────────────────────────────────────────────────────────────────────────
export function BlackMarketContent() {
  const xp = useGameStore((s) => s.xp);
  const level = getPlayerLevel(xp);
  if (level < BLACK_MARKET_LEVEL)
    return (
      <LockedFeature
        requiredLevel={BLACK_MARKET_LEVEL}
        featureName="Black Market"
        glyph="crime"
        teaser="Trade contraband, bribe officials, and move through underground networks. High risk. Extreme reward."
      />
    );
  return <BlackMarketTab />;
}
export function StocksContent() {
  return <StocksTab />;
}
export function ContractsContent() {
  return <ContractsTab />;
}
export function VenturesContent() {
  const xp = useGameStore((s) => s.xp);
  const level = getPlayerLevel(xp);
  if (level < VENTURES_LEVEL)
    return (
      <LockedFeature
        requiredLevel={VENTURES_LEVEL}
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
  const xp = useGameStore((s) => s.xp);
  const level = getPlayerLevel(xp);
  if (level < AUCTION_LEVEL)
    return (
      <LockedFeature
        requiredLevel={AUCTION_LEVEL}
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

  // Stocks
  pulseRow: { flexDirection: "row", gap: 8 },
  pulseCell: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
  },
  allocBar: {
    flexDirection: "row",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    marginTop: 8,
    marginBottom: 8,
  },
  allocLegend: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  allocLegendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  allocDot: { width: 6, height: 6, borderRadius: 3 },
  wellPad: { paddingHorizontal: 10, paddingVertical: 8 },
  rangeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  rangeTrack: {
    flex: 1,
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.14)",
    justifyContent: "center",
  },
  rangeDot: {
    position: "absolute",
    width: 9,
    height: 9,
    borderRadius: 5,
    marginLeft: -5,
    borderWidth: 2,
    borderColor: "#0F1A2E",
  },
  positionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
  },
  pctRow: { flexDirection: "row", alignItems: "center", gap: 3 },
  guidePanel: { marginBottom: 4 },
  guideList: { gap: 4, marginTop: 6 },
  quotaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 8,
  },
  quotaSide: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },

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
