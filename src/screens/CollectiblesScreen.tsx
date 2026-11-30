import React, { memo, useState, useCallback, useMemo, useRef } from "react";
import { View, StyleSheet, ScrollView, Pressable,useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useGameStore } from "../store/gameStore";
import { useScreenNow } from "../context/ClockContext";
import {
  COLLECTIBLES_LIST,
  COLLECTIBLES_CATALOG,
  BROKERAGE_BUY_PREMIUM,
  LIQUIDATION_DISCOUNT,
  VIP_AUCTION_COOLDOWN_MS,
  isAwardOnly,
  type CollectibleDef,
  type CollectibleCategory,
} from "../data/collectibles";
import { fmt, fmtTime } from "../theme/tokens";
import { useToast } from "../components/ui";
import {
  Panel,
  Well,
  Btn3D,
  Slot3D,
  Bar3D,
  Icon3D,
  Surface3D,
  Tabs3D,
  Header3D,
  Divider3D,
  T3D,
  Value,
  ValueSm,
  Caption,
  Label,
  glyphOn,
  useSurface,
  INK_MATERIAL,
  type MaterialName,
  type InkRole,
} from "../components/ui3d";
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



// ─── Shared presentation ──────────────────────────────────────────────────────

function Chip({
  label,
  material = "slate",
}: {
  label: string;
  material?: MaterialName;
}) {
  return (
    <Surface3D
      material={material}
      radius={8}
      depth={2}
      stroke={1.5}
      grow={false}
      contentStyle={s.chip}
    >
      <T3D localize variant="label" size={9} stroke={0}>
        {label}
      </T3D>
    </Surface3D>
  );
}

/**
 * ⚠️ A READOUT'S NAME TAKES `ink="primary"`, NOT `Label`'s DEFAULT `soft`.
 *
 * Measured elsewhere in this app on a light well: `soft` is 3.08:1, `primary`
 * is 5.86:1. `soft` is right for a caption under a paragraph and wrong for the
 * four-character NAME of a number.
 */
function StatCell({
  label,
  value,
  ink = "primary",
  sub,
  subInk = "muted",
}: {
  label: string;
  value: string;
  ink?: InkRole;
  sub?: string;
  subInk?: InkRole;
}) {
  return (
    <View style={s.statCol}>
      <Label localize size={9} ink="primary" align="center" numberOfLines={1}>
        {label}
      </Label>
      <ValueSm
        size={13}
        ink={ink}
        align="center"
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value}
      </ValueSm>
      {sub ? (
        <Caption localize size={9} ink={subInk} align="center" numberOfLines={1}>
          {sub}
        </Caption>
      ) : null}
    </View>
  );
}

/** A glyph sitting inside a themed container reads its ground, never a fixed tone. */
function WellIcon({ name, size = 13 }: { name: any; size?: number }) {
  const surface = useSurface();
  return <Icon3D name={name} size={size} material={glyphOn(surface)} flat />;
}

/**
 * A section start, not a floating caption.
 *
 * The Notifications panel documents what a bare heading over a headerless body
 * looks like: a section with no visible top at all. A medallion plus optional
 * trailing meta gives the heading a ground without nesting the list in a Panel.
 */
function SectionHead({
  title,
  glyph,
  meta,
  material = "purple",
}: {
  title: string;
  glyph?: any;
  meta?: string;
  material?: MaterialName;
}) {
  return (
    <View style={s.sectionRow}>
      {glyph ? (
        <Slot3D
          size={26}
          material={material}
          icon={
            <Icon3D name={glyph} size={13} material={glyphOn(material)} flat />
          }
        />
      ) : null}
      <T3D localize
        variant="heading"
        size={15}
        containerStyle={s.shrink}
        numberOfLines={1}
      >
        {title}
      </T3D>
      {meta ? <Chip label={meta} material="slate" /> : null}
    </View>
  );
}

