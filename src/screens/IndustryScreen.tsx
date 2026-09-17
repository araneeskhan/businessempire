import React, { memo, useState } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { useGameStore } from "../store/gameStore";
import {
  INDUSTRY_FACILITIES,
  RAW_MATERIALS,
  FINISHED_GOODS,
  WAREHOUSE_TIERS,
  type OutputRoute,
  type RawMaterialId,
  type FacilityDef,
} from "../data/industry";
import {
  Panel,
  Well,
  Btn3D,
  Slot3D,
  Bar3D,
  Icon3D,
  Surface3D,
  Tabs3D,
  T3D,
  Value,
  ValueSm,
  Caption,
  Label,
  glyphOn,
  useSurface,
  type MaterialName,
  type InkRole,
  type GlyphName,
} from "../components/ui3d";
import { useToast } from "../components/ui";
import { fmt } from "../theme/tokens";
import { MegaProjectsContent } from "./MegaProjectsScreen";

// ─── Route vocabulary ─────────────────────────────────────────────────────────
/**
 * One table, three facts. The route's material, mark and short label all
 * resolve from the same place, so the picker button, the status band and the
 * facility header can never disagree about what "Domestic" looks like — the
 * rule `SECTOR_GLYPH` and `CONTRABAND_GLYPH` already follow elsewhere.
 * Exhaustive over `OutputRoute`, so a fourth route is a compile error here
 * rather than a silent fallback on screen.
 */
const ROUTE_MATERIAL: Record<OutputRoute, MaterialName> = {
  export: "gold",
  domestic: "green",
  military: "red",
};
const ROUTE_GLYPH: Record<OutputRoute, GlyphName> = {
  export: "money",
  domestic: "upgrade",
  military: "shield",
};
const ROUTE_LABEL: Record<OutputRoute, string> = {
  export: "Export",
  domestic: "Domestic",
  military: "Arsenal",
};
const ROUTE_TITLE: Record<OutputRoute, string> = {
  export: "Export Revenue Active",
  domestic: "Domestic Buff Active",
  military: "Military Supply Active",
};
const ROUTE_INK: Record<OutputRoute, InkRole> = {
  export: "money",
  domestic: "good",
  military: "bad",
};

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
      <T3D variant="label" size={9} stroke={0}>
        {label}
      </T3D>
    </Surface3D>
  );
}

/**
 * ⚠️ A DIVIDER DERIVES FROM ITS SURFACE, NEVER FROM A LITERAL.
 * A fixed white hairline vanishes on the shipping light skin and a fixed dark
 * one vanishes on the dark skin — the same trap `Panel.Row` documents.
 */
function StatDivider() {
  const surface = useSurface();
  const isLight = (surface as any)?.tone === "light";
  return (
    <View
      style={[
        s.statDivider,
        {
          backgroundColor: isLight
            ? "rgba(15,23,42,0.14)"
            : "rgba(255,255,255,0.14)",
        },
      ]}
      pointerEvents="none"
    />
  );
}

/** ⚠️ A readout's NAME takes `ink="primary"` — `soft` measures 3.08:1 on a light well. */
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
      <Label size={9} ink="primary" align="center" numberOfLines={1}>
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
        <Caption size={9} ink={subInk} align="center" numberOfLines={1}>
          {sub}
        </Caption>
      ) : null}
    </View>
  );
}

/**
 * A glyph inside a themed container reads its own ground.
 *
 * `T3D` flips its ink off `SurfaceContext` automatically; `Icon3D` does NOT —
 * that asymmetry is what the notifications panel documents as "a red alert
 * rendered as a blank pink square". Anything drawn inside a `Well` or `Panel`
 * body goes through here instead of naming a fixed tone.
 */
function WellIcon({ name, size = 14 }: { name: any; size?: number }) {
  const surface = useSurface();
  return <Icon3D name={name} size={size} material={glyphOn(surface)} flat />;
}

