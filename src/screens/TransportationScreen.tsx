import { ProjectUpgradeQuote } from '../components/ui3d/ProjectUpgradeQuote';
import { StatStrip, statCellStyle } from '../components/ui/StatStrip';
import React, { useState, useCallback, memo } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGameStore, REGION_CATALOG, OPERATION_CATALOG, PRESTIGE_UPGRADES } from '../store/gameStore';
import {
  FLEET_CATALOG, ROUTE_CATALOG, TRANSPORT_DRIVERS, TRANSPORT_UPGRADES, DEMAND_EVENTS,
  FLEET_SUB_UPGRADES, TRANSPORT_HUBS,
  calcFleetCost, fleetUpgradeCost, FleetCategory, CATEGORY_COLOR,
  fleetHourlyMaintenance, FLEET_MAINTENANCE_RATES,
} from '../data/transportation';
import { fleetCostDiscount, fleetUpgradeDurationMs, fleetUpgradeLabel, workshopCreditUsed } from '../data/fleetWork';
import { maxAffordableFuel, operatingFleetCount, routeCampaignQuote, routeRetentionFloor, routeIsOperational, type RouteCampaignStrategy } from '../data/transportOperations';
import { FleetWorkProgress, FleetWorkshopResult } from '../components/FleetWorkProgress';
import { AdRescueButton } from '../components/AdRescueButton';
import { fuelDeliveryQuote } from '../data/adBoosts';
import { useBannerPlacement } from '../hooks/useBannerPlacement';
import { FeatureGuide } from '../components/FeatureGuide';
import { ProgressiveTabs } from '../components/ProgressiveTabs';
import { TransportDistrict, type TransportManagementTab } from '../components/transport/TransportDistrict';
import { ShowcaseCard } from '../components/ui3d/ShowcaseCard';
import { useFacilityBack } from '../hooks/useFacilityBack';
import { ArrowLeft, Map } from 'lucide-react-native';
import type { OperationDef } from '../data/operations';
import { fmt, fmtTime } from '../theme/tokens';
import { Icons } from '../theme/icons';
import { haptics } from '../theme/haptics';
import { useToast, ConfirmDialog } from '../components/ui';
import { OperationsBrief } from '../components/EmpireOperations';
import { engagementFleetBusy } from '../data/empireEngagement';
import { ControlNetworkBrief } from '../components/ControlNetwork';
import { ActionCue } from '../components/ActionCue';
import {
  Header3D, Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D, Modal3D, Icon3D, IconBtn3D, Divider3D,
  FleetVehicleArt,
  T3D, Value, ValueSm, Body, Caption, Label,
  materialForColor, inkOnDark, glyphOn, useSurface, INK_MATERIAL,
  type MaterialName, type InkRole,
} from '../components/ui3d';
import { useScreenNow } from '../context/ClockContext';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


// ─── Constants ────────────────────────────────────────────────────────────────
const TRANSPORT_ACCENT: MaterialName = 'teal';

type SubTab = 'overview' | 'fleet' | 'routes' | 'drivers' | 'upgrades' | 'regions' | 'hubs';
const SUB_TABS = [
  { key: 'overview', label: 'Overview', glyph: 'trending' as const },
  { key: 'fleet',    label: 'Fleet',    glyph: 'truck'    as const },
  { key: 'routes',   label: 'Routes',   glyph: 'pin'      as const },
  { key: 'drivers',  label: 'Drivers',  glyph: 'user'     as const },
  { key: 'upgrades', label: 'Upgrades', glyph: 'upgrade'  as const },
  { key: 'regions',  label: 'Regions',  glyph: 'globe'    as const },
  { key: 'hubs',     label: 'Hubs',     glyph: 'factory'  as const },
];

const UPG_LEVEL_NAMES = ['Base', 'Standard', 'Premium', 'Elite'];

const EFFECT_LABEL: Record<string, string> = {
  global_income: 'Fleet Income',
  route_bonus:   'Route Bonus',
  driver_bonus:  'Driver Boost',
  smug_mult:     'Smuggling',
  energy_regen:  'Energy',
};
const EFFECT_MATERIAL: Record<string, MaterialName> = {
  global_income: 'green',
  route_bonus:   'purple',
  driver_bonus:  'gold',
  smug_mult:     'red',
  energy_regen:  'blue',
};

function eta(cost: number, money: number, ips: number): string | null {
  if (money >= cost || ips <= 0) return null;
  return fmtTime((cost - money) / ips * 1000);
}

function fmtDuration(ms: number) {
  const sec = Math.ceil(ms / 1000);
  if (sec <= 0)   return '0s';
  if (sec < 60)   return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}

function fmtGallons(n: number): string {
  if (n >= 1_000_000) return `${Number((n / 1_000_000).toFixed(1))}M Gal`;
  return n >= 1_000 ? `${Number((n / 1_000).toFixed(1))}K Gal` : `${n} Gal`;
}

function useCountdown(targetMs: number) {
  const now = useScreenNow();
  return Math.max(0, targetMs - now);
}

// ─── Shared presentation ──────────────────────────────────────────────────────

/** A recessed KPI cell. */
function Cell({ value, label, ink = 'primary', icon }: { value: string; label: string; ink?: InkRole; icon?: React.ReactNode }) {
  return (
    <View style={statCellStyle}>
      {icon && <View style={{marginBottom: 4}}>{icon}</View>}
      <Value localize size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label localize size={9} align="center" numberOfLines={1}>{label}</Label>
    </View>
  );
}

/** Small material-tinted status chip. */
function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D localize variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

/**
 * ⚠️ BOTH OF THESE WERE BITMAP ICONS, AND BOTH OVERFLOWED THEIR OWN BOX.
 *
 * `Icons.clock` / `Icons.locked` come from `createImageGameIcon`, which renders
 * an <Image> at `size * 2.4` inside a `size x size` View with no
 * `overflow: hidden` — so `size={13}` painted a 31px graphic in a 13px slot,
 * spilling ~9px on every side and colliding with the caption beside it. That is
 * the same defect the onboarding hero marks and the Espionage eyes carried.
 * It also silently ignored `color`, so the tints below were doing nothing.
 *
 * ⚠️ AND THE TINT WAS DARK-MODE-ONLY. `inkOnDark.*` is the ink for a DARK
 * surface, but LockChip/EtaChip also render inside <Panel> on the Routes tab,
 * which follows the theme — so on the shipping LIGHT skin they were painting
 * light-surface text in dark-surface colours. Deriving from the live surface is
 * what makes one component correct in both themes:
 *   · neutral mark  -> `glyphOn(surface)`, which flips paper/steel by tone
 *   · semantic mark -> INK_MATERIAL, so the glyph agrees with its caption
 */
function EtaChip({ label }: { label: string }) {
  return (
    <View style={s.etaRow}>
      <Icon3D name="clock" size={13} material={INK_MATERIAL.warn} flat />
      <Caption localize size={11} ink="warn">{label}</Caption>
    </View>
  );
}