const VipAuctionCountdown = memo(function VipAuctionCountdown({
  endsAt,
}: {
  endsAt: number;
}) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, endsAt - now);
  const urgent = remaining < 30_000;
  return (
    <Well radius={8} style={s.timerChip} contentStyle={s.timerChipInner}>
      {/* The mark takes the same accent as the number, so urgency reads before
          the digits are parsed. `INK_MATERIAL` is what keeps the two agreeing. */}
      <Icon3D
        name="clock"
        size={12}
        material={INK_MATERIAL[urgent ? "bad" : "primary"]}
        flat
      />
      <ValueSm size={14} ink={urgent ? "bad" : "primary"}>
        {fmtTime(remaining)}
      </ValueSm>
    </Well>
  );
});

// ─── Collectible card ─────────────────────────────────────────────────────────

interface CollectibleCardProps {
  def: CollectibleDef;
  ownedData?: {
    acquiredAt: number;
    purchasePrice: number;
    currentAppraisal: number;
    condition: number;
  };
  isActiveAuctionLot: boolean;
  canAffordBrokerage: boolean;
  onBuyDirect: (id: string) => void;
  onLiquidate: (id: string) => void;
  onJumpToAuction: () => void;
}

const CollectibleCard = memo(function CollectibleCard({
  def,
  ownedData,
  isActiveAuctionLot,
  canAffordBrokerage,
  onBuyDirect,
  onLiquidate,
  onJumpToAuction,
}: CollectibleCardProps) {
  const isOwned = !!ownedData;
  const awardOnly = isAwardOnly(def);
  const brokeragePrice = Math.floor(def.baseCost * BROKERAGE_BUY_PREMIUM);
  const liquidationPayout = ownedData
    ? Math.floor(ownedData.currentAppraisal * LIQUIDATION_DISCOUNT)
    : 0;
  const gainLoss = ownedData
    ? ownedData.currentAppraisal - ownedData.purchasePrice
    : 0;
  const appraisal = ownedData ? ownedData.currentAppraisal : def.baseCost;
  const gainPct =
    ownedData && ownedData.purchasePrice > 0
      ? (gainLoss / ownedData.purchasePrice) * 100
      : 0;

  return (
    <Panel padding={12} headerTone={def.material} elevation="md">
      {/*
        ⚠️ THE NAME AND ITS CHIP SHARED A `row` WITH NO WRAP AND NO SHRINK.
        At 360dp "Superyacht 'Apex Leviathan'" plus an OWNED chip overruns the
        card, and `ValueSm` had no `numberOfLines` to fall back on. The title
        row wraps now and the name owns the remaining width.
      */}
      <View style={s.row}>
        <Slot3D
          size={52}
          material={def.material}
          icon={
            <Icon3D
              name={def.glyph}
              size={26}
              material={glyphOn(def.material)}
            />
          }
        />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value localize size={15} numberOfLines={1} containerStyle={s.shrink}>
              {def.name}
            </Value>
            {isOwned && <Chip label="OWNED" material="green" />}
          </View>
          <Caption localize size={11} numberOfLines={1}>
            {def.categoryLabel}
          </Caption>
          <View style={s.pillsRowTight}>
            <Chip label={def.flagOrYear} material={def.material} />
            <Chip label="CERTIFIED" material="slate" />
          </View>
        </View>
      </View>

      <Caption localize size={11} style={s.mt8} numberOfLines={2}>
        {def.desc}
      </Caption>

      {/* Provenance */}
      <Well style={s.mt8} contentStyle={s.provenanceRow}>
        <WellIcon name="sparkle" size={14} />
        <Caption localize size={10} numberOfLines={2} containerStyle={s.shrink}>
          {def.provenance}
        </Caption>
      </Well>

      {/*
        ⚠️ THREE `label:` / `value` CAPTION PAIRS WERE THREE COMPETING LINES.
        Appraisal, upkeep and clout are the three numbers this whole card is
        about, and they were drawn at caption weight in a stack that read as
        prose. They are pods now — and the gain/loss no longer NESTS a `Caption`
        inside a `ValueSm`, which mounted a stroked text ring inside another.
      */}
      <Well style={s.mt8} contentStyle={s.statsRow}>
        <StatCell
          label={isOwned ? "Appraised" : awardOnly ? "Season reward" : "Market Value"}
          value={!isOwned && awardOnly ? def.flagOrYear : fmt(appraisal)}
          ink="good"
          sub={
            isOwned && gainLoss !== 0
              ? `${gainLoss > 0 ? "+" : ""}${fmt(gainLoss)} (${
                  gainPct > 0 ? "+" : ""
                }${gainPct.toFixed(1)}%)`
              : undefined
          }
          subInk={gainLoss > 0 ? "good" : "bad"}
        />
        <Divider3D height={34} />
        <StatCell
          label="Vault Upkeep"
          value={`-${fmt(def.hourlyUpkeep)}/hr`}
          ink="bad"
        />
        <Divider3D height={34} />
        <StatCell label="Clout" value={`+${def.clout}`} ink="money" />
      </Well>

      {/* Actions */}
      <View style={s.mt10}>
        {isOwned ? (
          /*
            ⚠️ THE LIQUIDATE BUTTON WAS `slate`.
            The action-button rule reserves `slate` for "you cannot press this",
            so the one control on an owned card read as disabled. Selling is a
            destructive action against a trophy you chose to buy — it wears the
            destructive accent, and the haircut is printed on it rather than
            discovered after the tap.
          */
          <Btn3D
            label="Liquidate to Private Brokerage"
            sublabel={`Payout ${fmt(liquidationPayout)} · ${Math.round(
              (1 - LIQUIDATION_DISCOUNT) * 100
            )}% broker cut`}
            material="red"
            size="md"
            fullWidth
            haptic="tap"
            onPress={() => onLiquidate(def.id)}
          />
        ) : awardOnly ? (
          /* Season trophies are awarded by the weekly ladder, never sold, so
             there is no price and no buy button — only how to earn one. */
          <Surface3D material="slate" radius={12} depth={2} stroke={2} contentStyle={s.auctionNoticeRow}>
            <Icon3D name="trophy" size={20} material={glyphOn("slate")} flat />
            <View style={s.shrink}>
              <T3D localize variant="value" size={13}>Season reward</T3D>
              <Caption localize size={11} numberOfLines={2}>Earned on the weekly season ladder. Not for sale.</Caption>
            </View>
          </Surface3D>
        ) : isActiveAuctionLot ? (
          /*
            ⚠️ THIS WAS A GLOWING GOLD BUTTON WIRED TO `() => {}`.
            A full-width primary CTA that does nothing when pressed is worse
            than no control at all — it teaches the player that buttons on this
            screen are decorative. This notice jumps to the live bidding panel.
          */
          <Pressable
            onPress={onJumpToAuction}
            accessibilityRole="button"
            accessibilityLabel="Currently at VIP auction"
          >
            <Surface3D
              material="gold"
              radius={12}
              depth={3}
              stroke={2}
              contentStyle={s.auctionNoticeRow}
            >
              <Icon3D name="trophy" size={20} material={glyphOn("gold")} flat />
              <View style={s.shrink}>
                <T3D localize variant="value" size={13}>
                  AT VIP AUCTION NOW
                </T3D>
                <Caption localize size={11} numberOfLines={2}>
                  This lot is live — place your bid in the auction panel at the
                  top of the screen.
                </Caption>
              </View>
            </Surface3D>
          </Pressable>
        ) : (
          <Btn3D
            label={
              canAffordBrokerage
                ? "Acquire via Private Brokerage"
                : "Not enough capital"
            }
            sublabel={
              canAffordBrokerage
                ? `${fmt(brokeragePrice)} · includes ${Math.round(
                    (BROKERAGE_BUY_PREMIUM - 1) * 100
                  )}% broker premium`
                : `Need ${fmt(brokeragePrice)}`
            }
            material={canAffordBrokerage ? def.material : "dim"}
            size="md"
            fullWidth
            muted={!canAffordBrokerage}
            glow={canAffordBrokerage}
            disabled={!canAffordBrokerage}
            haptic="success"
            onPress={() => onBuyDirect(def.id)}
          />
        )}
      </View>
    </Panel>
  );
});