function SectionHead({
  title,
  glyph,
  meta,
  material = "orange",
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
      <T3D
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

// ── Warehouse Hub Panel ───────────────────────────────────────────────────────
const WarehouseHub = memo(function WarehouseHub() {
  const warehouseStock = useGameStore((s) => s.warehouseStock || {});
  const warehouseTier = useGameStore((s) => s.warehouseTier || 1);
  const upgradeWarehouse = useGameStore((s) => s.upgradeWarehouse);
  const buyRawMaterial = useGameStore((s) => s.buyRawMaterial);
  const getCapacity = useGameStore((s) => s.getWarehouseCapacity);
  const getTotalItems = useGameStore((s) => s.getWarehouseTotalItems);
  const money = useGameStore((s) => s.money);
  const toast = useToast();

  const totalItems = getTotalItems ? getTotalItems() : 0;
  const capacity = getCapacity ? getCapacity() : 150;
  const pct = Math.min(1, totalItems / capacity);
  const nextTier = warehouseTier + 1;
  const nextTierDef = WAREHOUSE_TIERS.find((t) => t.tier === nextTier);

  const canUpgrade = useGameStore((s) => {
    if (!nextTierDef) return false;
    return typeof s.money === "number"
      ? s.money >= nextTierDef.cost
      : (s.money as any).gte?.(nextTierDef.cost) ?? false;
  });

  const spaceLeft = Math.max(0, capacity - totalItems);
  const barMat: MaterialName =
    pct >= 0.9 ? "red" : pct >= 0.7 ? "gold" : "blue";

  return (
    <Panel
      padding={14}
      headerTone="gold"
      title="Central Industrial Warehouse"
      // ⚠️ `material="gold"` on a GOLD header band is a glyph tracing its own
      // container's outline. Gold's face is a light one, so a gold mark on it
      // is invisible; `glyphOn` picks the dark counterpart.
      titleIcon={
        <Icon3D name="property" size={19} material={glyphOn("gold")} flat />
      }
    >
      <View style={s.rowBetween}>
        <View style={s.shrink}>
          <Label size={10} ink="primary">
            STORAGE TIER {warehouseTier} / 5
          </Label>
          <T3D variant="hero" size={24} numberOfLines={1} adjustsFontSizeToFit>
            {totalItems.toLocaleString()}
          </T3D>
          <Caption size={11}>
            of {capacity.toLocaleString()} pallets ·{" "}
            {spaceLeft.toLocaleString()} free
          </Caption>
        </View>
        {nextTierDef && (
          <Btn3D
            label="Expand"
            sublabel={
              canUpgrade
                ? fmt(nextTierDef.cost)
                : `Need ${fmt(nextTierDef.cost)}`
            }
            material={canUpgrade ? "blue" : "dim"}
            size="sm"
            muted={!canUpgrade}
            glow={canUpgrade}
            haptic="success"
            onPress={() => {
              const ok = upgradeWarehouse();
              if (ok)
                toast.show({
                  variant: "success",
                  title: "Warehouse Expanded",
                  subtitle: `Capacity increased to ${nextTierDef.capacity} units`,
                });
              else
                toast.show({
                  variant: "error",
                  title: "Insufficient Funds",
                  subtitle: `Need ${fmt(nextTierDef.cost)}`,
                });
            }}
          />
        )}
      </View>

      <Bar3D
        value={pct}
        material={barMat}
        height={16}
        style={s.mt10}
        label={`${Math.round(pct * 100)}% full`}
      />

      {pct >= 0.9 && (
        <Well style={s.mt8} contentStyle={s.noticeRow}>
          <WellIcon name="warning" size={14} />
          <Caption
            size={11}
            ink="bad"
            containerStyle={s.shrink}
            numberOfLines={2}
          >
            Storage is nearly full — production cycles stall when finished goods
            have nowhere to land.
          </Caption>
        </Well>
      )}

      <SectionHead title="Raw Materials" glyph="factory" material="blue" />

      <View style={s.resourceGrid}>
        {(Object.keys(RAW_MATERIALS) as RawMaterialId[]).map((matId) => {
          const mat = RAW_MATERIALS[matId];
          const count = warehouseStock[matId] || 0;
          const availableSpace = capacity - totalItems;
          const moneyNum =
            typeof money === "number"
              ? money
              : (money as any).toNumber?.() ?? 0;
          const maxAffordable = Math.floor(moneyNum / mat.costPerUnit);
          const maxBuy = Math.max(0, Math.min(availableSpace, maxAffordable));

          return (
            /*
              ⚠️ THE NAME AND THREE BUY BUTTONS SHARED ONE ROW.
              At 360dp that left ~48px per button for a label AND a formatted
              price sublabel, so all three ellipsised while the material name
              beside them clipped too — the same squeeze the Barracks queue
              strip and the War Room's third column both document. Identity on
              top, actions on their own full-width line below.
            */
            <Well key={matId} contentStyle={s.resourceContent}>
              <View style={s.row}>
                <Slot3D
                  size={38}
                  material={mat.material}
                  icon={
                    <Icon3D
                      name={mat.glyph}
                      size={19}
                      material={glyphOn(mat.material)}
                    />
                  }
                />
                <View style={s.shrink}>
                  <ValueSm size={13} numberOfLines={1}>
                    {mat.name}
                  </ValueSm>
                  <Caption size={10} numberOfLines={1}>
                    ${mat.costPerUnit} per unit
                  </Caption>
                </View>
                <View style={s.alignEnd}>
                  <ValueSm size={15} ink={count > 0 ? "good" : "muted"}>
                    {count.toLocaleString()}
                  </ValueSm>
                  <Label size={9} ink="primary">
                    IN STOCK
                  </Label>
                </View>
              </View>

              <View style={s.buyRow}>
                <Btn3D
                  label="+10"
                  sublabel={fmt(mat.costPerUnit * 10)}
                  material={maxBuy >= 10 ? "blue" : "dim"}
                  size="xs"
                  style={s.flex1}
                  muted={maxBuy < 10}
                  onPress={() => {
                    const ok = buyRawMaterial(matId, 10);
                    if (ok)
                      toast.show({
                        variant: "success",
                        title: `+10 ${mat.name}`,
                        subtitle: `Purchased for ${fmt(mat.costPerUnit * 10)}`,
                      });
                    else
                      toast.show({
                        variant: "error",
                        title: "Cannot Order",
                        subtitle: "Not enough cash or space",
                      });
                  }}
                />
                <Btn3D
                  label="+100"
                  sublabel={fmt(mat.costPerUnit * 100)}
                  // ⚠️ was `material="indigo"` — not a name `skin.ts` publishes,
                  // so it fell through to whatever `resolveMaterial` defaults to.
                  material={maxBuy >= 100 ? "purple" : "dim"}
                  size="xs"
                  style={s.flex1}
                  muted={maxBuy < 100}
                  onPress={() => {
                    const ok = buyRawMaterial(matId, 100);
                    if (ok)
                      toast.show({
                        variant: "success",
                        title: `+100 ${mat.name}`,
                        subtitle: `Purchased for ${fmt(mat.costPerUnit * 100)}`,
                      });
                    else
                      toast.show({
                        variant: "error",
                        title: "Cannot Order",
                        subtitle: "Not enough cash or space",
                      });
                  }}
                />
                <Btn3D
                  label={maxBuy > 0 ? `Max ${maxBuy.toLocaleString()}` : "Max"}
                  sublabel={
                    maxBuy > 0
                      ? fmt(mat.costPerUnit * maxBuy)
                      : "No room / cash"
                  }
                  material={maxBuy > 0 ? "gold" : "dim"}
                  size="xs"
                  style={s.flex1}
                  muted={maxBuy === 0}
                  onPress={() => {
                    if (maxBuy <= 0) return;
                    const ok = buyRawMaterial(matId, maxBuy);
                    if (ok)
                      toast.show({
                        variant: "success",
                        title: `+${maxBuy} ${mat.name}`,
                        subtitle: `Purchased for ${fmt(
                          mat.costPerUnit * maxBuy
                        )}`,
                      });
                  }}
                />
              </View>
            </Well>
          );
        })}
      </View>

      <SectionHead
        title="Manufactured Goods"
        glyph="upgrade"
        material="green"
      />

      <View style={s.finishedRow}>
        {(Object.keys(FINISHED_GOODS) as (keyof typeof FINISHED_GOODS)[]).map(
          (goodId) => {
            const good = FINISHED_GOODS[goodId];
            const count = warehouseStock[goodId] || 0;
            return (
              /*
              ⚠️ THIS PILL WAS A HAND-ROLLED `rgba(255,255,255,0.06)` BOX.
              A 6%-white face is invisible on the shipping light skin — the row
              simply had no cards on it. `Well` is the kit's recessed surface
              and follows the theme by construction.
            */
              <Well
                key={goodId}
                style={s.finishedPill}
                contentStyle={s.finishedPillInner}
              >
                <Slot3D
                  size={30}
                  material={good.material}
                  icon={
                    <Icon3D
                      name={good.glyph}
                      size={15}
                      material={glyphOn(good.material)}
                    />
                  }
                />
                <View style={s.shrink}>
                  <ValueSm
                    size={14}
                    ink={count > 0 ? "good" : "muted"}
                    numberOfLines={1}
                  >
                    {count.toLocaleString()}
                  </ValueSm>
                  <Label size={9} ink="primary" numberOfLines={1}>
                    {good.name.split(" ")[0]}
                  </Label>
                </View>
              </Well>
            );
          }
        )}
      </View>
    </Panel>
  );
});

// ── Facility Card ─────────────────────────────────────────────────────────────
const FacilityCard = memo(function FacilityCard({ def }: { def: FacilityDef }) {
  /**
   * ⚠️⚠️ EVERY HOOK ON THIS COMPONENT NOW RUNS UNCONDITIONALLY, AT THE TOP.
   *
   * `inputStock` and `outputStock` used to be declared BELOW the two early
   * returns (`if (!isUnlocked)` and `if (!isOwned)`). React counts hooks per
   * render, so the moment a facility crossed either boundary — the player
   * levels up, or buys the facility — the component went from four hooks to
   * six on the next render and React threw:
   *
   *     Rendered more hooks than during the previous render
   *
   * That is the identical defect `CLAUDE.md` records for `BoardroomModal`, and
   * it is the one change in this file that is not cosmetic: it is a real crash
   * on a real state transition, and it only fires for a player who is actually
   * progressing. Hoisting the two reads is behaviour-identical — both are pure
   * store selections returning primitives — and it makes the hook count
   * constant across every branch below.
   *
   * RULE: no `useGameStore`, `useToast`, `useState` or any other hook may be
   * added after the early returns in this component. Ever.
   */
  const facility = useGameStore((s) => s.facilities?.[def.id]);
  const buyFacility = useGameStore((s) => s.buyFacility);
  const upgradeFacility = useGameStore((s) => s.upgradeFacility);
  const toggleFacility = useGameStore((s) => s.toggleFacility);
  const setRoute = useGameStore((s) => s.setFacilityRoute);
  const playerLevel = useGameStore((s) =>
    s.xp ? Math.floor(Math.sqrt(s.xp / 100)) + 1 : 1
  );
  const inputStock = useGameStore(
    (s) => (s.warehouseStock || {})[def.inputMaterial] || 0
  );
  const outputStock = useGameStore(
    (s) => (s.warehouseStock || {})[def.outputGood] || 0
  );
  const toast = useToast();

  const isUnlocked = playerLevel >= def.unlockLevel;
  const isOwned = !!facility;
  const level = facility?.level || 0;
  const isActive = facility?.active ?? false;
  const currentRoute = facility?.route || def.supportedRoutes[0];

  const upgradeCost = isOwned
    ? Math.floor(def.baseCost * Math.pow(def.costMult, level))
    : def.baseCost;

  const canAfford = useGameStore((s) => {
    return typeof s.money === "number"
      ? s.money >= upgradeCost
      : (s.money as any).gte?.(upgradeCost) ?? false;
  });

  const inputDef = RAW_MATERIALS[def.inputMaterial];
  const outputDef = FINISHED_GOODS[def.outputGood];
  const cycleSec = Math.round(def.tickDurationMs / 1000);

  // ── Locked ──────────────────────────────────────────────────────────────
  if (!isUnlocked) {
    return (
      <Panel padding={12} style={s.mt10}>
        <View style={s.row}>
          {/*
            ⚠️ WAS `dim` SLOT + `slate` GLYPH. A `dim` mark inside a `dim`
            container almost traces its own outline — the exact reason the
            Daily Bonus calendar shipped with blank slabs for days 2–4. `slate`
            reads "not yet", the lock badge says why, and the mark stays legible.
          */}
          <Slot3D
            size={46}
            material="slate"
            icon={
              <Icon3D name="locked" size={21} material={glyphOn("slate")} />
            }
          />
          <View style={s.shrink}>
            <ValueSm size={14} numberOfLines={1}>
              {def.name}
            </ValueSm>
            <Caption size={11} numberOfLines={2}>
              Produces {outputDef?.name} every {cycleSec}s
            </Caption>
          </View>
          <Chip label={`LVL ${def.unlockLevel}`} material="slate" />
        </View>

        <Well style={s.mt10} contentStyle={s.noticeRow}>
          <WellIcon name="locked" size={13} />
          <Caption size={11} containerStyle={s.shrink} numberOfLines={2}>
            Unlocks at Tycoon Level {def.unlockLevel} — you are level{" "}
            {playerLevel}.
          </Caption>
        </Well>
      </Panel>
    );
  }

  // ── Unbuilt ─────────────────────────────────────────────────────────────
  if (!isOwned) {
    return (
      <Panel padding={14} headerTone={def.material} style={s.mt10}>
        <View style={s.row}>
          <Slot3D
            size={48}
            material={def.material}
            icon={
              <Icon3D
                name={def.glyph}
                size={23}
                material={glyphOn(def.material)}
              />
            }
          />
          <View style={s.shrink}>
            <ValueSm size={15} numberOfLines={1}>
              {def.name}
            </ValueSm>
            <Caption size={11} numberOfLines={2}>
              {def.desc}
            </Caption>
          </View>
        </View>

        <Well style={s.mt10} contentStyle={s.recipeContent}>
          <View style={s.recipeSide}>
            <Label size={9} ink="primary">
              INPUT
            </Label>
            <ValueSm size={12} numberOfLines={1}>
              {def.inputQtyPerTick}× {inputDef?.name}
            </ValueSm>
          </View>
          <WellIcon name="arrowRight" size={15} />
          <View style={s.recipeSideEnd}>
            <Label size={9} ink="primary">
              OUTPUT
            </Label>
            <ValueSm size={12} ink="good" numberOfLines={1}>
              {def.outputQtyPerTick}× {outputDef?.name}
            </ValueSm>
          </View>
        </Well>

        <Well style={s.mt8} contentStyle={s.statsRow}>
          <StatCell label="Cycle Time" value={`${cycleSec}s`} ink="warn" />
          <StatDivider />
          <StatCell
            label="Build Cost"
            value={fmt(def.baseCost)}
            ink={canAfford ? "money" : "muted"}
          />
          <StatDivider />
          <StatCell label="Routes" value={String(def.supportedRoutes.length)} />
        </Well>

        <Btn3D
          label={canAfford ? "Construct Facility" : "Not enough capital"}
          sublabel={canAfford ? fmt(def.baseCost) : `Need ${fmt(def.baseCost)}`}
          material={canAfford ? def.material : "dim"}
          size="md"
          fullWidth
          muted={!canAfford}
          glow={canAfford}
          haptic="success"
          style={s.mt10}
          onPress={() => {
            const ok = buyFacility(def.id);
            if (ok)
              toast.show({
                variant: "success",
                title: `${def.name} Constructed`,
                subtitle: "Ready for industrial production",
              });
            else
              toast.show({
                variant: "error",
                title: "Insufficient Funds",
                subtitle: `Need ${fmt(def.baseCost)}`,
              });
          }}
        />
      </Panel>
    );
  }

  // ── Operating ───────────────────────────────────────────────────────────
  const inputNeeded = def.inputQtyPerTick * level;
  const starved = inputStock < inputNeeded;
  const progress = isActive
    ? (facility?.progressMs || 0) / def.tickDurationMs
    : 0;
  const secsLeft = Math.max(
    0,
    Math.ceil((def.tickDurationMs - (facility?.progressMs || 0)) / 1000)
  );
  const routeMat = ROUTE_MATERIAL[currentRoute as OutputRoute];
  const exportValue =
    (outputDef?.baseExportValue ?? 50) * def.outputQtyPerTick * level;

  return (
    <Panel
      padding={14}
      headerTone={isActive ? def.material : "slate"}
      style={s.mt10}
    >
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D
            size={46}
            material={isActive ? def.material : "slate"}
            icon={
              <Icon3D
                name={def.glyph}
                size={23}
                material={glyphOn(isActive ? def.material : "slate")}
              />
            }
          />
          <View style={s.shrink}>
            <View style={s.titleRow}>
              <ValueSm size={15} numberOfLines={1} containerStyle={s.shrink}>
                {def.name}
              </ValueSm>
              <Chip label={`LVL ${level}`} material={def.material} />
            </View>
            {/*
              ⚠️ WAS "● Online" / "○ Standby" — literal bullet CHARACTERS,
              sized and coloured by whatever font the device shipped. That is
              precisely what this kit exists to stop, and status is a state,
              so it gets a state chip rather than a tinted caption.
            */}
            <View style={s.pillsRowTight}>
              <Chip
                label={isActive ? "ONLINE" : "STANDBY"}
                material={isActive ? "green" : "slate"}
              />
              {starved && isActive && <Chip label="STARVED" material="red" />}
            </View>
          </View>
        </View>

        <Btn3D
          label={isActive ? "Halt" : "Start"}
          material={isActive ? "red" : "green"}
          size="sm"
          haptic="tap"
          onPress={() => toggleFacility(def.id)}
        />
      </View>

      {/* Production cycle */}
      <View style={s.mt10}>
        <View style={s.rowBetween}>
          <Label size={10} ink="primary">
            PRODUCTION CYCLE · {cycleSec}s
          </Label>
          <ValueSm size={12} ink={isActive ? "primary" : "muted"}>
            {isActive ? `${secsLeft}s left` : "Idle"}
          </ValueSm>
        </View>
        <Bar3D
          value={progress}
          height={14}
          material={isActive ? (starved ? "red" : def.material) : "slate"}
          style={s.mt8}
        />
      </View>

      {/* Recipe with live stock */}
      <Well style={s.mt10} contentStyle={s.recipeContent}>
        <View style={s.recipeSide}>
          <Label size={9} ink="primary">
            INPUT / CYCLE
          </Label>
          <ValueSm size={12} numberOfLines={1}>
            {inputNeeded}× {inputDef?.name}
          </ValueSm>
          <Caption size={9} ink={starved ? "bad" : "good"}>
            Stock: {inputStock.toLocaleString()}
          </Caption>
        </View>
        <WellIcon name="arrowRight" size={15} />
        <View style={s.recipeSideEnd}>
          <Label size={9} ink="primary">
            OUTPUT / CYCLE
          </Label>
          <ValueSm size={12} ink="good" numberOfLines={1}>
            {def.outputQtyPerTick * level}× {outputDef?.name}
          </ValueSm>
          <Caption size={9} ink="muted">
            Stock: {outputStock.toLocaleString()}
          </Caption>
        </View>
      </Well>

      {starved && (
        <Well style={s.mt8} contentStyle={s.noticeRow}>
          <WellIcon name="warning" size={14} />
          <Caption
            size={11}
            ink="bad"
            containerStyle={s.shrink}
            numberOfLines={2}
          >
            Short {(inputNeeded - inputStock).toLocaleString()} {inputDef?.name}{" "}
            — restock from the warehouse above or the line stalls.
          </Caption>
        </Well>
      )}

      {/* Route picker */}
      <Label size={10} ink="primary" style={s.mt10}>
        SUPPLY ROUTING
      </Label>
      <View style={s.routeButtons}>
        {def.supportedRoutes.map((rt) => {
          const isSelected = currentRoute === rt;
          /*
            ⚠️ THE LABELS WERE "Domestic (+Synergy)" AND "Military (Supplies)"
            in a three-across row — roughly 105dp each at 360dp, so every one
            of them ellipsised and the parenthetical (the part carrying the
            meaning) was the first thing cut. The short name goes on the button;
            the explanation lives in the status band directly below, which only
            has to describe ONE route and therefore has room to do it properly.
          */
          return (
            <Btn3D
              key={rt}
              label={ROUTE_LABEL[rt]}
              material={isSelected ? ROUTE_MATERIAL[rt] : "slate"}
              size="sm"
              style={s.flex1}
              haptic="tap"
              onPress={() => setRoute(def.id, rt)}
            />
          );
        })}
      </View>

      {/*
        ⚠️ THIS BAND WAS HARD-CODED GREEN, WHATEVER THE ROUTE.
        `rgba(0,255,128,0.05)` face and `rgba(0,255,128,0.2)` border were
        literals, so an Export line and a Military line drew the identical
        green box, and both were invisible on the light skin. It takes the
        selected route's own material now, which means the picker button above
        and the band below cannot disagree.
      */}
      <Surface3D
        material={routeMat}
        radius={12}
        depth={3}
        stroke={2}
        contentStyle={s.routeBand}
      >
        <Icon3D
          name={ROUTE_GLYPH[currentRoute as OutputRoute]}
          size={22}
          material={glyphOn(routeMat)}
          flat
        />
        <View style={s.shrink}>
          <T3D variant="value" size={13} numberOfLines={1}>
            {ROUTE_TITLE[currentRoute as OutputRoute]}
          </T3D>
          <Caption size={11} numberOfLines={3}>
            {currentRoute === "domestic"
              ? def.domesticBuffDesc
              : currentRoute === "export"
              ? `Auto-sells output for +${fmt(exportValue)} per cycle`
              : "Converts output directly into military defense supplies"}
          </Caption>
        </View>
      </Surface3D>

      {/* Upgrade */}
      <Btn3D
        label={
          canAfford ? `Upgrade to Level ${level + 1}` : "Not enough capital"
        }
        // ⚠️ was `material="steel"` — the PANEL BODY material. Wearing the body
        // colour made the one action on this card the least distinguishable
        // thing on it; the notifications footer documents the same swap.
        sublabel={canAfford ? fmt(upgradeCost) : `Need ${fmt(upgradeCost)}`}
        material={canAfford ? "gold" : "dim"}
        size="md"
        fullWidth
        muted={!canAfford}
        glow={canAfford}
        haptic="success"
        style={s.mt10}
        onPress={() => {
          const ok = upgradeFacility(def.id);
          if (ok)
            toast.show({
              variant: "success",
              title: `${def.name} Upgraded`,
              subtitle: `Now operating at Level ${level + 1}`,
            });
          else
            toast.show({
              variant: "error",
              title: "Insufficient Funds",
              subtitle: `Need ${fmt(upgradeCost)}`,
            });
        }}
      />
    </Panel>
  );
});

// ── Main Screen View ──────────────────────────────────────────────────────────
export function IndustryContent() {
  const [activeTab, setActiveTab] = useState<"manufacturing" | "projects">(
    "manufacturing"
  );

  const tabs = [
    { key: "manufacturing", label: "Factories", glyph: "gear" as const },
    { key: "projects", label: "Mega-Projects", glyph: "empire" as const },
  ];

  return (
    <View style={s.flex1}>
      <View style={s.tabBarWrap}>
        <Tabs3D
          tabs={tabs}
          active={activeTab}
          onChange={(k) => setActiveTab(k as "manufacturing" | "projects")}
          material="orange"
        />
      </View>

      {activeTab === "manufacturing" ? (
        <ScrollView
          contentContainerStyle={s.content}
          showsVerticalScrollIndicator={false}
        >
          <WarehouseHub />

          <SectionHead
            title="Global Manufacturing Hub"
            glyph="gear"
            material="orange"
            meta={`${INDUSTRY_FACILITIES.length} sites`}
          />

          {/*
            ⚠️ THE THREE ROUTING RULES WERE A BULLET LIST INSIDE A CAPTION.
            They were `•`-prefixed lines in one 12px muted `Caption`, wrapping
            mid-sentence, with no visual link to the coloured buttons further
            down the screen that they describe. They are three legend rows now,
            each wearing the SAME material its route button wears — so the key
            and the control are learnable as one thing.
          */}
          <Panel padding={12}>
            <Caption size={11} numberOfLines={3}>
              Build industrial sites, feed them from the warehouse, then choose
              where every batch goes.
            </Caption>
            <View style={s.legendList}>
              {(["export", "domestic", "military"] as OutputRoute[]).map(
                (rt) => (
                  <Well key={rt} contentStyle={s.legendRow}>
                    <Slot3D
                      size={30}
                      material={ROUTE_MATERIAL[rt]}
                      icon={
                        <Icon3D
                          name={ROUTE_GLYPH[rt]}
                          size={15}
                          material={glyphOn(ROUTE_MATERIAL[rt])}
                          flat
                        />
                      }
                    />
                    <View style={s.shrink}>
                      <ValueSm size={12} ink={ROUTE_INK[rt]} numberOfLines={1}>
                        {ROUTE_LABEL[rt]}
                      </ValueSm>
                      <Caption size={10} numberOfLines={2}>
                        {rt === "export"
                          ? "Sells every batch automatically for passive income."
                          : rt === "domestic"
                          ? "Retains goods to unlock permanent empire-wide buffs."
                          : "Converts goods directly into military defense supplies."}
                      </Caption>
                    </View>
                  </Well>
                )
              )}
            </View>
          </Panel>

          {INDUSTRY_FACILITIES.map((def) => (
            <FacilityCard key={def.id} def={def} />
          ))}

          <View style={s.bottomPad} />
        </ScrollView>
      ) : (
        <MegaProjectsContent />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  tabBarWrap: { paddingHorizontal: 12, paddingBottom: 6, paddingTop: 4 },
  content: { paddingHorizontal: 12, paddingBottom: 32, gap: 8, paddingTop: 4 },
  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: "flex-end", gap: 2 },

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

  mt4: { marginTop: 4 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },

  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginTop: 14,
    marginBottom: 6,
  },

  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  statCol: { flex: 1, alignItems: "center", gap: 3, minWidth: 0 },
  statDivider: { width: 1.5, height: 32, borderRadius: 1 },

  resourceGrid: { flexDirection: "column", gap: 8 },
  resourceContent: { paddingVertical: 10, paddingHorizontal: 11, gap: 10 },
  buyRow: { flexDirection: "row", gap: 6 },

  finishedRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  // 46% + grow pins this to exactly two per row at 360dp and shares the
  // remainder — the trick the Daily Bonus grid uses for three.
  finishedPill: { flexBasis: "46%", flexGrow: 1 },
  finishedPillInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },

  recipeContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  recipeSide: { alignItems: "flex-start", gap: 2, flex: 1, minWidth: 0 },
  recipeSideEnd: { alignItems: "flex-end", gap: 2, flex: 1, minWidth: 0 },

  noticeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingVertical: 9,
    paddingHorizontal: 11,
  },

  routeButtons: { flexDirection: "row", gap: 6, marginTop: 6 },
  routeBand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginTop: 10,
  },

  legendList: { gap: 7, marginTop: 10 },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },

  chip: { paddingHorizontal: 8, paddingVertical: 3 },
  bottomPad: { height: 24 },
});