function LockChip({ label }: { label: string }) {
  const surface = useSurface();
  return (
    <View style={s.etaRow}>
      <Icon3D name="locked" size={13} material={glyphOn(surface)} flat />
      <Caption localize size={11}>{label}</Caption>
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// OVERVIEW TAB
// ═══════════════════════════════════════════════════════════════════════════════
function DemandEventBanner({ activeDemandEvent }: { activeDemandEvent: any }) {
  const now = useScreenNow();
  if (!activeDemandEvent || activeDemandEvent.expiresAt <= now) return null;
  const demandDef = DEMAND_EVENTS.find(e => e.id === activeDemandEvent.eventId);
  if (!demandDef) return null;
  const tone = demandDef.mult >= 1 ? 'green' : 'red';
  return (
    <Panel padding={12} headerTone={tone}
      title={`${demandDef.name} ×${demandDef.mult}`}
      titleIcon={<Icon3D name="trending" size={17} material={glyphOn(tone)} flat />}>
      <Caption localize size={12}><GameLocalizedMessage message={"{{v1}} Affects: {{v2}}"} values={{v1: (demandDef.description), v2: (demandDef.category === 'all' ? 'all fleets' : demandDef.category)}} translateValues={["v1"]} /></Caption>
      <Caption localize size={11} ink="warn" style={s.mt4}><GameLocalizedMessage message={"Ends in {{v1}}"} values={{v1: (fmtDuration(activeDemandEvent.expiresAt - now))}} /></Caption>
    </Panel>
  );
}

const OverviewTab = memo(function OverviewTab({ onNavigate }: { onNavigate: (tab: SubTab) => void }) {
  const toast = useToast();
  const ownedFleets           = useGameStore(s => s.ownedFleets);
  const activeRoutes          = useGameStore(s => s.activeRoutes);
  const hiredTransportDrivers = useGameStore(s => s.hiredTransportDrivers);
  const activeSmugRoutes      = useGameStore(s => s.activeSmugRoutes);
  const activeDemandEvent     = useGameStore(s => s.activeDemandEvent);
  const totalTransportEarned  = useGameStore(s => s.totalTransportEarned);
  const fuelReserve           = useGameStore(s => s.fuelReserve);
  const fuelCapacity          = useGameStore(s => s.fuelCapacity);
  const currentFuelPrice      = useGameStore(s => s.currentFuelPrice);
  const buyFuel               = useGameStore(s => s.buyFuel);
  const fuelMax               = useGameStore(s => maxAffordableFuel(s));
  const upgradeFuelCapacity   = useGameStore(s => s.upgradeFuelCapacity);
  const transportIncomePerSec = useGameStore(s => s.transportIncomePerSec);
  const operatingUnits = useGameStore(s => FLEET_CATALOG.reduce((sum, fleet) => sum + operatingFleetCount(s, fleet.id), 0));

  const fleets     = ownedFleets           ?? {};
  const routes     = activeRoutes          ?? [];
  const drivers    = hiredTransportDrivers ?? [];
  const smugRoutes = activeSmugRoutes      ?? [];
  const ips        = transportIncomePerSec();
  const totalUnits = Object.values(fleets).reduce((sum: number, e: any) => sum + (e?.count ?? 0), 0);
  const weeklyCost = drivers.reduce((sum, did) => sum + (TRANSPORT_DRIVERS.find(d => d.id === did)?.weeklySalary ?? 0), 0);
  const nextAction = totalUnits === 0
    ? { title: 'No vehicles in service', detail: 'Acquire a fleet to start earning from transport.', action: 'Browse fleet', glyph: 'truck' as const, material: 'blue' as const, tab: 'fleet' as const }
    : routes.length === 0
    ? { title: 'Expand your network', detail: 'Routes multiply fleet revenue and unlock new opportunities.', action: 'Open routes', glyph: 'pin' as const, material: 'teal' as const, tab: 'routes' as const }
    : drivers.length === 0
    ? { title: 'Your network needs drivers', detail: 'Hire specialists to improve transport performance.', action: 'Hire drivers', glyph: 'user' as const, material: 'gold' as const, tab: 'drivers' as const }
    : null;
  const fuelRoom = Math.max(0, Math.floor(fuelCapacity - fuelReserve));
  const fuel10 = Math.min(10_000, fuelRoom);
  const fuel50 = Math.min(50_000, fuelRoom);
  const purchaseFuel = (gallons: number | 'max') => {
    if (gallons !== 'max' && gallons <= 0) return;
    useGameStore.getState().tickTransport();
    const before = useGameStore.getState();
    if (buyFuel(gallons)) {
      const after = useGameStore.getState();
      const delivered = after.fuelReserve - before.fuelReserve;
      const paid = before.money.subtract(after.money).toNumber();
      toast.show({ variant: 'success', title: `${delivered.toLocaleString()} gallons delivered`,
        subtitle: `-${fmt(paid)}` });
    } else {
      toast.show({ variant: 'error', title: 'Fuel order declined',
        subtitle: before.fuelReserve >= before.fuelCapacity ? 'Storage is full' : 'Not enough cash at the current price' });
    }
  };

  // Compute raw (pre-global-multiplier) income per category, then scale by
  // the ratio ips/rawTotal so category bars sum to the actual multiplied IPS.
  const catRaw: Record<FleetCategory, number> = { road: 0, rail: 0, sea: 0, air: 0 };
  for (const [id, entry] of Object.entries(fleets)) {
    const e   = entry as any;
    const def = FLEET_CATALOG.find(f => f.id === id);
    if (!def || !e || e.count < 1) continue;
    catRaw[def.category] += def.baseIncome * e.count * (def.upgradeMultipliers[e.level ?? 0] ?? 1);
  }
  const rawTotal = (catRaw.road + catRaw.rail + catRaw.sea + catRaw.air) || 1;
  const scale    = ips / rawTotal;
  const catIPS: Record<FleetCategory, number> = {
    road: catRaw.road * scale,
    rail: catRaw.rail * scale,
    sea:  catRaw.sea  * scale,
    air:  catRaw.air  * scale,
  };

  let totalFleetMaintPerHour = 0;
  for (const [id, entry] of Object.entries(fleets)) {
    const e = entry as any;
    const def = FLEET_CATALOG.find(f => f.id === id);
    if (!def || !e || e.count < 1) continue;
    totalFleetMaintPerHour += fleetHourlyMaintenance(def, e.count, e.level ?? 0);
  }

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <DemandEventBanner activeDemandEvent={activeDemandEvent} />
      {nextAction && <ActionCue eyebrow="Next move" title={nextAction.title}
        detail={nextAction.detail} action={nextAction.action} glyph={nextAction.glyph}
        material={nextAction.material} onPress={() => onNavigate(nextAction.tab)} />}

      <StatStrip>
        <Cell icon={<Icon3D name="trending" size={18} material={INK_MATERIAL.good} flat />} value={fmt(ips)} label="Income/sec" ink="good" />
        <Cell icon={<Icon3D name="truck" size={18} material="steel" flat />} value={String(totalUnits)} label="Fleet Units" />
        <Cell icon={<Icon3D name="globe" size={18} material="steel" flat />} value={String(routes.length)} label="Routes" />
      </StatStrip>

      <Panel padding={16} headerTone="gold" style={{ marginBottom: 12 }}>
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <Label localize size={11}>LIFETIME LOGISTICS REVENUE</Label>
            <T3D variant="hero" size={28} ink="money" numberOfLines={1} adjustsFontSizeToFit>{fmt(totalTransportEarned ?? 0)}</T3D>
          </View>
          <Slot3D size={48} material="gold" icon={<Icon3D name="trophy" size={24} material={glyphOn('gold')} />} />
        </View>
        {(weeklyCost > 0 || totalFleetMaintPerHour > 0) && (
          <Well style={{ marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', gap: 12 }}>
            {weeklyCost > 0 && (
              <View style={{ flex: 1 }}>
                <Label localize size={9}>Driver Payroll</Label>
                <ValueSm localize size={12} ink="bad"><GameLocalizedMessage message={"-{{v1}}/min"} values={{v1: (fmt(weeklyCost))}} /></ValueSm>
              </View>
            )}
            {totalFleetMaintPerHour > 0 && (
              <View style={{ flex: 1 }}>
                <Label localize size={9}>Maintenance</Label>
                <ValueSm localize size={12} ink="bad"><GameLocalizedMessage message={"-{{v1}}/hr"} values={{v1: (fmt(totalFleetMaintPerHour))}} /></ValueSm>
              </View>
            )}
          </Well>
        )}
      </Panel>

      
      <T3D localize variant="heading" size={15} style={s.sectionHead}>Global Fuel Market</T3D>
      <Panel padding={12} style={{ marginBottom: 16 }}>
        <View style={s.rowBetween}>
          <Label localize>Current Price</Label>
          <ValueSm localize size={15} ink="money"><GameLocalizedMessage message={"${{v1}} / Gal"} values={{v1: (currentFuelPrice.toFixed(2))}} /></ValueSm>
        </View>
        <Caption localize size={11} style={{ marginBottom: 12 }}>Prices fluctuate randomly. Time your purchases to save money!</Caption>
        
        <Well style={{ marginBottom: 16, paddingVertical: 12, paddingHorizontal: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Icon3D name="truck" size={16} material="gold" flat />
              <Label localize size={11}>Fuel Reserve</Label>
            </View>
            <ValueSm localize size={13} ink={fuelReserve > 0 ? "good" : "bad"} numberOfLines={1} adjustsFontSizeToFit><GameLocalizedMessage message={"{{v1}} / {{v2}} Gal"} values={{v1: (Math.floor(fuelReserve).toLocaleString()), v2: (fuelCapacity.toLocaleString())}} /></ValueSm>
          </View>
          <Bar3D value={fuelCapacity > 0 ? fuelReserve / fuelCapacity : 0} material={fuelReserve < fuelCapacity * 0.2 ? 'red' : 'green'} height={10} style={{ marginVertical: 10 }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Label localize size={10}>Consumption</Label>
            <ValueSm localize size={12} ink={fuelReserve > 0 ? "warn" : "bad"}><GameLocalizedMessage message={"-{{v1}} Gal/sec"} values={{v1: (fuelReserve > 0 ? operatingUnits : 0)}} /></ValueSm>
          </View>
        </Well>
        {fuelRoom > 0 ? (
          <View style={s.fuelActions}>
            <Btn3D label={`Buy ${fmtGallons(fuel10)}`} sublabel={fmt(Math.ceil(fuel10 * currentFuelPrice))}
              material="blue" size="sm" style={s.flex1} haptic="none"
              onPress={() => purchaseFuel(fuel10)} />
            {fuelRoom > 10_000 && <Btn3D label={`Buy ${fmtGallons(fuel50)}`} sublabel={fmt(Math.ceil(fuel50 * currentFuelPrice))}
              material="purple" size="sm" style={s.flex1} haptic="none"
              onPress={() => purchaseFuel(fuel50)} />}
          </View>
        ) : <Caption localize size={11} ink="good">Storage is full. Your fleet is ready to operate.</Caption>}
        <Btn3D label="Buy max" sublabel={fuelMax > 0 ? `${fmtGallons(fuelMax)} / ${fmt(Math.ceil(fuelMax * currentFuelPrice))}` : fuelRoom <= 0 ? 'Storage full' : 'Not enough cash'}
          material="teal" size="sm" fullWidth style={s.mt8} haptic="none"
          disabled={fuelMax <= 0} onPress={() => purchaseFuel('max')} />
        <Btn3D label="Expand fuel storage" sublabel={fuelCapacity > Math.floor(Number.MAX_SAFE_INTEGER / 2) ? 'Max capacity' : fmt(fuelCapacity)} material="gold"
          size="sm" fullWidth style={s.mt8} haptic="none"
          disabled={fuelCapacity > Math.floor(Number.MAX_SAFE_INTEGER / 2)} onPress={() => {
            if (upgradeFuelCapacity()) {
              toast.show({ variant: 'success', title: 'Fuel storage doubled', subtitle: `${fmtGallons(fuelCapacity * 2)} capacity` });
            } else toast.show({ variant: 'error', title: 'Cannot expand storage', subtitle: `Need ${fmt(fuelCapacity)}` });
          }} />
        {operatingUnits > 0 && <AdRescueButton boost="fuelDelivery" label="Emergency fuel delivery"
          context={{ fuelGallons: fuelDeliveryQuote(operatingUnits, fuelRoom) }}
          sublabel={`Up to ${fuelDeliveryQuote(operatingUnits, fuelRoom).toLocaleString()} gallons`} material="teal" size="sm"
          canRun={fuelRoom > 0 && fuelReserve <= fuelCapacity * 0.2}
          blockedLabel="Available below 20% fuel" />}
      </Panel>

        <T3D localize variant="heading" size={15} style={s.sectionHead}>Fleet Breakdown</T3D>
      <StatStrip>
          {(['road', 'rail', 'sea', 'air'] as FleetCategory[]).map(cat => {
            const iconMap = { road: 'truck', rail: 'train', sea: 'ship', air: 'plane' } as const;
            const nameMap = { road: 'Road', rail: 'Rail', sea: 'Sea', air: 'Air' } as const;
            return (
              <Cell key={cat} icon={<Icon3D name={iconMap[cat]} size={16} material="steel" flat />}
                value={`${fmt(catIPS[cat])}/s`} label={nameMap[cat]} ink="good" />
            );
          })}
        </StatStrip>

      {smugRoutes.length > 0 && (
        <>
          <T3D localize variant="heading" size={15} ink="bad" style={s.sectionHead}>Smuggling Active</T3D>
          {smugRoutes.map(rid => {
            const def = ROUTE_CATALOG.find(r => r.id === rid);
            if (!def) return null;
            return (
              <Panel key={rid} padding={12} headerTone="red" title={def.name} titleIcon={<Icons.heat size={17} color="#FFFFFF" />}>
                <Caption localize size={12}><GameLocalizedMessage message={"+{{v1}}/s dirty money — raises heat while active"} values={{v1: (fmt(def.smugDirtyPerSec))}} /></Caption>
              </Panel>
            );
          })}
        </>
      )}

      {drivers.length > 0 && (
        <>
          <T3D localize variant="heading" size={15} style={s.sectionHead}>Drivers on Duty</T3D>
          <Panel flush>
            {drivers.map((did, i) => {
              const d = TRANSPORT_DRIVERS.find(x => x.id === did);
              if (!d) return null;
              const material = materialForColor(CATEGORY_COLOR[d.specialty], 'blue');
              return (
                <Panel.Row key={did} first={i === 0}>
                  <View style={s.row}>
                    <Slot3D size={38} material={material} icon={<Icon3D name={d.glyph} size={18} material={glyphOn(material)} flat />} />
                    <View style={s.shrink}>
                      <ValueSm localize size={14}>{d.name}</ValueSm>
                      <Caption localize size={11}><GameLocalizedMessage message={"+{{v1}}% {{v2}} income"} values={{v1: (Math.round((d.incomeMult - 1) * 100)), v2: (d.specialty)}} /></Caption>
                    </View>
                  </View>
                </Panel.Row>
              );
            })}
          </Panel>
        </>
      )}

      {totalUnits === 0 && (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D size={64} material={TRANSPORT_ACCENT} icon={<Icons.truck size={30} color="#FFFFFF" />} />
            <T3D localize variant="title" size={18} align="center">No Fleet Yet</T3D>
            <Caption localize size={13} align="center">Head to the Fleet tab to buy your first vehicle and start earning logistics income.</Caption>
          </View>
        </Panel>
      )}

      <OperationsBrief section="deliveries" />
      <ControlNetworkBrief initialSection="convoys" compact />
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ─── Category filter bar ─────────────────────────────────────────────────────
/*
 * ⚠️ No icon per segment, and no `dim` — two of the kit's own rules were
 * broken here at once.
 *
 * It shipped with raw EMOJI (🌐 🛣️ 🚆 🌊 ✈️) sized, weighted and coloured by
 * whatever emoji font the device happened to ship, which is precisely what
 * `Icon3D` exists to stop. The fix is not to swap in five glyphs: this is a
 * FILTER bar, and `Tabs3D`'s rule says filter bars get no marks — the segments
 * are one set being narrowed, every label is already a single word, and a
 * glyph per segment buys an `<Svg>` each to repeat what the word said.
 *
 * The idle segments were also `dim`, which `skin.ts` defines as "locked /
 * unaffordable" — so four perfectly pressable filters read as disabled. Same
 * misuse the action-button rule, the avatar picker and the Season ladder all
 * document. Idle is `slate`; the accent plus the lift carries the selection.
 */
const CAT_KEYS = ['all', 'road', 'rail', 'sea', 'air'] as const;
type CatKey = typeof CAT_KEYS[number];

function CategoryFilterBar({
  active, onChange, ownedFleets,
}: { active: CatKey; onChange: (k: CatKey) => void; ownedFleets: Record<string, any> }) {
  const unitsByCategory: Record<string, number> = {};
  for (const [id, entry] of Object.entries(ownedFleets)) {
    const def = FLEET_CATALOG.find(f => f.id === id);
    if (!def || !(entry as any)?.count) continue;
    unitsByCategory[def.category] = (unitsByCategory[def.category] ?? 0) + (entry as any).count;
  }
  const totalUnits = Object.values(unitsByCategory).reduce((sum: number, v) => sum + v, 0);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filterRow} style={s.filterWrap}>
      {CAT_KEYS.map(key => {
        const isActive = key === active;
        const material: MaterialName = key === 'all' ? TRANSPORT_ACCENT : materialForColor(CATEGORY_COLOR[key as FleetCategory], 'blue');
        const label    = key === 'all' ? 'All' : key.charAt(0).toUpperCase() + key.slice(1);
        const count    = key === 'all' ? totalUnits : (unitsByCategory[key] ?? 0);

        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={label}
          >
            <Surface3D
              material={isActive ? material : 'slate'}
              radius={999}
              depth={isActive ? 3 : 1}
              stroke={1.5}
              grow={false}
              contentStyle={s.filterPill}
            >
              <T3D localize variant="buttonSm" size={12}>{label}</T3D>
              {count > 0 && <Chip label={String(count)} material={isActive ? 'gold' : 'slate'} />}
            </Surface3D>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// FLEET DETAIL MODAL
// ═══════════════════════════════════════════════════════════════════════════════
function fleetWorkFeedback(fleetId: string, started: boolean, toast: ReturnType<typeof useToast>) {
  const state = useGameStore.getState();
  const job = state.fleetUpgradeJobs[fleetId];
  if (started && job) {
    toast.show({ variant: 'success', title: 'Fleet refit booked',
      subtitle: `${fleetUpgradeLabel(job)} · ${fmtDuration(job.completesAt - job.startedAt)}` });
  } else if (job) {
    toast.show({ variant: 'warning', title: 'Workshop already busy', subtitle: 'This fleet has a refit in progress' });
  } else if (state.seizedFleets.includes(fleetId)) {
    toast.show({ variant: 'warning', title: 'Fleet seized', subtitle: 'Recover the fleet before booking a refit' });
  } else if (engagementFleetBusy(state, fleetId)) {
    toast.show({ variant: 'warning', title: 'Fleet committed', subtitle: 'Finish its shipment, convoy or venue activity before a refit' });
  } else {
    toast.show({ variant: 'error', title: 'Refit not booked', subtitle: 'Check your cash and fleet availability' });
  }
}

function FleetDetailModal({ fleetId, onClose }: { fleetId: string | null; onClose: () => void }) {
  const moneyD     = useGameStore(s => s.money);
  const ownedFleets = useGameStore(s => s.ownedFleets);
  const buyFleet    = useGameStore(s => s.buyFleet);
  const upgradeFleet = useGameStore(s => s.upgradeFleet);
  const money = moneyD.toNumber();
  const fleetSubUpgrades   = useGameStore(s => s.fleetSubUpgrades ?? {});
  const buyFleetSubUpgrade = useGameStore(s => s.buyFleetSubUpgrade);
  const work = useGameStore(s => s.fleetUpgradeJobs[fleetId ?? '']);
  const committed = useGameStore(s => !!fleetId && engagementFleetBusy(s, fleetId));
  const isSeized = useGameStore(s => !!fleetId && s.seizedFleets.includes(fleetId));
  const regionCount = useGameStore(s => s.unlockedRegions.length);
  const discount = useGameStore(s => fleetCostDiscount(s.hiredAdvisors, s.completedResearch, s.activeBoosts));
  const toast = useToast();

  const workshopCredit = useGameStore(s => s.workshopRushCreditMs);
  const fleet = FLEET_CATALOG.find(f => f.id === fleetId);
  const entry = (ownedFleets ?? {})[fleetId ?? ''] as { count: number; level: number } | undefined;
  const owned = entry?.count ?? 0;
  const level = entry?.level ?? 0;
  const isOwned = owned > 0;

  if (!fleet || !fleetId) return null;

  const material   = materialForColor(CATEGORY_COLOR[fleet.category], 'blue');
  const buyCost    = calcFleetCost(fleet, owned) * (1 - discount);
  const locked = regionCount < fleet.requiresRegions;
  const canAfford  = !locked && money >= buyCost;
  const incPerUnit = fleet.baseIncome * (fleet.upgradeMultipliers[level] ?? 1);
  // Must match transportationSlice's cost exactly, or the button shows a price
  // the purchase then refuses. Both go through the same helper for that reason.
  const upgCost    = level < fleet.maxLevel ? fleetUpgradeCost(fleet, level, owned) * (1 - discount) : 0;
  const canUpgrade = isOwned && !work && !committed && !isSeized && level < fleet.maxLevel && money >= upgCost;
  const nominalDuration = fleetUpgradeDurationMs(fleet, level, owned);
  const upgradeDuration = nominalDuration - workshopCreditUsed(nominalDuration, workshopCredit);
  const purchased  = fleetSubUpgrades[fleetId] ?? [];
  const subMult    = purchased.reduce((m, uid) => {
    const su = FLEET_SUB_UPGRADES.find(x => x.id === uid);
    return su ? m * su.incomeMult : m;
  }, 1);
  const totalInc = incPerUnit * owned * subMult;
  const subs     = FLEET_SUB_UPGRADES.filter(u => u.fleetId === fleetId);
  const levelPct = fleet.maxLevel > 0 ? level / fleet.maxLevel : 0;
  const hourlyMaint = isOwned ? fleetHourlyMaintenance(fleet, owned, level) : 0;
  const maintRate   = FLEET_MAINTENANCE_RATES[fleet.category];
  const nextGross = fleet.baseIncome * (fleet.upgradeMultipliers[level + 1] ?? fleet.upgradeMultipliers[level]) * owned * subMult;
  const addedMaintenance = fleetHourlyMaintenance(fleet, owned, level + 1) - hourlyMaint;
  const upgradeGain = nextGross - totalInc - addedMaintenance / 3600;

  return (
    <Modal3D
      visible={!!fleetId}
      onClose={onClose}
      title={fleet.name}
      titleIcon={<Icon3D name={(fleet.glyph || 'truck') as any} size={20} material="paper" flat />}
      headerTone={material}
      scrollable
      maxWidth={440}
    >
      <ShowcaseCard compact title={fleet.name} subtitle={fleet.description} testID="fleet-detail-card"
        art={<FleetVehicleArt fleetId={fleet.id} size={104} category={fleet.category} material={material}/>} />
      <View style={s.shrink}>
          <View style={s.pillsRow}>
            {isOwned && <Chip label={`×${owned} owned`} material={material} />}
            {isOwned && <Chip label={UPG_LEVEL_NAMES[level]} material={material} />}
            {purchased.length > 0 && <Chip label={`+${purchased.length} upgrades`} material="gold" />}
            {fleet.smug && <Chip label="Smuggling Ready" material="red" />}
          </View>
      </View>

      <Well contentStyle={s.incomeWell}>
        <Label localize size={9}>Income / s</Label>
        <T3D variant="hero" size={24} ink="good" numberOfLines={1} adjustsFontSizeToFit>
          {isOwned ? fmt(totalInc) : fmt(incPerUnit)}
        </T3D>
        {isOwned && subMult > 1 && <Caption localize size={11}><GameLocalizedMessage message={"×{{v1}} from upgrades"} values={{v1: (subMult.toFixed(2))}} /></Caption>}
      </Well>

      {isOwned && hourlyMaint > 0 && (
        <Well contentStyle={s.statsRow}>
          <View style={s.statCol}>
            <Label localize size={9}>Maintenance / hr</Label>
            <Value localize size={15} ink="bad"><GameLocalizedMessage message={"-{{v1}}/hr"} values={{v1: (fmt(hourlyMaint))}} /></Value>
          </View>
          <Divider3D />
          <View style={s.statCol}>
            <Label localize size={9}>Operating Rate</Label>
            <ValueSm size={14} ink="warn">{Math.round(maintRate * 100)}%</ValueSm>
          </View>
        </Well>
      )}

      {isOwned && (
        <View>
          <View style={s.rowBetween}>
            <Label localize>Fleet Level</Label>
            <ValueSm size={12} ink={level >= fleet.maxLevel ? 'money' : 'primary'}>
              {UPG_LEVEL_NAMES[level]} {level}/{fleet.maxLevel}
            </ValueSm>
          </View>
          <Bar3D value={levelPct} material={material} height={16} style={s.mt8} />
          {level < fleet.maxLevel && (
            <Caption localize size={11} style={s.mt4}><GameLocalizedMessage message={"Next: {{v1}} — ×{{v2}} income"} values={{v1: (UPG_LEVEL_NAMES[level + 1]), v2: (fleet.upgradeMultipliers[level + 1])}} /></Caption>
          )}
        </View>
      )}

      <FleetWorkProgress fleetId={fleetId} />
      {locked && <Caption localize size={12} ink="warn">Unlock additional regions</Caption>}

      <Btn3D
        label={isOwned ? 'Buy Another Unit' : 'Acquire Fleet'}
        sublabel={`${fmt(buyCost)} · +${fmt(incPerUnit)}/s`}
        material={material}
        size="md"
        fullWidth
        muted={!canAfford}
        disabled={locked}
        glow={canAfford}
        haptic="success"
        onPress={() => {
          const ok = buyFleet(fleet.id);
          if (!ok) toast.show({ variant: 'error', title: 'Not enough money' });
        }}
      />

      {isOwned && level < fleet.maxLevel && <>
        {!work && !isSeized && !committed && <ProjectUpgradeQuote title="Fleet refit" cost={upgCost} duration={upgradeDuration}
          gain={upgradeGain} shortage={Math.max(0, upgCost - money)} />}
        <Btn3D
          label={isSeized ? 'Fleet seized' : committed ? 'Fleet Committed' : work ? 'Workshop Busy' : `Upgrade to ${UPG_LEVEL_NAMES[level + 1]}`}
          sublabel={work ? 'Refit in progress' : `${fmt(upgCost)} · ${fmtDuration(upgradeDuration)} · ×${fleet.upgradeMultipliers[level + 1]}`}
          material="gold"
          size="md"
          fullWidth
          muted={!canUpgrade}
          disabled={!canUpgrade}
          haptic="success"
          onPress={() => {
            const ok = upgradeFleet(fleet.id);
            fleetWorkFeedback(fleet.id, ok, toast);
          }}
        />
      </>}

      {subs.length > 0 && (
        <>
          <View style={s.sectionRow}>
            <T3D localize variant="heading" size={14} containerStyle={s.shrink}>Fleet Upgrades</T3D>
            <Chip label={`${purchased.length}/${subs.length}`} material={material} />
            {purchased.length >= subs.length && <Chip label="Maxed" material="gold" />}
          </View>

          {!isOwned ? (
            <Well contentStyle={s.lockWell}>
              <Icon3D name="locked" size={14} material="slate" flat />
              <Caption localize size={12} align="center" containerStyle={s.shrink}>
                Acquire this fleet to unlock upgrades
              </Caption>
            </Well>
          ) : subs.map(sub => {
            const isActive = purchased.includes(sub.id);
            const isInstalling = work?.kind === 'equipment' && work.upgradeId === sub.id;
            const canBuy   = !isActive && !work && !isSeized && money >= sub.cost;
            const installDuration = fleetUpgradeDurationMs(fleet, level, owned, 'equipment');
            const pct      = Math.round((sub.incomeMult - 1) * 100);
            return (
              <Panel key={sub.id} padding={10} style={s.subCard}>
                <View style={s.row}>
                  {/*
                    An unbought upgrade carries its own category material, never
                    `dim`, and gets no padlock — the fleet is already owned, so
                    every row here is purchasable the moment you can afford it.
                    Same rule the hero roster documents: `dim` + a lock reads
                    "you cannot have this", which is false. The Buy button
                    already carries affordability via `muted`.
                  */}
                  <Slot3D size={38} material={material}
                    icon={<Icon3D name={(sub.glyph || 'wrench') as any} size={18} material="paper" flat />} />
                  <View style={s.shrink}>
                    <ValueSm localize size={13} ink={isActive ? 'good' : 'primary'}>{sub.name}</ValueSm>
                    <Caption localize size={11} numberOfLines={2}>{sub.description}</Caption>
                    <ValueSm localize size={11} ink="good"><GameLocalizedMessage message={"+{{v1}}% income{{v2}}"} values={{v1: (pct), v2: (isActive ? '' : ` · ${fmtDuration(installDuration)}`)}} /></ValueSm>
                  </View>
                  <Btn3D
                    // "✓ / Owned" printed the same fact twice, and the tick was
                    // a bare character in a kit that draws its own marks.
                    label={isActive ? 'Installed' : isInstalling ? 'Fitting...' : 'Install'}
                    sublabel={isActive ? undefined : work ? isInstalling ? 'Cost paid' : 'Workshop busy' : fmt(sub.cost)}
                    material={isActive ? 'green' : 'blue'}
                    size="xs"
                    muted={!isActive && !canBuy}
                    disabled={isActive || !!work || isSeized || committed}
                    haptic="success"
                    onPress={() => {
                      const ok = buyFleetSubUpgrade(fleetId, sub.id);
                      fleetWorkFeedback(fleetId, ok, toast);
                    }}
                  />
                </View>
              </Panel>
            );
          })}
        </>
      )}
    </Modal3D>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// FLEET CARD (MEMOIZED)
// ═══════════════════════════════════════════════════════════════════════════════
interface FleetCardProps {
  fleet: (typeof FLEET_CATALOG)[number];
  entry?: { count: number; level: number };
  material: MaterialName;
  buyCost: number;
  upgradeCost: number;
  locked: boolean;
  incPerUnit: number;
  purchasedCount: number;
  subsCount: number;
  actualInc: number;
  isSeized?: boolean;
  onSelect: (id: string) => void;
  onBuy: (id: string) => void;
  onUpgrade: (id: string) => void;
  onReplace?: () => void;
}

const FleetCard = memo(function FleetCard({
  fleet,
  entry,
  material,
  buyCost,
  upgradeCost,
  locked,
  incPerUnit,
  purchasedCount,
  subsCount,
  actualInc,
  isSeized,
  onSelect,
  onBuy,
  onUpgrade,
  onReplace,
}: FleetCardProps) {
  const work = useGameStore(s => s.fleetUpgradeJobs[fleet.id]);
  const committed = useGameStore(s => engagementFleetBusy(s, fleet.id));
  const canAfford = useGameStore(s => {
    if (locked) return false;
    const m = s.money;
    return typeof m === 'number' ? m >= buyCost : (m as any).gte?.(buyCost) ?? false;
  });
  const owned = entry?.count ?? 0;
  const level = entry?.level ?? 0;
  const isOwned = owned > 0;
  const upgCost = upgradeCost;
  const canAffordUpgrade = useGameStore(s => {
    if (level >= fleet.maxLevel || work || isSeized || committed) return false;
    const m = s.money;
    return typeof m === 'number' ? m >= upgCost : (m as any).gte?.(upgCost) ?? false;
  });
  const hourlyMaint = isOwned ? fleetHourlyMaintenance(fleet, owned, level) : 0;
  const levelPct = fleet.maxLevel > 0 ? level / fleet.maxLevel : 0;
  const cardMat: MaterialName = isOwned ? material : locked ? 'slate' : canAfford ? material : 'slate';

  const handlePress = useCallback(() => onSelect(fleet.id), [onSelect, fleet.id]);
  const handleBuy = useCallback(() => onBuy(fleet.id), [onBuy, fleet.id]);
  const handleUpgrade = useCallback(() => onUpgrade(fleet.id), [onUpgrade, fleet.id]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityLabel={`Fleet details for ${fleet.name}`}
    >
      <Panel
        padding={12}
        style={locked && !isOwned ? s.dim : undefined}
      >
        <View style={s.row}>
          <Slot3D
            size={52}
            material={cardMat}
            qty={isOwned ? owned : undefined}
            icon={
              <FleetVehicleArt
                fleetId={fleet.id}
                size={46}
                category={fleet.category}
                material={cardMat}
              />
            }
          />
          <View style={s.shrink}>
            <Value localize size={15} numberOfLines={1}>{fleet.name}</Value>
            <Caption localize size={11} numberOfLines={2}>{fleet.description}</Caption>
          </View>
        </View>

        <Well style={s.mt10} contentStyle={s.statsRow}>
          <View style={s.statCol}>
            <Label localize size={9}>{isOwned ? 'Total Income/s' : 'Per Unit/s'}</Label>
            <ValueSm size={13} ink={isOwned ? 'good' : 'muted'}>{isOwned ? fmt(actualInc) : fmt(incPerUnit)}</ValueSm>
            {isOwned && owned > 1 && <Caption localize size={9}><GameLocalizedMessage message={"×{{v1}} · {{v2}}/ea"} values={{v1: (owned), v2: (fmt(actualInc / owned))}} /></Caption>}
          </View>
          <Divider3D />
          {isOwned && hourlyMaint > 0 && (
            <>
              <View style={s.statCol}>
                <Label localize size={9}>Maint / hr</Label>
                <ValueSm localize size={13} ink="bad"><GameLocalizedMessage message={"-{{v1}}/hr"} values={{v1: (fmt(hourlyMaint))}} /></ValueSm>
              </View>
          <Divider3D />
            </>
          )}
          <View style={s.statCol}>
            <Label localize size={9}>Next Unit</Label>
              <ValueSm size={13} ink={canAfford ? 'money' : 'muted'}>{fmt(buyCost)}</ValueSm>
            </View>
          <Divider3D />
            <View style={s.statCol}>
              <Label localize size={9}>Fuel / sec</Label>
              <ValueSm localize size={13} ink="warn"><GameLocalizedMessage message={"-{{v1}} Gal"} values={{v1: (isOwned ? owned : 1)}} /></ValueSm>
            </View>
        </Well>

        {isOwned && (
          <Bar3D value={levelPct} material={material} height={14} style={s.mt8}
            label={`${UPG_LEVEL_NAMES[level]} ${level}/${fleet.maxLevel}${level < fleet.maxLevel ? ` → ×${fleet.upgradeMultipliers[level + 1]}` : ' · MAX'}`} />
        )}

        <FleetWorkProgress fleetId={fleet.id} />

        {isOwned && subsCount > 0 && (
          <View style={s.subsRow}>
            <Chip
              label={`${purchasedCount}/${subsCount} Upgrades`}
              material={purchasedCount === subsCount ? 'gold' : material}
            />
            {purchasedCount === subsCount ? (
              <Caption localize size={11} ink="good">Maxed</Caption>
            ) : (
              <Caption localize size={11} ink="muted">Tap card to view all upgrades</Caption>
            )}
          </View>
        )}

        {isSeized && (
          <View style={s.mt10}>
            <Well contentStyle={{ backgroundColor: 'rgba(255, 0, 0, 0.1)', borderColor: 'rgba(255, 0, 0, 0.3)', borderWidth: 1, padding: 8, borderRadius: 4 }}>
              <ValueSm localize size={14} ink="bad" style={{ textAlign: 'center' }}>🚨 FLEET SEIZED BY AUTHORITIES 🚨</ValueSm>
              <Caption localize size={11} style={{ textAlign: 'center', marginTop: 4 }}>Smuggling bust! This fleet's routes are shut down.</Caption>
            </Well>
            <Btn3D
              label="Bribe & Replace"
              sublabel={fmt(fleet.baseCost * 10)}
              material="red"
              size="sm"
              fullWidth
              style={s.mt8}
              onPress={onReplace}
            />
          </View>
        )}

        {locked && (
          <View style={s.mt8}>
            <LockChip label={`Requires ${fleet.requiresRegions} ${fleet.requiresRegions === 1 ? 'region' : 'regions'}`} />
          </View>
        )}

        {isOwned && !isSeized && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
            <Btn3D
              label="Buy Unit"
              sublabel={`${fmt(buyCost)} · +${fmt(incPerUnit)}/s`}
              material={canAfford ? 'green' : 'slate'}
              size="sm"
              block
              style={{ flex: 1 }}
              contentStyle={{ paddingHorizontal: 6 }}
              muted={!canAfford}
              haptic="success"
              onPress={handleBuy}
            />
            <Btn3D
              label={committed ? 'Fleet committed' : work ? 'In Workshop' : level < fleet.maxLevel ? `Upgrade (${UPG_LEVEL_NAMES[level + 1]})` : 'Max Level'}
              sublabel={work ? 'Refit in progress' : level < fleet.maxLevel ? `${fmt(upgCost)} · ${fmtDuration(fleetUpgradeDurationMs(fleet, level, owned))}` : 'Maxed'}
              material={level < fleet.maxLevel && canAffordUpgrade ? 'gold' : 'slate'}
              size="sm"
              block
              style={{ flex: 1 }}
              contentStyle={{ paddingHorizontal: 6 }}
              muted={level >= fleet.maxLevel || !canAffordUpgrade}
              disabled={level >= fleet.maxLevel || !!work || committed}
              haptic="success"
              onPress={handleUpgrade}
            />
          </View>
        )}

        {!isOwned && !locked && (
          <Btn3D
            label={canAfford ? 'Acquire Fleet' : 'Need Cash'}
            sublabel={`${fmt(buyCost)} · +${fmt(incPerUnit)}/s`}
            material={canAfford ? 'green' : 'slate'}
            size="sm"
            fullWidth
            block
            muted={!canAfford}
            haptic="success"
            style={s.mt10}
            onPress={handleBuy}
          />
        )}
      </Panel>
    </Pressable>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// FLEET TAB
// ═══════════════════════════════════════════════════════════════════════════════
const FleetTab = memo(function FleetTab() {
  const ownedFleets          = useGameStore(s => s.ownedFleets);
  const unlockedRegions      = useGameStore(s => s.unlockedRegions);
  const buyFleet             = useGameStore(s => s.buyFleet);
  const upgradeFleet         = useGameStore(s => s.upgradeFleet);
  const transportIncomePerSec = useGameStore(s => s.transportIncomePerSec);
  const fleetSubUpgrades = useGameStore(s => s.fleetSubUpgrades ?? {});
  const discount = useGameStore(s => fleetCostDiscount(s.hiredAdvisors, s.completedResearch, s.activeBoosts));
  const seizedFleets = useGameStore(s => (s as any).seizedFleets || []);
  const replaceSeizedFleet = useGameStore(s => (s as any).replaceSeizedFleet);
  const toast = useToast();
  const [catFilter, setCatFilter] = useState<CatKey>('all');
  const [selectedFleet, setSelectedFleet] = useState<string | null>(null);

  const fleets      = ownedFleets ?? {};
  const regionCount = (unlockedRegions ?? []).length;
  const ips         = transportIncomePerSec();
  const filtered    = FLEET_CATALOG.filter(f => catFilter === 'all' || f.category === catFilter);

  const rawIpsMap: Record<string, number> = {};
  let rawTotal = 0;
  for (const def of FLEET_CATALOG) {
    const entry = fleets[def.id] as { count: number; level: number } | undefined;
    if (!entry || entry.count < 1) continue;
    const subMult = (fleetSubUpgrades[def.id] ?? []).reduce((m: number, uid: string) => {
      const su = FLEET_SUB_UPGRADES.find(x => x.id === uid);
      return su ? m * su.incomeMult : m;
    }, 1);
    const raw = def.baseIncome * entry.count * (def.upgradeMultipliers[entry.level ?? 0] ?? 1) * subMult;
    rawIpsMap[def.id] = raw;
    rawTotal += raw;
  }
  const scale = rawTotal > 0 ? ips / rawTotal : 0;
  const fleetIPS: Record<string, number> = {};
  for (const [id, raw] of Object.entries(rawIpsMap)) fleetIPS[id] = raw * scale;

  const anyRegionLocked = filtered.some(f => f.requiresRegions > regionCount);

  const handleSelectFleet = useCallback((id: string) => setSelectedFleet(id), []);
  const handleBuyFleet = useCallback((id: string) => {
    const ok = buyFleet(id);
    if (!ok) toast.show({ variant: 'error', title: 'Not enough money' });
  }, [buyFleet, toast]);
  const handleUpgradeFleet = useCallback((id: string) => {
    const ok = upgradeFleet(id);
    fleetWorkFeedback(id, ok, toast);
  }, [upgradeFleet, toast]);

  return (
    <View style={s.flex1}>
      {!!selectedFleet && <FleetDetailModal fleetId={selectedFleet} onClose={() => setSelectedFleet(null)} />}
      <CategoryFilterBar active={catFilter} onChange={setCatFilter} ownedFleets={fleets} />

      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <FleetWorkshopResult />
        {anyRegionLocked && (
          <Well contentStyle={s.noticeWell}>
            <Icon3D name="globe" size={16} material="blue" flat />
            <Caption localize size={11} containerStyle={s.shrink}>
              Unlock additional regions in the Regions tab to expand your fleet catalog.
            </Caption>
          </Well>
        )}

        {filtered.map(fleet => {
          const entry      = fleets[fleet.id] as { count: number; level: number } | undefined;
          const level      = entry?.level ?? 0;
          const material   = materialForColor(CATEGORY_COLOR[fleet.category], 'blue');
          const buyCost    = calcFleetCost(fleet, entry?.count ?? 0) * (1 - discount);
          const upgradeCost = fleetUpgradeCost(fleet, level, entry?.count ?? 0) * (1 - discount);
          const locked     = regionCount < fleet.requiresRegions;
          const incPerUnit = fleet.baseIncome * (fleet.upgradeMultipliers[level] ?? 1);
          const purchased  = fleetSubUpgrades[fleet.id] ?? [];
          const actualInc  = fleetIPS[fleet.id] ?? 0;
          const subs       = FLEET_SUB_UPGRADES.filter(u => u.fleetId === fleet.id);
          const isSeized   = seizedFleets.includes(fleet.id);

          return (
            <FleetCard
              key={fleet.id}
              fleet={fleet}
              entry={entry}
              material={material}
              buyCost={buyCost}
              upgradeCost={upgradeCost}
              locked={locked}
              incPerUnit={incPerUnit}
              purchasedCount={purchased.length}
              subsCount={subs.length}
              actualInc={actualInc}
              isSeized={isSeized}
              onSelect={handleSelectFleet}
              onBuy={handleBuyFleet}
              onUpgrade={handleUpgradeFleet}
              onReplace={() => replaceSeizedFleet(fleet.id)}
            />
          );
        })}
        <View style={s.bottomPad} />
      </ScrollView>
    </View>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// ROUTES TAB
// ═══════════════════════════════════════════════════════════════════════════════
interface RouteCardProps {
  route: (typeof ROUTE_CATALOG)[number];
  isActive: boolean;
  isSmugOn: boolean;
  hasFleet: boolean;
  hasReg: boolean;
  locked: boolean;
  ips: number;
  onActivate: (route: (typeof ROUTE_CATALOG)[number], locked: boolean) => void;
  onToggleSmug: (id: string, isSmugOn: boolean) => void;
  onRequestClose: (id: string) => void;
}

const RouteEtaChip = memo(function RouteEtaChip({ cost, ips }: { cost: number; ips: number }) {
  const money = useGameStore(s => typeof s.money === 'number' ? s.money : (s.money as any).toNumber?.() ?? 0);
  const etaStr = eta(cost, money, ips);
  if (!etaStr) return null;
  return (
    <View style={s.mt8}><EtaChip label={`~${etaStr} to afford`} /></View>
  );
});

const RouteCard = memo(function RouteCard({
  route, isActive, isSmugOn, hasFleet, hasReg, locked, ips,
  onActivate, onToggleSmug, onRequestClose,
}: RouteCardProps) {
  const routeMarketShare = useGameStore(s => s.routeMarketShare);
  const fightPriceWar = useGameStore(s => s.fightPriceWar);
  const campaign = useGameStore(s => s.routeCampaigns[route.id]);
  const retention = useGameStore(s => routeRetentionFloor(route, s));
  const operational = useGameStore(s => s.fuelReserve > 0 && routeIsOperational(route, s));
  const money = useGameStore(s => s.money);
  const now = useScreenNow(5000), toast = useToast();
  const [campaignChoice, setCampaignChoice] = useState<RouteCampaignStrategy | null>(null);

  const share = Math.round(routeMarketShare?.[route.id] ?? 100);
  const protectedUntil = campaign?.until ?? 0;
  const protectedRoute = protectedUntil > now;

  const canAct = useGameStore(s => {
    if (locked || isActive) return false;
    const m = s.money;
    return typeof m === 'number' ? m >= route.activationCost : (m as any).gte?.(route.activationCost) ?? false;
  });
  const catMat: MaterialName = route.fleetCategory === 'all' ? TRANSPORT_ACCENT : materialForColor(CATEGORY_COLOR[route.fleetCategory as FleetCategory], 'blue');

  return (
    <><Panel padding={12} style={locked && !isActive ? s.dim : undefined}>
      <View style={s.row}>
        <Slot3D size={44} material={isActive ? catMat : 'dim'} icon={<Icon3D name={(route.glyph || 'pin') as any} size={21} material="paper" flat />} />
        <View style={s.shrink}>
          <Value localize size={15} numberOfLines={1}>{route.name}</Value>
          <Caption localize size={11} numberOfLines={2}>{route.description}</Caption>
        </View>
        {isActive && <Chip label="Live" material={catMat} />}
      </View>

      <Well style={s.mt10} contentStyle={s.statsRow}>
        {route.flatIncomeBonus > 0 && (
          <View style={s.statCol}>
            <Label localize size={9}>Flat Income</Label>
            <ValueSm localize size={13} ink="good"><GameLocalizedMessage message={"+{{v1}}/s"} values={{v1: (fmt(route.flatIncomeBonus))}} /></ValueSm>
          </View>
        )}
        {route.fleetMult > 1 && (
          <View style={s.statCol}>
            <Label localize size={9}><GameLocalizedMessage message={"{{v1}} Mult"} values={{v1: (route.fleetCategory)}} /></Label>
            <ValueSm size={13} ink="good">×{route.fleetMult}</ValueSm>
          </View>
        )}
        {route.smuggling && (
          <View style={s.statCol}>
            <Label localize size={9}>Dirty/sec</Label>
            <ValueSm size={13} ink="bad">+{fmt(route.smugDirtyPerSec)}</ValueSm>
          </View>
        )}
        <View style={s.statCol}>
          <Label localize size={9}>Cost</Label>
          <ValueSm size={13} ink={canAct ? 'money' : 'muted'}>{fmt(route.activationCost)}</ValueSm>
        </View>
      </Well>

      {route.smuggling && (
        <Caption localize size={11} ink="bad" style={s.mt8}>
          Smuggling route — generates dirty money and raises heat while enabled
        </Caption>
      )}

      {isActive && (
        <View style={s.mt10}>
          <View style={s.rowBetween}>
            <Label localize size={11}>Market Share</Label>
            <ValueSm size={12} ink={share < 75 ? 'bad' : 'good'}>{share}%</ValueSm>
          </View>
          <Bar3D value={share / 100} material={share < 75 ? 'red' : 'green'} height={12} style={s.mt8} />
          <Caption localize size={10} style={s.mt8}><GameLocalizedMessage message={"Service retention floor {{v1}}%"} values={{v1: (retention)}} /></Caption>
          {protectedRoute ? <Caption localize size={11} ink="good"><GameLocalizedMessage message={"{{v1}} / {{v2}}m protected"} values={{v1: (campaign?.strategy === 'contract' ? 'Exclusive contract' : 'Promotion'), v2: (Math.ceil((protectedUntil - now) / 60_000))}} translateValues={["v1"]} /></Caption>
            : <View style={{ gap: 6, marginTop: 8 }}>{(['promotion', 'contract'] as const).map(strategy => {
              const quote = routeCampaignQuote(route, strategy);
              return <Btn3D key={strategy} label={strategy === 'promotion' ? 'Launch promotion' : 'Secure exclusive contract'}
                sublabel={`${fmt(quote.cost)} / ${quote.durationMs / 60_000}m protection`} material={strategy === 'promotion' ? 'gold' : 'teal'} size="sm"
                disabled={!operational || money.lt(quote.cost)} onPress={() => setCampaignChoice(strategy)} />;
            })}</View>}
          {!operational && <Caption localize size={10} ink="warn">Fuel and an available fleet are required.</Caption>}
        </View>
      )}

      {!hasFleet && route.requiresFleet && (
        <View style={s.mt8}><LockChip label={`Requires ${FLEET_CATALOG.find(f => f.id === route.requiresFleet)?.name ?? route.requiresFleet}`} /></View>
      )}
      {!hasReg && <View style={s.mt8}><LockChip label={`Requires ${route.requiresRegions} unlocked regions`} /></View>}
      {!canAct && !locked && !isActive && <RouteEtaChip cost={route.activationCost} ips={ips} />}

      {!isActive ? (
        <Btn3D
          label="Activate Route"
          sublabel={fmt(route.activationCost)}
          material="blue"
          size="md"
          fullWidth
          muted={!canAct}
          haptic="success"
          style={s.mt10}
          onPress={() => onActivate(route, locked)}
        />
      ) : (
        <View style={s.actionRow}>
          {route.smuggling && (
            <Btn3D
              label={isSmugOn ? 'Smuggling On' : 'Enable Smuggling'}
              material={isSmugOn ? 'red' : 'slate'}
              size="sm"
              style={s.flex1}
              onPress={() => onToggleSmug(route.id, isSmugOn)}
            />
          )}
          <Btn3D label="Close Route" material="red" size="sm" style={s.flex1} onPress={() => onRequestClose(route.id)} />
        </View>
      )}
    </Panel><ConfirmDialog visible={!!campaignChoice} title={campaignChoice === 'contract' ? 'Secure exclusive contract?' : 'Launch route promotion?'}
      description={campaignChoice ? `${fmt(routeCampaignQuote(route, campaignChoice).cost)} / restore 100% market share and protect it for ${routeCampaignQuote(route, campaignChoice).durationMs / 60_000} minutes.` : ''}
      confirmLabel="Confirm campaign" onCancel={() => setCampaignChoice(null)} onConfirm={() => {
        if (!campaignChoice) return;
        const ok = fightPriceWar(route.id, campaignChoice); setCampaignChoice(null);
        toast.show({ variant: ok ? 'success' : 'warning', title: ok ? 'Route campaign secured' : 'Campaign unavailable' });
      }} /></>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// ROUTES TAB
// ═══════════════════════════════════════════════════════════════════════════════
const RoutesTab = memo(function RoutesTab() {
  const activeRoutes     = useGameStore(s => s.activeRoutes);
  const activeSmugRoutes = useGameStore(s => s.activeSmugRoutes);
  const ownedFleets      = useGameStore(s => s.ownedFleets);
  const unlockedRegions  = useGameStore(s => s.unlockedRegions);
  const activateRoute    = useGameStore(s => s.activateRoute);
  const deactivateRoute  = useGameStore(s => s.deactivateRoute);
  const toggleSmugRoute  = useGameStore(s => s.toggleSmugRoute);
  const incomePerSecond  = useGameStore(s => s.incomePerSecond);
  const toast = useToast();
  const [confirmClose, setConfirmClose] = useState<string | null>(null);

  const routes      = activeRoutes     ?? [];
  const smugRoutes  = activeSmugRoutes ?? [];
  const fleets      = ownedFleets      ?? {};
  const regionCount = (unlockedRegions ?? []).length;
  const ips         = incomePerSecond().toNumber();
  const networkMult = 1 + routes.length * 0.1;

  const anyRouteRegionLocked = ROUTE_CATALOG.some(r => r.requiresRegions > regionCount);

  const handleActivate = useCallback((route: (typeof ROUTE_CATALOG)[number], locked: boolean) => {
    const ok = activateRoute(route.id);
    if (ok) toast.show({ variant: 'success', title: `${route.name} activated`, subtitle: 'Route is now live' });
    else    toast.show({ variant: 'error', title: 'Cannot activate', subtitle: locked ? 'Missing fleet or regions' : 'Not enough money' });
  }, [activateRoute, toast]);

  const handleToggleSmug = useCallback((id: string, isSmugOn: boolean) => {
    toggleSmugRoute(id);
    toast.show(isSmugOn
      ? { variant: 'info', title: 'Smuggling paused', subtitle: 'Heat no longer rising' }
      : { variant: 'success', title: 'Smuggling active', subtitle: '+dirty money' });
  }, [toggleSmugRoute, toast]);

  const handleRequestClose = useCallback((id: string) => {
    setConfirmClose(id);
  }, []);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {anyRouteRegionLocked && (
        <Panel padding={12} headerTone="blue" title="Some routes require unlocked regions" titleIcon={<Icons.globe size={17} color="#FFFFFF" />}>
          <Caption localize size={12}>Unlock regions in the Regions tab to access these routes.</Caption>
        </Panel>
      )}

      <Panel padding={12} headerTone="purple" title="Network Effect" titleIcon={<Icons.route size={17} color="#FFFFFF" />}>
        <View style={s.rowBetween}>
          <Caption localize size={12}>Each active route adds +10% to all fleet income</Caption>
          <T3D variant="value" size={20} ink="money">×{networkMult % 1 === 0 ? networkMult.toFixed(0) : networkMult.toFixed(1)}</T3D>
        </View>
        <Bar3D value={routes.length / Math.max(1, ROUTE_CATALOG.length)} material="purple" height={14} style={s.mt8} />
        <Caption localize size={11} style={s.mt8}><GameLocalizedMessage message={"{{v1}} routes still available."} values={{v1: (ROUTE_CATALOG.length - routes.length)}} /></Caption>
      </Panel>

      <ConfirmDialog
        visible={!!confirmClose}
        title="Close Route?"
        description="Closing a route removes the income bonus. You will need to pay the activation cost again to reopen it."
        confirmLabel="Close Route"
        variant="danger"
        onConfirm={() => {
          if (confirmClose) {
            const r = ROUTE_CATALOG.find(x => x.id === confirmClose);
            deactivateRoute(confirmClose);
            toast.show({ variant: 'info', title: `${r?.name ?? 'Route'} closed`, subtitle: 'Must pay activation cost to reopen' });
            setConfirmClose(null);
          }
        }}
        onCancel={() => setConfirmClose(null)}
      />

      {ROUTE_CATALOG.map(route => {
        const isActive = routes.includes(route.id);
        const isSmugOn = smugRoutes.includes(route.id);
        const hasFleet = !route.requiresFleet || ((fleets[route.requiresFleet] as any)?.count > 0);
        const hasReg   = regionCount >= route.requiresRegions;
        const locked   = !hasFleet || !hasReg;

        return (
          <RouteCard
            key={route.id}
            route={route}
            isActive={isActive}
            isSmugOn={isSmugOn}
            hasFleet={hasFleet}
            hasReg={hasReg}
            locked={locked}
            ips={ips}
            onActivate={handleActivate}
            onToggleSmug={handleToggleSmug}
            onRequestClose={handleRequestClose}
          />
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

const DriverCard = memo(function DriverCard({
  driver, isHired, onHire, onFire,
}: {
  driver: (typeof TRANSPORT_DRIVERS)[number];
  isHired: boolean;
  onHire: (driver: (typeof TRANSPORT_DRIVERS)[number]) => void;
  onFire: (id: string) => void;
}) {
  const canAfford = useGameStore(s => {
    const m = s.money;
    return typeof m === 'number' ? m >= driver.hiringCost : (m as any).gte?.(driver.hiringCost) ?? false;
  });
  const material = materialForColor(CATEGORY_COLOR[driver.specialty], 'blue');

  return (
    <Panel key={driver.id} padding={12}>
      <View style={s.row}>
        <Slot3D size={44} material={isHired ? material : 'dim'} icon={<Icon3D name={(driver.glyph || 'user') as any} size={21} material="paper" flat />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value localize size={15} numberOfLines={1} containerStyle={s.shrink}>{driver.name}</Value>
            {isHired && <Chip label="Hired" material={material} />}
          </View>
          <Caption localize size={11}>{driver.role}</Caption>
        </View>
      </View>

      <Well style={s.mt10} contentStyle={s.statsRow}>
        <View style={s.statCol}>
          <Label localize size={9}>Income Mult</Label>
          <ValueSm size={13} ink="good">×{driver.incomeMult}</ValueSm>
        </View>
          <Divider3D />
        <View style={s.statCol}>
          <Label localize size={9}>Specialty</Label>
          <ValueSm localize size={13}>{driver.specialty}</ValueSm>
        </View>
          <Divider3D />
        <View style={s.statCol}>
          <Label localize size={9}>Pay / minute</Label>
          <ValueSm size={13} ink="bad">{fmt(driver.weeklySalary)}</ValueSm>
        </View>
      </Well>

      <Caption localize size={12} style={s.mt8}>{driver.description}</Caption>

      {!isHired ? (
        <Btn3D
          label="Hire"
          sublabel={fmt(driver.hiringCost)}
          material="blue"
          size="md"
          fullWidth
          muted={!canAfford}
          haptic="success"
          style={s.mt10}
          onPress={() => onHire(driver)}
        />
      ) : (
        <Btn3D label="Fire Driver" material="slate" size="md" fullWidth style={s.mt10} onPress={() => onFire(driver.id)} />
      )}
    </Panel>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// DRIVERS TAB
// ═══════════════════════════════════════════════════════════════════════════════
const DriversTab = memo(function DriversTab() {
  const hiredTransportDrivers = useGameStore(s => s.hiredTransportDrivers);
  const hireTransportDriver   = useGameStore(s => s.hireTransportDriver);
  const fireTransportDriver   = useGameStore(s => s.fireTransportDriver);
  const toast = useToast();
  const [confirmFire, setConfirmFire] = useState<string | null>(null);
  const hired = hiredTransportDrivers ?? [];
  const driverToFire = TRANSPORT_DRIVERS.find(d => d.id === confirmFire);

  const handleHire = useCallback((driver: (typeof TRANSPORT_DRIVERS)[number]) => {
    const ok = hireTransportDriver(driver.id);
    if (ok) toast.show({ variant: 'success', title: `${driver.name} hired`, subtitle: `×${driver.incomeMult} on ${driver.specialty} fleets` });
    else    toast.show({ variant: 'error', title: 'Cannot hire', subtitle: 'Not enough money' });
  }, [hireTransportDriver, toast]);

  const handleFire = useCallback((id: string) => {
    setConfirmFire(id);
  }, []);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <ConfirmDialog
        visible={!!confirmFire}
        title="Fire Driver?"
        description={driverToFire
          ? `Remove ${driverToFire.name} from your team? You lose the ×${driverToFire.incomeMult} ${driverToFire.specialty} income bonus. You can rehire later for ${fmt(driverToFire.hiringCost)}.`
          : 'Remove this driver from your team?'}
        confirmLabel="Fire"
        variant="danger"
        onConfirm={() => {
          if (confirmFire) {
            const d = TRANSPORT_DRIVERS.find(x => x.id === confirmFire);
            fireTransportDriver(confirmFire);
            toast.show({ variant: 'info', title: `${d?.name ?? 'Driver'} fired`, subtitle: 'Off the payroll' });
            setConfirmFire(null);
          }
        }}
        onCancel={() => setConfirmFire(null)}
      />

      <Body localize ink="soft">Payroll interval: 60s.</Body>

      {TRANSPORT_DRIVERS.map(driver => (
        <DriverCard
          key={driver.id}
          driver={driver}
          isHired={hired.includes(driver.id)}
          onHire={handleHire}
          onFire={handleFire}
        />
      ))}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// UPGRADES TAB
// ═══════════════════════════════════════════════════════════════════════════════
const TransportUpgradeCard = memo(function TransportUpgradeCard({
  upg, isPurchased, onBuy,
}: {
  upg: (typeof TRANSPORT_UPGRADES)[number];
  isPurchased: boolean;
  onBuy: (upg: (typeof TRANSPORT_UPGRADES)[number]) => void;
}) {
  const canAfford = useGameStore(s => {
    const m = s.money;
    return typeof m === 'number' ? m >= upg.cost : (m as any).gte?.(upg.cost) ?? false;
  });
  const material = EFFECT_MATERIAL[upg.effect] ?? TRANSPORT_ACCENT;

  return (
    <Panel key={upg.id} padding={12}>
      <View style={s.row}>
        <Slot3D size={44} material={isPurchased ? material : 'dim'} icon={<Icon3D name={(upg.glyph || 'wrench') as any} size={21} material="paper" flat />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value localize size={15} numberOfLines={1} containerStyle={s.shrink}>{upg.name}</Value>
            {isPurchased && <Chip label="Active" material={material} />}
          </View>
          <Caption localize size={11} numberOfLines={2}>{upg.description}</Caption>
        </View>
      </View>

      <Well style={s.mt10} contentStyle={s.statsRow}>
        <View style={s.statCol}>
          <Label localize size={9}>Multiplier</Label>
          <ValueSm size={13} ink="good">×{upg.value}</ValueSm>
        </View>
          <Divider3D />
        <View style={s.statCol}>
          <Label localize size={9}>Affects</Label>
          <ValueSm localize size={13}>{EFFECT_LABEL[upg.effect]}</ValueSm>
        </View>
          <Divider3D />
        <View style={s.statCol}>
          <Label localize size={9}>Cost</Label>
          <ValueSm size={13} ink={isPurchased ? 'muted' : canAfford ? 'money' : 'muted'}>
            {isPurchased ? 'Owned' : fmt(upg.cost)}
          </ValueSm>
        </View>
      </Well>

      {!isPurchased && (
        <Btn3D
          label="Install"
          sublabel={fmt(upg.cost)}
          material="blue"
          size="md"
          fullWidth
          muted={!canAfford}
          haptic="success"
          style={s.mt10}
          onPress={() => onBuy(upg)}
        />
      )}
    </Panel>
  );
});

const UpgradesTab = memo(function UpgradesTab() {
  const transportUpgrades   = useGameStore(s => s.transportUpgrades);
  const buyTransportUpgrade = useGameStore(s => s.buyTransportUpgrade);
  const toast = useToast();
  const owned = transportUpgrades ?? [];

  const handleBuy = useCallback((upg: (typeof TRANSPORT_UPGRADES)[number]) => {
    const ok = buyTransportUpgrade(upg.id);
    if (ok) toast.show({ variant: 'success', title: `${upg.name} installed`, subtitle: upg.description });
    else    toast.show({ variant: 'error', title: 'Cannot buy', subtitle: 'Not enough money' });
  }, [buyTransportUpgrade, toast]);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Body localize ink="soft">One-time global upgrades that permanently boost your entire transport network.</Body>

      {TRANSPORT_UPGRADES.map(upg => (
        <TransportUpgradeCard
          key={upg.id}
          upg={upg}
          isPurchased={owned.includes(upg.id)}
          onBuy={handleBuy}
        />
      ))}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// HERO
// ═══════════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════════
// HERO
// ═══════════════════════════════════════════════════════════════════════════════
const HeroBar = memo(function HeroBar() {
  const ips = useGameStore(st => st.transportIncomePerSec());

  return (
    <View style={s.heroWrap}>
      <Panel padding={10}>
        <View style={s.heroRow}>
          <Slot3D size={40} material={TRANSPORT_ACCENT} icon={<Icons.plane size={19} color="#FFFFFF" />} />
          <View style={s.shrink}>
            <Label localize size={9}>Global Logistics</Label>
            <T3D localize variant="hero" size={20} ink="good" numberOfLines={1} adjustsFontSizeToFit><GameLocalizedMessage message={"{{v1}}/sec"} values={{v1: (fmt(ips))}} /></T3D>
          </View>
        </View>
      </Panel>
    </View>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// REGIONS TAB (Global Expansion + Special Operations)
// ═══════════════════════════════════════════════════════════════════════════════
function OpCountdown({ def, completesAt, payout }: { def: OperationDef; completesAt: number; payout: number }) {
  const remaining = useCountdown(completesAt);
  const total     = def.durationSec * 1000;
  const pct       = Math.max(0, 1 - remaining / total);
  return (
    <View style={s.row}>
      <Icon3D name={(def.glyph || 'pin') as any} size={18} material="paper" flat />
      <View style={s.shrink}>
        <View style={s.rowBetween}>
          <ValueSm localize size={13}>{def.name}</ValueSm>
          <ValueSm size={13} ink="money">{fmtDuration(remaining)}</ValueSm>
        </View>
        <Bar3D value={pct} material="purple" height={12} style={s.mt4} />
        <Caption localize size={10} style={s.mt4}><GameLocalizedMessage message={"Potential: +{{v1}} · Risk: {{v2}}%"} values={{v1: (fmt(payout)), v2: (Math.round(def.riskPct * 100))}} /></Caption>
      </View>
    </View>
  );
}

const RegionCard = memo(function RegionCard({
  region,
  cost,
  unlocked,
  onUnlock,
}: {
  region: any;
  cost: number;
  unlocked: boolean;
  onUnlock: (region: any, cost: number) => void;
}) {
  const canAfford = useGameStore(st => !unlocked && st.money.gte(cost));
  const material  = materialForColor(region.color, 'blue');

  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D size={44} material={material}
          icon={<Icon3D name="globe" size={22} material={material} />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <Value size={15} ink={unlocked ? 'good' : 'primary'} numberOfLines={1} containerStyle={s.shrink}>{region.name}</Value>
            {unlocked && <Chip label="Active" material={material} />}
          </View>
          <Caption localize size={11}>{region.description}</Caption>
          <ValueSm localize size={11} ink={unlocked ? 'good' : 'soft'}>{region.perks}</ValueSm>
        </View>
        {!unlocked && (
          <Btn3D
            label="Unlock"
            sublabel={fmt(cost)}
            material="blue"
            size="sm"
            muted={!canAfford}
            haptic="success"
            onPress={() => onUnlock(region, cost)}
          />
        )}
      </View>
    </Panel>
  );
});

const SpecialOpCard = memo(function SpecialOpCard({
  op,
  isActive,
  slotsFull,
  onStart,
}: {
  op: any;
  isActive: boolean;
  slotsFull: boolean;
  onStart: (op: any) => void;
}) {
  const canAfford = useGameStore(st => !isActive && !slotsFull && st.money.gte(op.cost));
  const canStart  = !isActive && !slotsFull && canAfford;
  const netGain   = Math.floor(op.cost * (op.payoutMult - 1));

  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D size={40} material={isActive ? 'purple' : 'slate'} icon={<Icon3D name={(op.glyph || 'pin') as any} size={19} material="paper" flat />} />
        <View style={s.shrink}>
          <View style={s.titleRow}>
            <ValueSm size={14} numberOfLines={1} containerStyle={s.shrink}>{op.name}</ValueSm>
            <Chip label={op.category} material="slate" />
          </View>
          <Caption localize size={11}>{op.description}</Caption>
          <View style={s.opStatsRow}>
            <ValueSm size={11} ink="good">+{fmt(netGain)}</ValueSm>
            <ValueSm size={11} ink="warn">{fmtDuration(op.durationSec * 1000)}</ValueSm>
            <ValueSm localize size={11} ink="bad"><GameLocalizedMessage message={"{{v1}}% risk"} values={{v1: (Math.round(op.riskPct * 100))}} /></ValueSm>
          </View>
        </View>
        {isActive ? (
          <Chip label="Running" material="purple" />
        ) : (
          <Btn3D
            label={slotsFull ? 'Slots Full' : 'Start'}
            sublabel={slotsFull ? undefined : fmt(op.cost)}
            material={slotsFull ? 'slate' : 'blue'}
            size="sm"
            muted={!canStart}
            disabled={slotsFull}
            haptic="success"
            onPress={() => onStart(op)}
          />
        )}
      </View>
    </Panel>
  );
});

const RegionsTab = memo(function RegionsTab() {
  const unlockedRegions   = useGameStore(st => st.unlockedRegions);
  const activeOps         = useGameStore(st => st.activeOperations);
  const purchasedPrestige = useGameStore(st => st.purchasedPrestigeUpgrades);
  const unlockRegion      = useGameStore(st => st.unlockRegion);
  const startOperation    = useGameStore(st => st.startOperation);
  const toast             = useToast();

  const regionDiscount = purchasedPrestige.reduce((acc: number, id: string) => {
    const u = PRESTIGE_UPGRADES.find((x: any) => x.id === id);
    return acc + (u?.regionDiscount ?? 0);
  }, 0);
  const effectiveCost = useCallback((cost: number) => Math.ceil(cost * (1 - Math.min(regionDiscount, 0.60))), [regionDiscount]);

  const handleUnlock = useCallback((region: any, cost: number) => {
    const ok = unlockRegion(region.id);
    if (ok) toast.show({ variant: 'success', title: `${region.name} unlocked`, subtitle: region.perks });
    else    toast.show({ variant: 'error', title: 'Cannot unlock', subtitle: `Need ${fmt(cost)}` });
  }, [unlockRegion, toast]);

  const handleStart = useCallback((op: any) => {
    const ok = startOperation(op.id);
    const netGain = Math.floor(op.cost * (op.payoutMult - 1));
    if (ok) toast.show({ variant: 'success', title: `${op.name} started`, subtitle: `Potential: +${fmt(netGain)}` });
    else    toast.show({ variant: 'error', title: 'Cannot start', subtitle: activeOps.length >= 3 ? 'Max 3 ops running' : `Need ${fmt(op.cost)}` });
  }, [startOperation, toast, activeOps.length]);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* ── Global expansion ── */}
      <View style={s.sectionRow}>
        <T3D localize variant="heading" size={15} containerStyle={s.shrink}>Global Expansion</T3D>
        <Caption size={11}>{unlockedRegions.length}/{REGION_CATALOG.length}</Caption>
      </View>

      {REGION_CATALOG.map((region: any) => {
        const unlocked = unlockedRegions.includes(region.id);
        const cost     = effectiveCost(region.unlockCost);
        return (
          <RegionCard
            key={region.id}
            region={region}
            cost={cost}
            unlocked={unlocked}
            onUnlock={handleUnlock}
          />
        );
      })}

      {/* ── Running operations ── */}
      {activeOps.length > 0 && (
        <>
          <View style={s.sectionRow}>
            <T3D localize variant="heading" size={15} containerStyle={s.shrink}>Running Operations</T3D>
            <Caption size={11}>{activeOps.length}/3</Caption>
          </View>
          <Panel padding={12} headerTone="purple">
            <View style={s.opsList}>
              {activeOps.map((op: any) => {
                const def = OPERATION_CATALOG.find((o: any) => o.id === op.id)!;
                return <OpCountdown key={op.id} def={def} completesAt={op.completesAt} payout={op.payout} />;
              })}
            </View>
          </Panel>
        </>
      )}

      {/* ── Special operations ── */}
      <T3D localize variant="heading" size={15} style={s.sectionHead}>Special Operations</T3D>
      {OPERATION_CATALOG.map((op: any) => {
        const isActive  = activeOps.some((a: any) => a.id === op.id);
        const slotsFull = activeOps.length >= 3;
        return (
          <SpecialOpCard
            key={op.id}
            op={op}
            isActive={isActive}
            slotsFull={slotsFull}
            onStart={handleStart}
          />
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

// ═══════════════════════════════════════════════════════════════════════════════
// SHELL
// ═══════════════════════════════════════════════════════════════════════════════
function TransportTabs({initialTab='overview',onFleet}:{initialTab?:SubTab;onFleet?:()=>void}={}) {
  const [activeTab, setActiveTab] = useState<SubTab>(initialTab);
  useBannerPlacement(activeTab === 'overview' ? 'transportOverview' : activeTab === 'regions' ? 'transportRegions' : null);
  return (
    <View style={s.flex1}>
      <HeroBar />
      <View style={s.tabsWrap}>
        <ProgressiveTabs primary={['overview', 'fleet', 'routes']}
          tabs={onFleet ? SUB_TABS.filter(tab => tab.key !== 'fleet') : SUB_TABS}
          active={activeTab}
          onChange={k => k === 'fleet' && onFleet ? onFleet() : setActiveTab(k as SubTab)}
          material={TRANSPORT_ACCENT}
        />
      </View>
      <View style={s.flex1}>
          {activeTab === 'overview' && <OverviewTab onNavigate={k => k === 'fleet' && onFleet ? onFleet() : setActiveTab(k)} />}
          {activeTab === 'fleet'    && <FleetTab />}
          {activeTab === 'routes'   && <RoutesTab />}
          {activeTab === 'drivers'  && <DriversTab />}
          {activeTab === 'upgrades' && <UpgradesTab />}
          {activeTab === 'regions'  && <RegionsTab />}
          {activeTab === 'hubs'     && <HubsTab />}
        </View>
    </View>
  );
}

/** Embedded inside EmpireScreen drill-down (back header provided by EmpireScreen). */
export function TransportationContent({onBack,onHome}:{onBack?:()=>void;onHome?:()=>void}={}) {
  const [management,setManagement]=useState<TransportManagementTab|null>(null);
  const [selectedFleet,setSelectedFleet]=useState<string|null>(null);
  useFacilityBack(!!management,()=>setManagement(null));
  if (!management) return <View style={s.flex1}>
    <TransportDistrict active={!selectedFleet} onOpenFleet={setSelectedFleet} onManage={setManagement} onBack={onBack} onHome={onHome}/>
    {selectedFleet&&<FleetDetailModal fleetId={selectedFleet} onClose={()=>setSelectedFleet(null)}/>}
  </View>;
  return (
    <SafeAreaView style={s.flex1} edges={['top']}>
      <View style={s.managementHeader}><IconBtn3D size={40} material="steel" accessibilityLabel="Back" icon={<ArrowLeft size={19} color="#F2E7BF"/>} onPress={()=>setManagement(null)}/><T3D localize variant="heading" size={20} containerStyle={s.shrink}>Transportation</T3D><IconBtn3D size={40} material="teal" accessibilityLabel="3D hub" icon={<Map size={19} color="#F2E7BF"/>} onPress={()=>setManagement(null)}/></View>
      <FeatureGuide message="Buy a vehicle. Keep fuel in reserve. Add routes when your fleet is ready." />
      <TransportTabs key={management} initialTab={management} onFleet={management === 'fleet' ? undefined : () => setManagement(null)}/>
    </SafeAreaView>
  );
}

const HubsTab = memo(function HubsTab() {
  const builtHubs = useGameStore(s => s.builtHubs);
  const ownedFleets = useGameStore(s => s.ownedFleets);
  const buildHub = useGameStore(s => s.buildHub);
  const money = useGameStore(s => s.money);
  const toast = useToast();

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {TRANSPORT_HUBS.map(hub => {
        const isBuilt = builtHubs.includes(hub.id);
        const canAfford = money.gte(hub.cost);
        const missingFleet = hub.requiredFleets.some(req => (ownedFleets[req]?.count ?? 0) < 1);
        return (
          <Panel key={hub.id} padding={12} headerTone="gold" title={hub.name}
            titleIcon={<Icon3D name="factory" size={17} material={glyphOn('gold')} flat />}>
            <Caption localize size={12}>{hub.description}</Caption>
            <View style={[s.rowBetween, s.mt8]}>
              <Label localize>Global Transport Bonus</Label>
              <ValueSm size={14} ink="good">+{Math.round(hub.globalIncomeMult * 100)}%</ValueSm>
            </View>
            <View style={s.mt10}>
              <Label localize size={10} style={{ marginBottom: 4 }}>Required Networks</Label>
              <View style={s.pillsRow}>
                {hub.requiredFleets.map(fid => {
                  const hasIt = ownedFleets[fid] && ownedFleets[fid].count > 0;
                  return <Chip key={fid} label={fid.replace(/_/g, ' ')} material={hasIt ? 'green' : 'dim'} />;
                })}
              </View>
            </View>
            {!isBuilt ? (
              <Btn3D
                label="Construct Hub"
                sublabel={fmt(hub.cost)}
                material="blue"
                size="md"
                haptic="none"
                fullWidth
                style={s.mt10}
                muted={!canAfford || missingFleet}
                onPress={() => {
                  if (buildHub(hub.id)) toast.show({ variant: 'success', title: `${hub.name} constructed`,
                    subtitle: 'Transport network bonus active' });
                  else toast.show({ variant: 'error', title: 'Cannot construct hub',
                    subtitle: missingFleet ? 'Build the required fleets first' : `Need ${fmt(hub.cost)}` });
                }}
              />
            ) : (
              <Btn3D label="Constructed" material="green" size="md" fullWidth disabled style={s.mt10} />
            )}
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
});

/** Standalone screen — not registered in the tab bar, kept for direct navigation. */
export default function TransportationScreen() {
  return <TransportationContent/>;
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:    { flex: 1 },
  flex1:   { flex: 1 },
  shrink:  { flex: 1, minWidth: 0 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },

  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  heroRow:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4 },
  managementHeader:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingVertical:8},

  cell:    { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  tileRow: { flexDirection: 'row', gap: 8 },
  tileGrid:{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  fuelActions: { flexDirection: 'row', gap: 8 },
  titleRow:   { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  pillsRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 5 },

  heroVehicleCard: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 10 },
  heroVehicleInner: { padding: 6, alignItems: 'center', justifyContent: 'center' },

  sectionHead: { marginTop: 6, marginLeft: 4 },
  sectionRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginLeft: 4 },

  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  dim:  { opacity: 0.5 },

  mt4:  { marginTop: 4 },
  mt8:  { marginTop: 8 },
  mt10: { marginTop: 10 },

  blockBody: { flexDirection: 'column', alignItems: 'stretch', gap: 0 },

  incomeWell: { alignItems: 'center', paddingVertical: 12, gap: 2 },

  statsRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8 },
  statCol:     { flex: 1, alignItems: 'center', gap: 2 },

  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' },

  subsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 },
  subCard: { marginTop: 8 },

  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  opsList:   { gap: 12 },
  opStatsRow:{ flexDirection: 'row', gap: 10, marginTop: 2 },

  emptyBox: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  lockWell: {
    paddingVertical: 16, paddingHorizontal: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
  },
  noticeWell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },

  filterWrap: { flexGrow: 0 },
  filterRow:  { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  filterPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7 },

  bottomPad: { height: 24 },
});