// ─── Screen ───────────────────────────────────────────────────────────────────

const VipAuctionWaiting = memo(function VipAuctionWaiting() {
  const lastEnd = useGameStore(s => s.lastVipAuctionEnd);
  const owned = useGameStore(s => s.ownedCollectibles);
  const start = useGameStore(s => s.startVipAuction);
  const now = useScreenNow(10_000);
  const toast = useToast();
  const remaining = Math.max(0, lastEnd + VIP_AUCTION_COOLDOWN_MS - now);
  const allOwned = COLLECTIBLES_LIST.every(def => !!owned?.[def.id]);
  const ready = remaining === 0 && !allOwned;
  const handleStart = () => {
    const result = start();
    toast.show(result.success
      ? { variant: 'success', title: 'VIP lot opened', subtitle: 'Bidding is live.' }
      : { variant: 'error', title: 'Cannot open VIP lot', subtitle: result.reason });
  };
  return (
    <Panel padding={12} headerTone="gold">
      <View style={s.rowBetween}>
        <View style={s.shrink}>
          <T3D localize variant="heading" size={14}>Private Auction</T3D>
          <Caption localize size={11}>{allOwned ? 'Collection complete' : remaining > 0 ? <GameLocalizedMessage message={"Next lot in {{v1}}"} values={{v1: (fmtTime(remaining))}} /> : 'A new lot is ready'}</Caption>
        </View>
        <Btn3D label="Open lot" material="gold" size="sm" disabled={!ready} muted={!ready} haptic="none" onPress={handleStart} />
      </View>
    </Panel>
  );
});

