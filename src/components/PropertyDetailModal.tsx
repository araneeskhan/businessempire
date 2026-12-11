import React, { useRef, useState } from 'react';
import { View, StyleSheet, Image, useWindowDimensions } from 'react-native';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import {
  useGameStore, PROPERTY_CATALOG,
  OwnedSubBusiness, nextMilestone,
  getPriceMult, getPlayerLevel, getRefurbishCost, getAdCampaignCost,
} from '../store/gameStore';
import { TenantPanel } from './EmpireOperations';
import { ProjectUpgradeQuote } from './ui3d/ProjectUpgradeQuote';
import { PropertyWorkProgress } from './PropertyWorkProgress';
import { refurbishmentDurationMs, propertyPurchaseDurationMs, propertyUpgradeDurationMs } from '../data/propertyWork';
import { getActivePropertyDiscount, propertyUpgradeDiscount } from '../store/slices/propertiesSlice';
import { SubBusinessDef, getSubsForProperty, getSubBusinessBaseGrossPerSecond } from '../data/subBusinesses';
import { formatMoney } from '../utils/formatMoney';
import { useScreenNow } from '../context/ClockContext';
import { ConfirmDialog, useToast } from './ui';
import {
  getPropertyHourlyMaintenance, getMaintenanceRate, getPropertyBaseNetPerSecond, getPropertyMilestoneMultiplier,
  PREMIUM_MEGA_TIERS, PREMIUM_HIGH_TIERS, PROPERTY_CARE, getPropertyCampaign, type PropertyCarePolicy,
} from '../data/properties';
import { Icons } from '../theme/icons';
import { TIER_GLYPH } from './glyphs';
import { D } from '../lib/num';
import { districtForProperty, districtIncomeMultiplier, LIVING_DISTRICTS, newDistrictState } from '../data/livingDistricts';
import {
  Modal3D, Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D, Icon3D, Divider3D,
  T3D, Value, ValueSm, Caption, Label,
  materialForColor, glyphOn, useInk, type MaterialName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";
import { useGuidedView } from '../hooks/useGuidedView';
import { AdvancedOptions } from './AdvancedOptions';
import { t } from '../i18n';
import { PropertyPreview } from './properties/PropertyPreview';
import { ShowcaseCard } from './ui3d/ShowcaseCard';
import { toNumberSafe } from '../lib/num';



interface Props {
  propertyId: string | null;
  onClose: () => void;
  immersive?: boolean;
}

// ── Baseline property yield before global and timed modifiers ──
function buildIncomeBreakdown(
  def: (typeof PROPERTY_CATALOG)[0],
  owned: ReturnType<typeof useGameStore.getState>['ownedProperties'][string] | undefined,
  isEnterprise: boolean,
) {
  if (!owned) return null;

  const base           = def.baseIncome;
  const count          = owned.count;
  const upgradeLevel   = owned.upgradeLevel;
  const upgradeBase    = PREMIUM_MEGA_TIERS.has(def.tier) ? 1.01 : PREMIUM_HIGH_TIERS.has(def.tier) ? 1.02 : 1.04;
  const upgradeMult    = Math.pow(upgradeBase, upgradeLevel);
  const managerMult    = owned.hasManager ? 1.25 : 1;
  const milestoneMult  = getPropertyMilestoneMultiplier(def, count);
  const enterpriseMult = isEnterprise ? 2 : 1;

  const baseTotal  = base * count;
  const afterUpg   = baseTotal * upgradeMult;
  const afterMgr   = afterUpg * managerMult;
  const afterMile  = afterMgr * milestoneMult;
  const afterEnt   = afterMile * enterpriseMult;
  const maintenanceRate = getMaintenanceRate(def.tier, count);
  const total = getPropertyBaseNetPerSecond(def, owned, isEnterprise);

  return {
    base, count, baseTotal,
    upgradeLevel, upgradeMult, afterUpg,
    managerMult, afterMgr,
    milestoneMult, afterMile,
    enterpriseMult, isEnterprise, afterEnt,
    maintenanceRate, total,
  };
}

function formatETA(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return '∞';
  if (seconds < 60)    return `${Math.ceil(seconds)}s`;
  if (seconds < 3600)  return `${Math.floor(seconds / 60)}m ${Math.ceil(seconds % 60)}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.ceil((seconds % 3600) / 60)}m`;
  return `${Math.ceil(seconds / 86400)}d`;
}

export function PropertyDetailModal({ propertyId, onClose, immersive = false }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const inlineActions = width >= 360 && fontScale <= 1.2;
  const { guided } = useGuidedView();
  const tutorialStep = useGameStore(s => s.tutorialStep);
  const [confirmSell, setConfirmSell] = useState<{id: string, qty: number} | null>(null);
  const toast = useToast();
  const money              = useGameStore(s => s.money);
  const ownedProperties    = useGameStore(s => s.ownedProperties);
  const ownedSubBusinesses = useGameStore(s => s.ownedSubBusinesses);
  const purchasedUpgrades  = useGameStore(s => s.purchasedUpgrades);
  const purchasedPrestigeUpgrades = useGameStore(s => s.purchasedPrestigeUpgrades);
  const enterprises        = useGameStore(s => s.enterprises);
  const buyProperty        = useGameStore(s => s.buyProperty);
  const upgradeProperty    = useGameStore(s => s.upgradeProperty);
  const hireManager        = useGameStore(s => s.hireManager);
  const buySubBusiness     = useGameStore(s => s.buySubBusiness);
  const upgradeSubBusiness = useGameStore(s => s.upgradeSubBusiness);
  const refurbishProperty  = useGameStore(s => s.refurbishProperty);
  const setPropertyCarePolicy = useGameStore(s => s.setPropertyCarePolicy);
  const buyRenovation      = useGameStore(s => s.buyRenovation);
  const runAdCampaign      = useGameStore(s => s.runAdCampaign);
  const sellProperty       = useGameStore(s => s.sellProperty);
  const activeAdCampaigns  = useGameStore(s => s.activeAdCampaigns);
  const livingDistricts    = useGameStore(s => s.livingDistricts);
  const now = useScreenNow(5_000);
  const purchase = useGameStore(s => propertyId ? s.pendingPropertyPurchases[propertyId] : undefined);
  const repair = useGameStore(s => propertyId ? s.propertyRefurbishments[propertyId] : undefined);
  const upgrade = useGameStore(s => propertyId ? s.propertyUpgrades[propertyId] : undefined);
  const upgradeDiscount = useGameStore(s => Math.min(propertyUpgradeDiscount(s), 0.80));
  const fittingOut = useGameStore(s => s.fitoutJobs.some(job => job.propertyId === propertyId));
  const busy = !!purchase || !!repair || !!upgrade || fittingOut;
  const playerLevel        = useGameStore(s => getPlayerLevel(s.xp));
  const discount           = useGameStore(s => getActivePropertyDiscount(s));

  const subSectionRef = useRef<View>(null);
  useRegisterCoachmark('sub-businesses', subSectionRef);
  const tutorialBuyRef = useRef<View>(null);
  useRegisterCoachmark(immersive && tutorialStep === 2 ? 'buy-first-property' : immersive && tutorialStep === 3 ? 'property-card' : null, tutorialBuyRef);

  const def   = PROPERTY_CATALOG.find(p => p.id === propertyId);
  const owned = propertyId ? ownedProperties[propertyId] : undefined;
  const subs  = propertyId ? getSubsForProperty(propertyId) : [];
  const ownedSubCount = subs.filter(sb => ownedSubBusinesses[sb.id]).length;

  if (!def || !propertyId) return null;

  const districtId = districtForProperty(def.id);
  const districtDef = LIVING_DISTRICTS.find(d => d.id === districtId);
  const district = districtId ? livingDistricts[districtId] ?? newDistrictState() : null;

  // Dynamic import to avoid circular dependency
  const { RENOVATIONS } = require('../data/properties');
  const availableRenovations = RENOVATIONS ? RENOVATIONS.filter((r: any) => r.propertyTier === def.tier) : [];

  const isEnterprise   = enterprises.includes(def.id);
  const rawBuyCost     = owned ? owned.nextCost : def.cost;
  const buyCost        = Math.ceil(rawBuyCost * (1 - discount));
  const canBuy         = (money as any).gte ? (money as any).gte(buyCost) : (money as any) >= buyCost;
  const upgradeCost = owned ? Math.ceil(owned.upgradeCost * (1 - Math.min(upgradeDiscount, 0.80))) : 0;
  const canUpgrade = !!owned && !busy && money.gte(upgradeCost);
  const canHireManager = owned && !owned.hasManager
    ? ((money as any).gte ? (money as any).gte(def.managerCost) : (money as any) >= def.managerCost)
    : false;

  const refurbishCost = owned ? getRefurbishCost(def, owned, { purchasedPrestigeUpgrades, purchasedUpgrades }) : 0;
  const canRefurbish = owned && money.gte(refurbishCost);
  const condition = owned?.condition ?? 100;
  const urgentRefurbishment = !!owned && condition < 50 && !busy;
  const refurbishQuote = t('{{cost}} · {{seconds}}s', {
    cost: formatMoney(refurbishCost), seconds: refurbishmentDurationMs(condition, def.id) / 1000,
  });
  const adCampaignCost = owned ? getAdCampaignCost(def, owned, { purchasedPrestigeUpgrades, purchasedUpgrades }) : 0;
  const canRunAd = owned && ((money as any).gte ? (money as any).gte(adCampaignCost) : (money as any) >= adCampaignCost);
  const brandCampaignCost = owned
    ? getAdCampaignCost(def, owned, { purchasedPrestigeUpgrades, purchasedUpgrades }, 'brand') : 0;
  const canRunBrand = owned && ((money as any).gte ? (money as any).gte(brandCampaignCost) : (money as any) >= brandCampaignCost);
  const campaignRemaining = Math.max(0, (activeAdCampaigns[def.id] ?? 0) - now);
  const recoveredIncome = owned
    ? getPropertyBaseNetPerSecond(def, { ...owned, condition: 100 }, isEnterprise)
      - getPropertyBaseNetPerSecond(def, owned, isEnterprise)
    : 0;
  const repairPayback = recoveredIncome > 0 ? refurbishCost / recoveredIncome : Infinity;

  const bd = buildIncomeBreakdown(def, owned, isEnterprise);

  const subIncome = subs.reduce((sum, sub) => {
    const o = ownedSubBusinesses[sub.id];
    if (!o) return sum;
    return sum + getSubBusinessBaseGrossPerSecond(sub, o.level, owned?.count ?? 1, def.tier);
  }, 0);

  const totalIncome = (bd?.total ?? 0) + subIncome;

  const count    = owned?.count ?? 0;
  const maintRate   = getMaintenanceRate(def.tier, count);
  const hourlyMaint = owned
    ? getPropertyHourlyMaintenance(def, count, owned.upgradeLevel, owned.hasManager) * (isEnterprise ? 2 : 1)
    : 0;
  const nextMile = nextMilestone(count);
  const prevMile = (() => {
    const milestones = [0, 10, 25, 50, 100, 200, 300, 400];
    const idx = milestones.findIndex(m => m === nextMile);
    return idx > 0 ? milestones[idx - 1] : 0;
  })();
  const mileProgress = nextMile ? (count - prevMile) / (nextMile - prevMile) : 1;

  const nextOwned = {
    count: count + 1,
    upgradeLevel: owned?.upgradeLevel ?? 0,
    hasManager: owned?.hasManager ?? false,
    condition: owned?.condition,
    carePolicy: owned?.carePolicy,
  };
  const nextUnitIncome = getPropertyBaseNetPerSecond(def, nextOwned, isEnterprise) - (bd?.total ?? 0);
  const roiSeconds = nextUnitIncome > 0 ? buyCost / nextUnitIncome : Infinity;
  const upgradeGain = owned ? getPropertyBaseNetPerSecond(def, { ...owned, upgradeLevel: owned.upgradeLevel + 1 }, isEnterprise) - (bd?.total ?? 0) : 0;

  const reportAction = (action: () => boolean, success: string, failure: string) => {
    toast.show(action()
      ? { variant: 'success', title: success }
      : { variant: 'error', title: failure, subtitle: 'Check cash and current property status' });
  };

  const launchCampaign = (goal: 'flash' | 'brand', affordable: boolean, cost: number) => {
    if (campaignRemaining > 0) {
      toast.show({ variant: 'info', title: 'Campaign running', subtitle: `${formatETA(campaignRemaining / 1000)} remaining` });
      return;
    }
    if (!affordable) {
      toast.show({ variant: 'warning', title: 'Not enough cash', subtitle: `Need ${formatMoney(cost)}` });
      return;
    }
    reportAction(() => runAdCampaign(def.id, goal), `${goal === 'flash' ? 'Flash sale' : 'Brand campaign'} launched`, 'Campaign declined');
  };
  const startRefurbishment = () => {
    const ok = refurbishProperty(def.id);
    const job = useGameStore.getState().propertyRefurbishments[def.id];
    toast.show(ok && job ? { variant: 'success', title: 'Refurbishment started', subtitle: `${(job.completesAt - job.startedAt) / 1000}s until final inspection` }
      : { variant: 'error', title: 'Refurbishment declined', subtitle: 'Check cash, condition and active work' });
  };

  // Each property tier carries its own identity colour in the catalog.
  const material: MaterialName = isEnterprise ? 'gold' : materialForColor(def.color, 'blue');

  // ⚠️ The title mark's both branches are `Icon3D`, and both take the header
  // band's own material. `Icons.crown` is a `createImageGameIcon` bitmap — it
  // fits its PNG at 2.4× the requested size inside an unclipped 20px box and
  // ignores `color` entirely, so an enterprise sheet drew a 48px gold crown
  // spilling out of the band and over the title beside it. The emoji branch
  // resolved through the same machinery. `glyphOn` is what keeps the mark
  // legible on both the gold enterprise band and the tier's own colour —
  // `T3D` flips its ink automatically, `Icon3D` does not.
  return (
    <Modal3D
      visible={!!propertyId}
      onClose={onClose}
      title={isEnterprise ? `${def.name} Enterprise` : def.name}
      titleIcon={
        <Icon3D
          name={isEnterprise ? 'crown' : TIER_GLYPH[def.tier]}
          size={20}
          material={glyphOn(material)}
          flat
        />
      }
      headerTone={material}
      scrollable
      maxWidth={440}
      footer={
        <View style={s.actions}>
          {urgentRefurbishment && <Btn3D label="Refurbish" sublabel={refurbishQuote} material="gold" size="sm"
            fullWidth muted={!canRefurbish} onPress={startRefurbishment} testID="property-urgent-refurbish" />}
          <View style={[s.actions, inlineActions && s.inlineActions]}>
            <View ref={tutorialBuyRef} collapsable={false} style={inlineActions ? s.flex1 : undefined}>
              <Btn3D
                label={purchase ? 'Buying...' : repair ? 'Repairs underway' : upgrade ? 'Improvements underway' : owned ? 'Buy another' : 'Buy business'}
                sublabel={fittingOut ? 'Available after fit-out' : purchase ? t('{{v1}} units pending handover',{v1:purchase.quantity}) : repair ? 'Available after refurbishment' : upgrade ? 'Available after improvements' : t('{{cost}} · {{seconds}}s',{cost:formatMoney(buyCost),seconds:propertyPurchaseDurationMs(def.id,!owned||owned.count<1)/1000})}
                material={material}
                size={urgentRefurbishment || inlineActions ? 'sm' : 'md'}
                fullWidth
                disabled={busy}
                muted={!canBuy}
                glow={canBuy && !busy}
                haptic="none"
                onPress={() => {
                  const ok = buyProperty(def.id);
                  const job = useGameStore.getState().pendingPropertyPurchases[def.id];
                  toast.show(ok && job ? { variant: 'success', title: 'Closing started', subtitle: `${t(def.name)} · ${t('Ready in {{seconds}} seconds',{seconds:(job.completesAt-job.startedAt)/1000})}` }
                    : { variant: 'error', title: 'Purchase declined', subtitle: 'Check cash and current property work' });
                }}
              />
            </View>
            {owned && (
              <View style={inlineActions ? s.flex1 : undefined}>
                <Btn3D
                  label={upgrade ? 'Upgrading...' : 'Upgrade property'}
                  sublabel={fittingOut ? 'Available after fit-out' : upgrade ? 'Commissioning in progress' : t('{{cost}} · {{seconds}}s',{cost:formatMoney(upgradeCost),seconds:propertyUpgradeDurationMs(def.id,owned.upgradeLevel)/1000})}
                  material="blue"
                  size={urgentRefurbishment || inlineActions ? 'sm' : 'md'}
                  fullWidth
                  muted={!canUpgrade}
                  disabled={busy}
                  haptic="none"
                  onPress={() => reportAction(() => upgradeProperty(def.id), `${def.name} improvements started`, 'Upgrade declined')}
                />
              </View>
            )}
          </View>
        </View>
      }
    >
      <PropertyWorkProgress propertyId={def.id} />
      <ShowcaseCard compact title={def.name} subtitle="Real Estate" testID="property-detail-card" art={immersive
        ? <PropertyPreview compact lot={{ id: def.id, name: def.name, tier: def.tier, count, level: owned?.upgradeLevel ?? 0,
          condition: owned?.condition ?? 100, cost: buyCost, income: totalIncome,
          work: purchase ? 'purchase' : repair ? 'refurbish' : upgrade ? 'upgrade' : 'none' }} />
        : <View style={s.heroIcon}>{def.image ? <Image source={def.image} style={s.heroImage} resizeMode="cover" />
          : <Icon3D name={isEnterprise ? 'crown' : TIER_GLYPH[def.tier]} size={40} material="paper" />}</View>} />
      {/* ── Hero ── */}
      <View style={s.hero}>
        <View style={s.shrink}>
          {owned ? (
            <View style={s.pillRow}>
              <Pill label={t('{{v1}} owned',{v1:owned.count})} material={material} />
              <Pill label={`LV ${owned.upgradeLevel + 1}`} material="blue" />
              {owned.hasManager && <Pill label="Auto" material="green" />}
              {isEnterprise && <Pill label="2×" material="gold" />}
            </View>
          ) : (
            <Caption localize size={12}>{purchase ? 'Closing in progress · income not active' : 'Not owned · acquire to start'}</Caption>
          )}
        </View>
      </View>

      <Well contentStyle={s.incomeWell}>
        <Label localize>Base income / sec</Label>
        <T3D variant="hero" size={28} ink="money" numberOfLines={1} adjustsFontSizeToFit>
          {formatMoney(totalIncome)}
        </T3D>
        {subIncome > 0 && <Caption localize size={11}><GameLocalizedMessage2 message={"Includes {{v1}}/s from sub-businesses"} values={{v1: (formatMoney(subIncome))}} /></Caption>}
      </Well>

      {immersive && owned && <View style={{ gap: 8 }} testID="property-quick-refurbish">
        <View style={s.rowBetween}><Label localize>Condition</Label><ValueSm size={13}>{Math.floor(owned.condition ?? 100)}%</ValueSm></View>
        <Bar3D value={(owned.condition ?? 100) / 100} material={(owned.condition ?? 100) < 50 ? 'red' : 'green'} height={9} />
        {(owned.condition ?? 100) < 50 && !repair && <Caption localize size={11} ink="warn">Needs refurbishment</Caption>}
        {!urgentRefurbishment && condition < 100 && <Btn3D label={repair ? 'Refurbishing...' : 'Refurbish'} sublabel={refurbishQuote}
          material="gold" size="sm" fullWidth disabled={busy} muted={!canRefurbish} onPress={startRefurbishment} />}
      </View>}

      <View style={s.projectDecision}>
        <T3D localize variant="heading" size={15}>{owned ? 'Compare your options' : 'Your first income'}</T3D>
        <Caption>{t('Buy: {{cost}} for +{{income}}/s base income', { cost: formatMoney(buyCost), income: formatMoney(nextUnitIncome) })}</Caption>
        {!owned?.count && <Caption localize size={11}>Rent starts when construction finishes.</Caption>}
        {!!owned?.count && !busy && <ProjectUpgradeQuote title="Property improvements" cost={upgradeCost}
          duration={propertyUpgradeDurationMs(def.id, owned.upgradeLevel)} gain={upgradeGain}
          shortage={Math.max(0, money.gte(upgradeCost) ? 0 : upgradeCost - toNumberSafe(money))} />}
        {fittingOut && <Caption localize size={11}>Finish the current fit-out before starting another property project.</Caption>}
        {!busy && (!canBuy || owned && !canUpgrade) && <Caption localize size={11} ink="warn">Your cash balance determines which projects you can start.</Caption>}
        <Caption localize size={11}>Base income includes upkeep. Economy, taxes and bonuses change your final earnings.</Caption>
      </View>

      <AdvancedOptions title="More business options" summary="Managers, repairs, tenants and income details"
        initiallyOpen={!guided} forceOpen={!guided && tutorialStep === 4}>
      {owned && !owned.hasManager && <Btn3D label="Hire Manager" sublabel={formatMoney(def.managerCost)}
        material="green" fullWidth muted={!canHireManager} haptic="none"
        onPress={() => reportAction(() => hireManager(def.id), 'Manager hired', 'Hiring declined')} />}

      {/* ── Milestone ── */}
      {owned && nextMile && (
        <View>
          <View style={s.rowBetween}>
            <Label localize><GameLocalizedMessage2 message={"Milestone · {{v1}}/{{v2}}"} values={{v1: (count), v2: (nextMile)}} /></Label>
            <ValueSm localize size={12} ink="money"><GameLocalizedMessage2 message={"Next: {{v1}}×"} values={{v1: (getPropertyMilestoneMultiplier(def, nextMile))}} /></ValueSm>
          </View>
          <Bar3D
            value={mileProgress}
            material={material}
            height={20}
            label={`${nextMile - count} more to unlock`}
            style={s.barTop}
          />
        </View>
      )}

      {/* ── ROI ── */}
      {owned && (
        <View style={s.roiRow}>
          <Well style={s.flex1} contentStyle={s.roiCell}>
            <Label localize size={9}>Next Cost</Label>
            <Value size={15} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(buyCost)}</Value>
            {discount > 0 && rawBuyCost > buyCost && (
              <Caption size={10} style={{ textDecorationLine: 'line-through', opacity: 0.6 }}>{formatMoney(rawBuyCost)}</Caption>
            )}
          </Well>
          <Well style={s.flex1} contentStyle={s.roiCell}>
            <Label localize size={9}>Base Payback</Label>
            <Value size={15} ink="good" numberOfLines={1} adjustsFontSizeToFit>{formatETA(roiSeconds)}</Value>
          </Well>
        </View>
      )}

      {/* ── Maintenance ── */}
      {owned && hourlyMaint > 0 && (
        <Well contentStyle={s.roiRow}>
          <View style={s.statCol}>
            <Label localize size={9}>Maintenance / hr</Label>
            <Value localize size={15} ink="ambient"><GameLocalizedMessage2 message={"-{{v1}}/hr"} values={{v1: (formatMoney(hourlyMaint))}} /></Value>
          </View>
          <Divider3D />
          <View style={s.statCol}>
            <Label localize size={9}>Base Rate</Label>
            <ValueSm size={14} ink="warn">{(maintRate * 100).toFixed(0)}%</ValueSm>
          </View>
        </Well>
      )}

      {/* ── Income breakdown ── */}
      {bd && (
        <Panel flush title="Base Yield Breakdown" titleIcon={<Icon3D name="trending" size={18} material="paper" flat />}>
          <View style={s.breakdown}>
            <BreakdownRow label={`Base ${formatMoney(bd.base)}/s × ${bd.count} units`}   value={`${formatMoney(bd.baseTotal)}/s`} />
            <BreakdownRow label={`Upgrade Lv.${bd.upgradeLevel + 1} ×${bd.upgradeMult.toFixed(2)}`} value={`${formatMoney(bd.afterUpg)}/s`} active={bd.upgradeMult > 1} />
            <BreakdownRow label={`Manager bonus ×${bd.managerMult}`}                     value={`${formatMoney(bd.afterMgr)}/s`}   active={bd.managerMult > 1} />
            <BreakdownRow label={`Milestone (${bd.count} owned) ×${bd.milestoneMult}`}   value={`${formatMoney(bd.afterMile)}/s`}  active={bd.milestoneMult > 1} />
            {bd.isEnterprise            && <BreakdownRow label="Enterprise merger ×2" value={`${formatMoney(bd.afterEnt)}/s`} active />}
            {bd.maintenanceRate > 0     && <BreakdownRow label={`Maintenance (${(bd.maintenanceRate * 100).toFixed(0)}%)`} value={`-${formatMoney(bd.afterEnt - bd.total)}/s`} active />}
          </View>

          <Panel.Row>
            <View style={s.rowBetween}>
              <Label localize>Property Base Net</Label>
              <Value localize size={16} ink="money"><GameLocalizedMessage2 message={"{{v1}}/s"} values={{v1: (formatMoney(bd.total))}} /></Value>
            </View>
          </Panel.Row>
        </Panel>
      )}

      {owned?.hasManager && (
        <Well contentStyle={s.managed}>
          <Slot3D size={38} material="green" icon={<Icons.manager size={18} color="#FFFFFF" />} />
          <View style={s.shrink}>
            <ValueSm localize size={13} ink="good">Manager hired</ValueSm>
            <Caption localize size={11}>Auto-collects · 1.25× base income</Caption>
          </View>
        </Well>
      )}

      {owned?.count ? <TenantPanel propertyId={def.id} /> : null}
      {/* ── Condition & Renovations ── */}
      {owned && (
        <View style={{ marginTop: 16 }}>
          <T3D localize variant="heading" size={15} style={s.sectionHead}>Condition & Upkeep</T3D>
          <Panel padding={12}>
            {district && (
              <View style={{ marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Label>{districtDef?.name.toUpperCase()}</Label>
                  <ValueSm localize size={12} ink={districtIncomeMultiplier(district) >= 1 ? 'good' : 'bad'}><GameLocalizedMessage2 message={"{{v1}}% local yield"} values={{v1: (Math.round(districtIncomeMultiplier(district) * 100))}} /></ValueSm>
                </View>
                <Caption localize size={11} style={{ marginTop: 4 }}><GameLocalizedMessage2 message={"{{v1}}% occupancy · {{v2}}% morale · {{v3}}% demand"} values={{v1: (Math.round(district.occupancy)), v2: (Math.round(district.morale)), v3: (Math.round(district.demand))}} /></Caption>
              </View>
            )}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Label localize>Property Condition</Label>
              <ValueSm size={13} ink={(owned.condition ?? 100) < 50 ? 'bad' : 'primary'}>{Math.round(owned.condition ?? 100)}%</ValueSm>
            </View>
            <Bar3D value={(owned.condition ?? 100) / 100} material={(owned.condition ?? 100) < 50 ? 'red' : 'green'} height={12} />
            <Caption localize size={11} style={{ marginTop: 8 }}>
              Wear reduces direct income and gradually weakens district occupancy, morale and trust.
            </Caption>
            {(owned.condition ?? 100) < 100 && (
              <Caption localize size={10} ink="bad" style={{ marginTop: 4 }}><GameLocalizedMessage2 message={"Current penalty: -{{v1}}% income"} values={{v1: ((Math.max(0, 100 - (owned.condition ?? 100)) * 0.3).toFixed(1))}} /></Caption>
            )}
            {(owned.condition ?? 100) < 100 && (
              <Caption localize size={11} style={{ marginTop: 6 }}><GameLocalizedMessage2 message={"Estimated repair payback: {{v1}} at current base yield"} values={{v1: (formatETA(repairPayback))}} /></Caption>
            )}
            {!immersive && !urgentRefurbishment && condition < 100 && <Btn3D
              label={repair ? 'Refurbishing...' : 'Refurbish to 100%'}
              sublabel={repair ? 'Final condition applied after inspection' : `${formatMoney(refurbishCost)} · ${refurbishmentDurationMs(owned.condition ?? 100, def.id) / 1000}s`}
              material="blue"
              size="md"
              fullWidth
              disabled={busy}
              muted={!canRefurbish || (owned.condition ?? 100) >= 100}
              haptic="none"
              onPress={startRefurbishment}
              style={{ marginTop: 12 }}
            />}
            <Divider3D height={24} />
            <Label localize>MAINTENANCE POLICY</Label>
            <Caption localize size={11} style={{ marginTop: 4, marginBottom: 10 }}>
              Spend a share of income to slow wear and sustain workforce morale and local trust.
            </Caption>
            {(Object.keys(PROPERTY_CARE) as PropertyCarePolicy[]).map(policy => {
              const option = PROPERTY_CARE[policy];
              const selected = (owned.carePolicy ?? 'reactive') === policy;
              return (
                <Btn3D
                  key={policy}
                  label={`${selected ? '✓ ' : ''}${option.label}`}
                  sublabel={`${Math.round(option.incomeCostRate * 100)}% income cost · ${Math.round((1 - option.decayMultiplier) * 100)}% less wear`}
                  material={selected ? 'green' : 'blue'}
                  size="sm"
                  fullWidth
                  haptic="none"
                  onPress={() => {
                    if (!selected) reportAction(() => setPropertyCarePolicy(def.id, policy), `${option.label} care selected`, 'Policy change declined');
                  }}
                  style={{ marginTop: 6 }}
                />
              );
            })}
          </Panel>

          <View style={{ marginTop: 16 }}>
            <T3D localize variant="heading" size={15} style={s.sectionHead}>Marketing & Engagement</T3D>
            <Panel padding={12}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Label localize>Ad Campaign</Label>
                {campaignRemaining > 0 ? (
                  <ValueSm localize size={13} ink="good"><GameLocalizedMessage2 message={"{{v1}} left"} values={{v1: (formatETA(campaignRemaining / 1000))}} /></ValueSm>
                ) : (
                  <ValueSm localize size={13} ink="muted">INACTIVE</ValueSm>
                )}
              </View>
              <Caption localize size={11} style={{ marginBottom: 12 }}>
                Flash lifts local demand quickly. Brand builds lasting local trust. One campaign can run at a time.
              </Caption>
              {campaignRemaining > 0 && (
                <Caption localize size={11} ink="good" style={{ marginBottom: 10 }}><GameLocalizedMessage2 message={"{{v1}} active"} values={{v1: (getPropertyCampaign(owned.campaignGoal).label)}} /></Caption>
              )}
              <Btn3D
                label="Flash sale"
                sublabel={`${formatMoney(adCampaignCost)} · 3× for 1m · Local demand +4`}
                material="pink"
                size="md"
                fullWidth
                muted={!canRunAd || campaignRemaining > 0}
                haptic="none"
                onPress={() => launchCampaign('flash', !!canRunAd, adCampaignCost)}
              />
              <Btn3D
                label="Brand campaign"
                sublabel={`${formatMoney(brandCampaignCost)} · 1.5× for 5m · Local trust +5, global +2`}
                material="teal"
                size="md"
                fullWidth
                muted={!canRunBrand || campaignRemaining > 0}
                haptic="none"
                onPress={() => launchCampaign('brand', !!canRunBrand, brandCampaignCost)}
                style={{ marginTop: 8 }}
              />
            </Panel>
          </View>

          {availableRenovations.length > 0 && (
            <>
              <T3D localize variant="heading" size={15} style={[s.sectionHead, { marginTop: 16 }]}>Renovations</T3D>
              {availableRenovations.map((ren: any) => {
                const isOwnedRen = owned.renovationIds?.includes(ren.id);
                const canAffordRen = (money as any).gte ? (money as any).gte(ren.cost) : (money as any) >= ren.cost;
                return (
                  <Panel key={ren.id} padding={12} style={{ marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View>
                        <Value size={14}>{ren.name}</Value>
                        <Caption localize size={11}><GameLocalizedMessage message={"+{{v1}}% income"} values={{v1: (Math.round(ren.incomeBonusPct * 100))}} /></Caption>
                      </View>
                      {isOwnedRen ? (
                        <ValueSm localize size={13} ink="good">Installed</ValueSm>
                      ) : (
                        <Btn3D
                          label="Renovate"
                          sublabel={formatMoney(ren.cost)}
                          material="gold"
                          size="sm"
                          muted={!canAffordRen}
                          haptic="none"
                          onPress={() => reportAction(() => buyRenovation(def.id, ren.id), `${ren.name} installed`, 'Renovation declined')}
                        />
                      )}
                    </View>
                  </Panel>
                );
              })}
            </>
          )}
        </View>
      )}

      {owned && (
        <View style={{ marginTop: 16 }}>
          <T3D localize variant="heading" size={15} style={s.sectionHead}>Portfolio Management</T3D>
          <Panel padding={12}>
            <Caption localize size={11} style={{ marginBottom: 12 }}>
              {busy ? 'Sales are paused until current property work finishes.' : <GameLocalizedMessage message={"Liquidate assets for an immediate cash injection (80% value return). Max {{v1}} sales per click."} values={{v1: (playerLevel * 5)}} />}
            </Caption>
            <View style={s.rowBetween}>
              <Btn3D
                label="Sell x1"
                material="red"
                size="sm"
                style={s.flex1}
                disabled={busy}
                muted={owned.count < 1}
                onPress={() => setConfirmSell({id: def.id, qty: 1})}
              />
              <Btn3D
                label="Sell x5"
                material="red"
                size="sm"
                style={s.flex1}
                disabled={busy}
                muted={owned.count < 5}
                onPress={() => setConfirmSell({id: def.id, qty: 5})}
              />
              <Btn3D
                label="Sell Max"
                material="red"
                size="sm"
                style={s.flex1}
                disabled={busy}
                muted={owned.count < 1}
                onPress={() => setConfirmSell({id: def.id, qty: owned.count})}
              />
            </View>
          </Panel>
        </View>
      )}

      {/* ── Sub-businesses ── */}
      {subs.length > 0 && (
        <View ref={subSectionRef} collapsable={false}>
          <Label>
            <T3D localize variant="heading" size={15} style={s.sectionHead}>Sub-businesses</T3D> ({ownedSubCount}/{subs.length})
          </Label>

          {!owned ? (
            <Well contentStyle={s.lockedBox}>
              <Slot3D size={54} material="dim" locked icon={<Icons.locked size={26} color="#FFFFFF" />} />
              <Value localize size={15} align="center">Acquire property first</Value>
              <Caption localize align="center" size={12}>Sub-businesses unlock once you own this property</Caption>
            </Well>
          ) : (
            subs.map(sub => (
              <SubCard
                key={sub.id}
                def={sub}
                owned={ownedSubBusinesses[sub.id]}
                parentCount={count}
                parentTier={def.tier}
                money={money}
                onBuy={() => buySubBusiness(sub.id)}
                onUpgrade={() => upgradeSubBusiness(sub.id)}
              />
            ))
          )}
        </View>
      )}
      </AdvancedOptions>
      {confirmSell && (
        <ConfirmDialog
          visible={true}
          title="Confirm Sale"
          description={`Are you sure you want to sell ${confirmSell.qty}x ${def?.name}? You will receive 80% of the total cost spent on these specific properties.`}
          onConfirm={() => {
            const before = useGameStore.getState().money;
            const sold = sellProperty(confirmSell.id, confirmSell.qty);
            setConfirmSell(null);
            const received = sold ? useGameStore.getState().money.subtract(before).toNumber() : 0;
            toast.show(sold
              ? { variant: 'success', title: `${confirmSell.qty} sold`, subtitle: `+${formatMoney(received)}` }
              : { variant: 'error', title: 'Sale declined', subtitle: 'Check your holdings and sale limit' });
          }}
          onCancel={() => setConfirmSell(null)}
        />
      )}
    </Modal3D>
  );
}

/** Small material chip used in the hero row. */
function Pill({ label, material }: { label: string; material: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.pill}>
      <T3D localize variant="label" size={10} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

/** One multiplier step in the income breakdown. */
function BreakdownRow({ label, value, active = false }: { label: string; value: string; active?: boolean }) {
  const ink = useInk();
  return (
    <View style={s.bdRow}>
      <View style={[s.bdDot, { backgroundColor: active ? ink.good : ink.muted }]} />
      <Caption size={12} containerStyle={s.shrink} style={s.shrink} numberOfLines={1}>{label}</Caption>
      <ValueSm size={13} ink={active ? 'primary' : 'muted'}>{value}</ValueSm>
    </View>
  );
}

function LevelDots({ level, max }: { level: number; max: number }) {
  const ink = useInk();
  return <View style={s.levelDots}>
    {Array.from({ length: max }).map((_, i) => (
      <View key={i} style={[s.levelDot, { backgroundColor: i < level ? ink.good : ink.muted }]} />
    ))}
  </View>;
}

function SubCard({
  def, owned, parentCount, parentTier, money, onBuy, onUpgrade,
}: {
  def: SubBusinessDef; owned: OwnedSubBusiness | undefined;
  parentCount: number; parentTier: (typeof PROPERTY_CATALOG)[number]['tier'];
  money: any; onBuy: () => boolean; onUpgrade: () => boolean;
}) {
  const toast = useToast();
  const canBuy     = !owned && D(money).gte(def.cost);
  const canUpgrade = !!owned && owned.level < def.maxLevel && D(money).gte(owned.nextUpgradeCost);
  const isMax      = !!owned && owned.level >= def.maxLevel;
  const income = getSubBusinessBaseGrossPerSecond(def, owned?.level ?? 1, parentCount, parentTier);
  // ⚠️ `slate`, not `dim`. `skin.ts` defines `dim` as "locked / unaffordable",
  // and an unbought sub-business is neither — it is the thing this card exists
  // to sell you, with a live Buy button under it. Five `dim` slots inside a
  // `dim` well also have almost no tonal separation, so a property you had just
  // acquired opened on five identical dark slabs. Same misuse the Daily Bonus
  // calendar and the hero roster document; owned still reads as owned because
  // it takes the sub-business's own colour.
  const material: MaterialName = owned ? materialForColor(def.color, 'blue') : 'slate';

  return (
    <Panel padding={12}>
      <View style={s.subHead}>
        <Slot3D
          size={44}
          material={material}
          icon={<Icon3D name={def.glyph} size={22} material={glyphOn(material)} />}
        />
        <View style={s.shrink}>
          <Value localize size={15} ink={owned ? 'primary' : 'muted'} numberOfLines={1}>{def.name}</Value>
          <Caption localize size={11} numberOfLines={2}>{def.description}</Caption>
        </View>
      </View>

      <Well contentStyle={s.subStats} style={s.barTop}>
        <View style={s.subStatCell}>
          <Label localize size={9}>{owned ? 'Base / s' : 'Potential / s'}</Label>
          <ValueSm size={14} ink={owned ? 'good' : 'muted'}>{formatMoney(income)}</ValueSm>
        </View>
        <Divider3D />
        <View style={s.subStatCell}>
          <Label localize size={9}>Level</Label>
          <LevelDots level={owned?.level ?? 0} max={def.maxLevel} />
        </View>
      </Well>

      <View style={s.barTop}>
        {!owned ? (
          <Btn3D
            label="Acquire"
            sublabel={formatMoney(def.cost)}
            material="blue"
            size="sm"
            fullWidth
            muted={!canBuy}
            haptic="none"
            onPress={() => toast.show(onBuy()
              ? { variant: 'success', title: `${def.name} acquired`, subtitle: 'New income source active' }
              : { variant: 'error', title: 'Acquisition declined', subtitle: `Need ${formatMoney(def.cost)}` })}
          />
        ) : isMax ? (
          <Btn3D label="Max Level" material="gold" size="sm" fullWidth disabled />
        ) : (
          <Btn3D
            label="Upgrade"
            sublabel={formatMoney(owned.nextUpgradeCost)}
            material="green"
            size="sm"
            fullWidth
            muted={!canUpgrade}
            haptic="none"
            onPress={() => toast.show(onUpgrade()
              ? { variant: 'success', title: `${def.name} upgraded`, subtitle: `Level ${owned.level + 1}` }
              : { variant: 'error', title: 'Upgrade declined', subtitle: `Need ${formatMoney(owned.nextUpgradeCost)}` })}
          />
        )}
      </View>
    </Panel>
  );
}

const s = StyleSheet.create({
  inlineActions: { flexDirection: 'row', alignItems: 'stretch' },
  flex1:  { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  sectionHead: { marginTop: 8, marginBottom: 8 },

  hero:      { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroIcon:  { width: 68, height: 68, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  heroImage: { width: '100%', height: '100%' },
  pillRow:   { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 5 },
  pill:      { paddingHorizontal: 7, paddingVertical: 2 },

  incomeWell: { alignItems: 'center', paddingVertical: 12, gap: 2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  barTop:     { marginTop: 8 },

  roiRow:  { flexDirection: 'row', gap: 8 },
  roiCell: { alignItems: 'center', paddingVertical: 11, paddingHorizontal: 6, gap: 2 },
  statCol: { flex: 1, alignItems: 'center', gap: 2 },

  breakdown: { paddingHorizontal: 14, paddingVertical: 8 },
  bdRow:     { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 5 },
  bdDot:     { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },

  managed: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },

  subSection:  { gap: 10 },
  subHead:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  subStats:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8 },
  subStatCell: { flex: 1, alignItems: 'center', gap: 2 },
  levelDots:   { flexDirection: 'row', gap: 4 },
  levelDot:    { width: 8, height: 8, borderRadius: 4 },

  lockedBox: { alignItems: 'center', gap: 8, paddingVertical: 20, paddingHorizontal: 16 },

  actions: { gap: 8 },
  projectDecision: { gap: 7, paddingVertical: 8 },
});