export const CollectiblesContent = memo(function CollectiblesContent() {
  const narrow=useWindowDimensions().width<380;
  const ownedCollectibles = useGameStore((s) => s.ownedCollectibles || {});
  const activeVipAuction = useGameStore((s) => s.activeVipAuction);
  const money = useGameStore((s) => s.money);
  const buyCollectibleDirect = useGameStore((s) => s.buyCollectibleDirect);
  const sellCollectible = useGameStore((s) => s.sellCollectible);
  const placeVipBid = useGameStore((s) => s.placeVipBid);
  const getCloutPerks = useGameStore((s) => s.getCloutPerks);

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const scrollRef = useRef<ScrollView>(null);
  const auctionY = useRef(0);
  const toast = useToast();
  const jumpToAuction = useCallback(() => {
    scrollRef.current?.scrollTo({ y: auctionY.current, animated: true });
  }, []);

  const cloutInfo = useMemo(() => {
    return getCloutPerks
      ? getCloutPerks()
      : {
          totalClout: 0,
          tier: {
            minClout: 0,
            label: "High Net Worth",
            pacDonationDiscountPct: 0,
            takeoverDiscountPct: 0,
            badgeMaterial: "slate" as MaterialName,
          },
          pacDonationDiscountPct: 0,
          takeoverDiscountPct: 0,
        };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- The stable store method reads getState(); these state references deliberately invalidate its cached result.
  }, [getCloutPerks, ownedCollectibles]);

  // Aggregate stats
  const { totalAppraisal, totalUpkeep, ownedCount } = useMemo(() => {
    let appraisal = 0;
    let upkeep = 0;
    let count = 0;

    for (const [id, item] of Object.entries(ownedCollectibles ?? {})) {
      const def = COLLECTIBLES_CATALOG[id];
      if (def) {
        appraisal += item.currentAppraisal;
        upkeep += def.hourlyUpkeep;
        count++;
      }
    }

    return {
      totalAppraisal: appraisal,
      totalUpkeep: upkeep,
      ownedCount: count,
    };
  }, [ownedCollectibles]);

  // Handle direct buy
  const handleBuyDirect = useCallback(
    (id: string) => {
      const res = buyCollectibleDirect(id);
      if (res.success) {
        toast.show({
          variant: "success",
          title: "Trophy Acquired",
          subtitle: `${COLLECTIBLES_CATALOG[id]?.name} added to your private vault.`,
        });
      } else {
        toast.show({
          variant: "error",
          title: "Acquisition Failed",
          subtitle: res.reason,
        });
      }
    },
    [buyCollectibleDirect, toast]
  );

  // Handle liquidation
  const handleLiquidate = useCallback(
    (id: string) => {
      const res = sellCollectible(id);
      if (res.success) {
        toast.show({
          variant: "info",
          title: "Asset Liquidated",
          subtitle: `Received ${fmt(res.payout)} in proceeds.`,
        });
      } else {
        toast.show({
          variant: "error",
          title: "Liquidation Failed",
          subtitle: res.reason,
        });
      }
    },
    [sellCollectible, toast]
  );

  // Handle VIP bidding
  const handleBid = useCallback(
    (multiplier: number) => {
      if (!activeVipAuction) return;
      const bidAmt = Math.floor(activeVipAuction.currentBid * multiplier);
      const res = placeVipBid(bidAmt);
      if (res.success) {
        toast.show({
          variant: "success",
          title: "VIP Bid Placed",
          subtitle: `Offered ${fmt(
            bidAmt
          )} · You are currently the lead bidder!`,
        });
      } else {
        toast.show({
          variant: "error",
          title: "Bid Rejected",
          subtitle: res.reason,
        });
      }
    },
    [activeVipAuction, placeVipBid, toast]
  );

  // Filtered items
  const filteredList = useMemo(() => {
    if (categoryFilter === "all") return COLLECTIBLES_LIST;
    return COLLECTIBLES_LIST.filter((c) => c.category === categoryFilter);
  }, [categoryFilter]);

  const activeAuctionDef = activeVipAuction
    ? COLLECTIBLES_CATALOG[activeVipAuction.collectibleId]
    : null;
  const ownedInView = filteredList.filter(
    (d) => !!ownedCollectibles[d.id]
  ).length;
  const isLeading = activeVipAuction?.bidLeader === "player";

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Trophy Room Hero Overview ── */}
      <Panel padding={14} elevation="lg" headerTone="purple">
        <View style={[s.rowBetween,{flexWrap:'wrap'}]}>
          <View style={[s.row,s.vaultHeading]}>
            <Slot3D
              size={44}
              material="purple"
              icon={
                <Icon3D name="trophy" size={22} material={glyphOn("purple")} />
              }
            />
            <View style={s.shrink}>
              <T3D localize variant="heading" size={15} numberOfLines={2}>
                Alternative Asset Vaults
              </T3D>
              <Caption localize size={11} numberOfLines={2}>
                Trophy collectibles & sovereign prestige reserves
              </Caption>
            </View>
          </View>
          <Chip
            label={cloutInfo.tier.label}
            material={cloutInfo.tier.badgeMaterial}
          />
        </View>

        {/* ⚠️ `ownedCount` WAS COMPUTED AND NEVER RENDERED — the one number
             telling the player how far through the collection they are. */}
        <View style={s.tileRow}>
          <Well style={[s.flex1,narrow&&s.vaultTile]} contentStyle={s.cell}>
            <Value size={15} ink="good" numberOfLines={1} adjustsFontSizeToFit>
              {fmt(totalAppraisal)}
            </Value>
            <Label localize size={9} ink="primary" align="center" numberOfLines={1}>
              Appraised Vault
            </Label>
          </Well>
          <Well style={[s.flex1,narrow&&s.vaultTile]} contentStyle={s.cell}>
            <Value localize size={15} ink="bad" numberOfLines={1} adjustsFontSizeToFit><GameLocalizedMessage2 message={"-{{v1}}/hr"} values={{v1: (fmt(totalUpkeep))}} /></Value>
            <Label localize size={9} ink="primary" align="center" numberOfLines={1}>
              Hourly Upkeep
            </Label>
          </Well>
          <Well style={[s.flex1,narrow&&s.vaultTile]} contentStyle={s.cell}>
            <Value size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit>
              {cloutInfo.totalClout}
            </Value>
            <Label localize size={9} ink="primary" align="center" numberOfLines={1}>
              Prestige Clout
            </Label>
          </Well>
          <Well style={[s.flex1,narrow&&s.vaultTile]} contentStyle={s.cell}>
            <Value size={15} numberOfLines={1} adjustsFontSizeToFit>
              {ownedCount}/{COLLECTIBLES_LIST.length}
            </Value>
            <Label localize size={9} ink="primary" align="center" numberOfLines={1}>
              Collected
            </Label>
          </Well>
        </View>

        <Bar3D
          value={ownedCount / Math.max(1, COLLECTIBLES_LIST.length)}
          material={ownedCount >= COLLECTIBLES_LIST.length ? "gold" : "purple"}
          height={12}
          style={s.mt10}
        />

        {/* Clout Operational Perks */}
        <Well style={s.mt10} contentStyle={s.cloutRow}>
          <Slot3D
            size={32}
            material="gold"
            icon={
              <Icon3D name="crown" size={16} material={glyphOn("gold")} flat />
            }
          />
          <View style={s.shrink}>
            <Label localize size={10} ink="primary"><GameLocalizedMessage2 translateValues={["v1"]} message={"CLOUT PERKS · {{v1}}"} values={{v1: (cloutInfo.tier.label.toUpperCase())}} /></Label>
            {cloutInfo.pacDonationDiscountPct > 0 ? (
              <View style={s.pillsRowTight}>
                <Chip
                  label={`-${(cloutInfo.pacDonationDiscountPct * 100).toFixed(
                    0
                  )}% PAC donations`}
                  material="green"
                />
                <Chip
                  label={`-${(cloutInfo.takeoverDiscountPct * 100).toFixed(
                    0
                  )}% takeover float`}
                  material="green"
                />
              </View>
            ) : (
              <Caption localize size={11} numberOfLines={2}>
                Acquire trophies to unlock discounts on PAC donations and board
                takeovers.
              </Caption>
            )}
          </View>
        </Well>
      </Panel>

      {/* ── Active VIP Private Auction Banner ── */}
      {activeVipAuction && activeAuctionDef && (
        <View onLayout={event => { auctionY.current = event.nativeEvent.layout.y; }}>
        <Panel
          padding={14}
          elevation="lg"
          headerTone={isLeading ? "green" : "gold"}
        >
          <View style={s.rowBetween}>
            <View style={s.row}>
              <Slot3D
                size={44}
                material="gold"
                icon={
                  <Icon3D name="trophy" size={22} material={glyphOn("gold")} />
                }
              />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <T3D localize
                    variant="heading"
                    size={14}
                    numberOfLines={1}
                    containerStyle={s.shrink}
                  >
                    VIP Auction Live
                  </T3D>
                  <Chip label="HIGH STAKES" material="red" />
                </View>
                <Caption localize size={11} numberOfLines={1}>
                  {activeAuctionDef.name}
                </Caption>
              </View>
            </View>
            <View style={s.alignEnd}>
              <VipAuctionCountdown endsAt={activeVipAuction.endsAt} />
              {/* ⚠️ An 8px label on `soft` ink is the lowest-contrast pairing
                   this kit can produce. 9px on `primary` measures 5.86:1. */}
              <Label localize size={9} ink="primary">
                AUCTION CLOCK
              </Label>
            </View>
          </View>

          {/* Current Leading Bid */}
          <Well style={s.mt10} contentStyle={s.leaderWell}>
            <View style={s.rowBetween}>
              <View style={s.shrink}>
                <Label localize size={10} ink="primary">
                  CURRENT HIGH BID
                </Label>
                <T3D
                  variant="hero"
                  size={24}
                  ink={isLeading ? "good" : "money"}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {fmt(activeVipAuction.currentBid)}
                </T3D>
                <Caption localize size={10} numberOfLines={1}><GameLocalizedMessage2 message={"Leader: {{v1}}"} values={{v1: (activeVipAuction.leadBidderName)}} /></Caption>
              </View>
              <Chip
                label={isLeading ? "YOU ARE LEADING" : "OUTBID"}
                material={isLeading ? "green" : "red"}
              />
            </View>
          </Well>

          <Label localize size={10} ink="primary" style={s.mt10}>QUICK BID</Label>
          <Caption localize size={10}>Payment settles at close. Keep your bid available.</Caption>
          <View style={s.bidRow}>
            {([1.05, 1.1, 1.25] as const).map((mult, i) => {
              const amt = Math.floor(activeVipAuction.currentBid * mult);
              const short = money.lt(amt);
              return (
                <Btn3D
                  key={mult}
                  label={`+${Math.round((mult - 1) * 100)}%`}
                  sublabel={short ? `Need ${fmt(amt)}` : fmt(amt)}
                  material={short ? "dim" : "gold"}
                  size="sm"
                  style={s.flex1}
                  muted={short}
                  haptic={i === 2 ? "heavy" : "tap"}
                  disabled={short}
                  onPress={() => handleBid(mult)}
                />
              );
            })}
          </View>
        </Panel>
        </View>
      )}
      {!activeVipAuction && <VipAuctionWaiting />}

      {/*
        ── Category Filters ──
        ⚠️ NO GLYPH PER SEGMENT. `Tabs3D`'s own rule: a filter bar is one set
        being narrowed, every label here is already a single word, and a mark
        per segment buys an `<Svg>` each to repeat what the word said. It also
        removes five glyph names that had to exist in `GLYPHS` or fall back
        silently. Idle/active colour carries the selection, as everywhere else.
      */}
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: "all", label: "All" },
            { key: "superyacht", label: "Yachts" },
            { key: "classic_car", label: "Cars" },
            { key: "fine_art", label: "Art" },
            { key: "estate", label: "Estates" },
            { key: "island", label: "Islands" },
          ]}
          active={categoryFilter}
          onChange={setCategoryFilter}
          material="purple"
          scrollable
        />
      </View>

      {/* ── Collectibles Roster ── */}
      <SectionHead
        title={
          categoryFilter === "all"
            ? "All Legendary Collectibles"
            : "Filtered Collection"
        }
        glyph="trophy"
        meta={`${ownedInView}/${filteredList.length} owned`}
      />
      <Caption localize size={11} style={s.sectionCaption}>
        Acquire rare assets via private brokerages or VIP auctions to anchor
        ultra-wealth.
      </Caption>

      {filteredList.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            {/* `slate`, never `dim` — an empty filter is an absence, not a
                disabled control. Same rule the avatar picker follows. */}
            <Slot3D
              size={60}
              material="slate"
              icon={
                <Icon3D
                  name="trophy"
                  size={28}
                  material={glyphOn("slate")}
                  flat
                />
              }
            />
            <T3D localize variant="title" size={17} align="center">
              Nothing in this category
            </T3D>
            <Caption localize size={12} align="center">
              Switch the filter above to see the rest of the vault catalogue.
            </Caption>
          </View>
        </Panel>
      ) : (
        filteredList.map((def) => {
          const owned = ownedCollectibles[def.id];
          const canAfford = money.gte(
            Math.floor(def.baseCost * BROKERAGE_BUY_PREMIUM)
          );
          const isAuctionLot = activeVipAuction?.collectibleId === def.id;

          return (
            <CollectibleCard
              key={def.id}
              def={def}
              ownedData={owned}
              isActiveAuctionLot={isAuctionLot}
              canAffordBrokerage={canAfford}
              onBuyDirect={handleBuyDirect}
              onLiquidate={handleLiquidate}
              onJumpToAuction={jumpToAuction}
            />
          );
        })
      )}

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

export const CollectiblesScreen = memo(function CollectiblesScreen({
  onBack,
}: {
  onBack?: () => void;
}) {
  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <Header3D title="Trophy Room" onBack={onBack} />
      <CollectiblesContent />
    </SafeAreaView>
  );
});

const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  flex1: { flex: 1 },
  vaultTile:{flexBasis:'40%'},vaultHeading:{flexGrow:1,flexBasis:230,minWidth:0},
  shrink: { flex: 1, minWidth: 0 },

  row: { flexDirection: "row", alignItems: "center", gap: 11 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  pillsRowTight: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 5,
    marginTop: 5,
  },
  alignEnd: { alignItems: "flex-end", gap: 3 },

  chip: { paddingHorizontal: 8, paddingVertical: 3 },

  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },

  tileRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  cell: {
    alignItems: "center",
    paddingVertical: 9,
    paddingHorizontal: 4,
    gap: 3,
  },

  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  statCol: { flex: 1, alignItems: "center", gap: 3, minWidth: 0 },

  provenanceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },
  cloutRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 10,
    paddingHorizontal: 11,
  },
  leaderWell: { paddingVertical: 12, paddingHorizontal: 12 },
  auctionNoticeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },

  timerChip: { alignSelf: "flex-end" },
  timerChipInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },

  bidRow: { flexDirection: "row", gap: 8, marginTop: 8 },
  tabsWrap: { marginTop: 4 },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: 6,
    marginBottom: 2,
    paddingHorizontal: 2,
  },
  sectionCaption: { marginLeft: 4, marginBottom: 2 },

  emptyBox: { alignItems: "center", gap: 11, paddingVertical: 8 },

  bottomPad: { height: 28 },
});
