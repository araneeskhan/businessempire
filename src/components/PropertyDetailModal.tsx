import React, { useRef, useState } from 'react';
import { View, StyleSheet, Image } from 'react-native';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { playSfx } from '../lib/audio';
import {
  useGameStore, PROPERTY_CATALOG, GLOBAL_UPGRADES,
  OwnedSubBusiness, getMilestoneMultiplier, nextMilestone,
  getPriceMult, getPlayerLevel, getRefurbishCost, getAdCampaignCost,
} from '../store/gameStore';
import { getActivePropertyDiscount } from '../store/slices/propertiesSlice';
import { SYNERGIES } from '../data/synergies';
import { SubBusinessDef, getSubsForProperty } from '../data/subBusinesses';
import { formatMoney } from '../utils/formatMoney';
import { ConfirmDialog } from './ui';
import { getPropertyHourlyMaintenance, getMaintenanceRate } from '../data/properties';
import { Icons } from '../theme/icons';
import { TIER_GLYPH } from './glyphs';
import { D } from '../lib/num';
import {
  Modal3D, Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D, Icon3D,
  T3D, Value, ValueSm, Caption, Label,
  materialForColor, inkOnDark, glyphOn, type MaterialName,
} from './ui3d';

interface Props {
  propertyId: string | null;
  onClose: () => void;
}

// ── Income breakdown algorithm (unchanged) ──
function buildIncomeBreakdown(
  def: (typeof PROPERTY_CATALOG)[0],
  owned: ReturnType<typeof useGameStore.getState>['ownedProperties'][string] | undefined,
  ownedProperties: ReturnType<typeof useGameStore.getState>['ownedProperties'],
  purchasedUpgrades: string[],
  prestigeMultiplier: number,
  isEnterprise: boolean,
) {
  if (!owned) return null;

  const base           = def.baseIncome;
  const count          = owned.count;
  const upgradeLevel   = owned.upgradeLevel;
  const upgradeMult    = Math.pow(2, upgradeLevel);
  const managerMult    = owned.hasManager ? 2 : 1;
  const milestoneMult  = getMilestoneMultiplier(count);
  const enterpriseMult = isEnterprise ? 25 : 1;

  const globalMult = GLOBAL_UPGRADES
    .filter(u => purchasedUpgrades.includes(u.id))
    .reduce((acc, u) => acc * u.multiplier, 1);

  const synergyMult = SYNERGIES.reduce((acc, syn) => {
    const active = syn.requiredProperties.every(pid => ownedProperties[pid]);
    return active ? acc * syn.incomeMultiplier : acc;
  }, 1);

  const baseTotal  = base * count;
  const afterUpg   = baseTotal * upgradeMult;
  const afterMgr   = afterUpg * managerMult;
  const afterMile  = afterMgr * milestoneMult;
  const afterEnt   = afterMile * enterpriseMult;
  const afterGlob  = afterEnt * globalMult;
  const afterPrest = afterGlob * prestigeMultiplier;
  const total      = afterPrest * synergyMult;

  return {
    base, count, baseTotal,
    upgradeLevel, upgradeMult, afterUpg,
    managerMult, afterMgr,
    milestoneMult, afterMile,
    enterpriseMult, isEnterprise, afterEnt,
    globalMult, afterGlob,
    prestigeMultiplier, afterPrest,
    synergyMult, total,
  };
}

function formatETA(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return '∞';
  if (seconds < 60)    return `${Math.ceil(seconds)}s`;
  if (seconds < 3600)  return `${Math.floor(seconds / 60)}m ${Math.ceil(seconds % 60)}s`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ${Math.ceil((seconds % 3600) / 60)}m`;
  return `${Math.ceil(seconds / 86400)}d`;
}

export function PropertyDetailModal({ propertyId, onClose }: Props) {
  const [confirmSell, setConfirmSell] = useState<{id: string, qty: number} | null>(null);
  const money              = useGameStore(s => s.money);
  const ownedProperties    = useGameStore(s => s.ownedProperties);
  const ownedSubBusinesses = useGameStore(s => s.ownedSubBusinesses);
  const purchasedUpgrades  = useGameStore(s => s.purchasedUpgrades);
  const purchasedPrestigeUpgrades = useGameStore(s => s.purchasedPrestigeUpgrades);
  const prestigeMultiplier = useGameStore(s => s.prestigeMultiplier);
  const enterprises        = useGameStore(s => s.enterprises);
  const incomePerSecond    = useGameStore(s => s.incomePerSecond);
  const buyProperty        = useGameStore(s => s.buyProperty);
  const upgradeProperty    = useGameStore(s => s.upgradeProperty);
  const hireManager        = useGameStore(s => s.hireManager);
  const buySubBusiness     = useGameStore(s => s.buySubBusiness);
  const upgradeSubBusiness = useGameStore(s => s.upgradeSubBusiness);
  const refurbishProperty  = useGameStore(s => s.refurbishProperty);
  const buyRenovation      = useGameStore(s => s.buyRenovation);
  const runAdCampaign      = useGameStore(s => s.runAdCampaign);
  const sellProperty       = useGameStore(s => s.sellProperty);
  const activeAdCampaigns  = useGameStore(s => s.activeAdCampaigns || {});
  const propertySales      = useGameStore(s => s.propertySales || { count: 0, windowStart: 0 });
  const playerLevel        = useGameStore(s => getPlayerLevel(s.xp));

  const subSectionRef = useRef<View>(null);
  useRegisterCoachmark('sub-businesses', subSectionRef);

  const def   = PROPERTY_CATALOG.find(p => p.id === propertyId);
  const owned = propertyId ? ownedProperties[propertyId] : undefined;
  const subs  = propertyId ? getSubsForProperty(propertyId) : [];
  const ownedSubCount = subs.filter(sb => ownedSubBusinesses[sb.id]).length;

  if (!def || !propertyId) return null;

  // Dynamic import to avoid circular dependency
  const { RENOVATIONS } = require('../data/properties');
  const availableRenovations = RENOVATIONS ? RENOVATIONS.filter((r: any) => r.propertyTier === def.tier) : [];

  const isEnterprise   = enterprises.includes(def.id);
  const discount       = useGameStore(s => getActivePropertyDiscount(s));
  const rawBuyCost     = owned ? owned.nextCost : def.cost;
  const buyCost        = Math.ceil(rawBuyCost * (1 - discount));
  const canBuy         = (money as any).gte ? (money as any).gte(buyCost) : (money as any) >= buyCost;
  const canUpgrade     = owned ? ((money as any).gte ? (money as any).gte(owned.upgradeCost) : (money as any) >= owned.upgradeCost) : false;
  const canHireManager = owned && !owned.hasManager
    ? ((money as any).gte ? (money as any).gte(def.managerCost) : (money as any) >= def.managerCost)
    : false;

  const refurbishCost = owned ? getRefurbishCost(def, owned, { purchasedPrestigeUpgrades, purchasedUpgrades }) : 0;
  const canRefurbish = owned && ((money as any).gte ? (money as any).gte(refurbishCost) : (money as any) >= refurbishCost);
  const adCampaignCost = owned ? getAdCampaignCost(def, owned, { purchasedPrestigeUpgrades, purchasedUpgrades }) : 0;
  const canRunAd = owned && ((money as any).gte ? (money as any).gte(adCampaignCost) : (money as any) >= adCampaignCost);

  const bd = buildIncomeBreakdown(def, owned, ownedProperties, purchasedUpgrades, prestigeMultiplier, isEnterprise);

  const subIncome = subs.reduce((sum, sub) => {
    const o = ownedSubBusinesses[sub.id];
    if (!o) return sum;
    const globalMult = GLOBAL_UPGRADES.filter(u => purchasedUpgrades.includes(u.id)).reduce((a, u) => a * u.multiplier, 1);
    return sum + sub.baseIncome * Math.pow(2, o.level - 1) * globalMult * prestigeMultiplier;
  }, 0);

  const totalIncome = (bd?.total ?? 0) + subIncome;

  const count    = owned?.count ?? 0;
  const maintRate   = getMaintenanceRate(def.tier, count);
  const hourlyMaint = owned ? getPropertyHourlyMaintenance(def, count, owned.upgradeLevel, owned.hasManager) : 0;
  const nextMile = nextMilestone(count);
  const prevMile = (() => {
    const milestones = [0, 10, 25, 50, 100, 200, 300, 400];
    const idx = milestones.findIndex(m => m === nextMile);
    return idx > 0 ? milestones[idx - 1] : 0;
  })();
  const mileProgress = nextMile ? (count - prevMile) / (nextMile - prevMile) : 1;

  const ips        = incomePerSecond();
  const ipsNum     = typeof ips === 'number' ? ips : (ips as any).toNumber?.() ?? 0;
  const buyCostNum = typeof buyCost === 'number' ? buyCost : (buyCost as any).toNumber?.() ?? 0;
  const roiSeconds = ipsNum > 0 ? buyCostNum / ipsNum : Infinity;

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
      tone="steel"
      scrollable
      maxWidth={440}
      footer={
        <View style={s.actions}>
          <Btn3D
            label={owned ? 'Buy Unit' : 'Acquire'}
            sublabel={formatMoney(buyCost)}
            material={material}
            size="md"
            fullWidth
            muted={!canBuy}
            glow={canBuy}
            haptic="success"
            onPress={() => buyProperty(def.id)}
          />
          {owned && (
            <Btn3D
              label="Upgrade"
              sublabel={formatMoney(owned.upgradeCost)}
              material="blue"
              size="md"
              fullWidth
              muted={!canUpgrade}
              haptic="success"
              onPress={() => upgradeProperty(def.id)}
            />
          )}
          {owned && !owned.hasManager && (
            <Btn3D
              label="Hire Manager"
              sublabel={formatMoney(def.managerCost)}
              material="green"
              size="md"
              fullWidth
              muted={!canHireManager}
              haptic="success"
              onPress={() => hireManager(def.id)}
            />
          )}
        </View>
      }
    >
      {/* ── Hero ── */}
      <View style={s.hero}>
        <Surface3D
          material={material}
          radius={16}
          depth={4}
          stroke={2.5}
          grow={false}
          contentStyle={s.heroIcon}
        >
          {def.image
            ? <Image source={def.image} style={s.heroImage} resizeMode="cover" />
            : <Icon3D
                name={isEnterprise ? 'crown' : TIER_GLYPH[def.tier]}
                size={34}
                material={glyphOn(material)}
              />}
        </Surface3D>

        <View style={s.shrink}>
          <Label>{def.tier.replace('_', ' ')}</Label>
          {owned ? (
            <View style={s.pillRow}>
              <Pill label={`×${owned.count}`} material={material} />
              <Pill label={`LV ${owned.upgradeLevel + 1}`} material="blue" />
              {owned.hasManager && <Pill label="Auto" material="green" />}
              {isEnterprise && <Pill label="25×" material="gold" />}
            </View>
          ) : (
            <Caption size={12}>Not owned · acquire to start</Caption>
          )}
        </View>
      </View>

      <Well contentStyle={s.incomeWell}>
        <Label>Total Income / s</Label>
        <T3D variant="hero" size={28} ink="money" numberOfLines={1} adjustsFontSizeToFit>
          {formatMoney(totalIncome)}
        </T3D>
        {subIncome > 0 && <Caption size={11}>+{formatMoney(subIncome)} from subs</Caption>}
      </Well>

      {/* ── Milestone ── */}
      {owned && nextMile && (
        <View>
          <View style={s.rowBetween}>
            <Label>Milestone · {count}/{nextMile}</Label>
            <ValueSm size={12} ink="money">Next: {getMilestoneMultiplier(nextMile)}×</ValueSm>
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
            <Label size={9}>Next Cost</Label>
            <Value size={15} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(buyCost)}</Value>
            {discount > 0 && rawBuyCost > buyCost && (
              <Caption size={10} style={{ textDecorationLine: 'line-through', opacity: 0.6 }}>{formatMoney(rawBuyCost)}</Caption>
            )}
          </Well>
          <Well style={s.flex1} contentStyle={s.roiCell}>
            <Label size={9}>Payback</Label>
            <Value size={15} ink="good" numberOfLines={1} adjustsFontSizeToFit>{formatETA(roiSeconds)}</Value>
          </Well>
        </View>
      )}

      {/* ── Maintenance ── */}
      {owned && hourlyMaint > 0 && (
        <Well contentStyle={s.roiRow}>
          <View style={s.statCol}>
            <Label size={9}>Maintenance / hr</Label>
            <Value size={15} ink="ambient">-{formatMoney(hourlyMaint)}/hr</Value>
          </View>
          <View style={s.statDivider} />
          <View style={s.statCol}>
            <Label size={9}>Effective Rate</Label>
            <ValueSm size={14} ink="warn">{(maintRate * 100).toFixed(0)}%</ValueSm>
          </View>
        </Well>
      )}

      {/* ── Income breakdown ── */}
      {bd && (
        <Panel flush title="Income Breakdown" titleIcon={<Icons.chart size={18} color="#FFFFFF" />}>
          <View style={s.breakdown}>
            <BreakdownRow label={`Base ${formatMoney(bd.base)}/s × ${bd.count} units`}   value={`${formatMoney(bd.baseTotal)}/s`} />
            <BreakdownRow label={`Upgrade Lv.${bd.upgradeLevel + 1} ×${bd.upgradeMult}`} value={`${formatMoney(bd.afterUpg)}/s`}   active={bd.upgradeMult > 1} />
            <BreakdownRow label={`Manager bonus ×${bd.managerMult}`}                     value={`${formatMoney(bd.afterMgr)}/s`}   active={bd.managerMult > 1} />
            <BreakdownRow label={`Milestone (${bd.count} owned) ×${bd.milestoneMult}`}   value={`${formatMoney(bd.afterMile)}/s`}  active={bd.milestoneMult > 1} />
            {bd.isEnterprise            && <BreakdownRow label="Enterprise merger ×25"                          value={`${formatMoney(bd.afterEnt)}/s`}   active />}
            {bd.globalMult > 1          && <BreakdownRow label={`Global upgrades ×${bd.globalMult.toFixed(2)}`}  value={`${formatMoney(bd.afterGlob)}/s`}  active />}
            {bd.prestigeMultiplier > 1  && <BreakdownRow label={`Prestige ×${bd.prestigeMultiplier}`}            value={`${formatMoney(bd.afterPrest)}/s`} active />}
            {bd.synergyMult > 1         && <BreakdownRow label={`Synergy bonus ×${bd.synergyMult.toFixed(1)}`}   value={`${formatMoney(bd.total)}/s`}      active />}
            {hourlyMaint > 0            && <BreakdownRow label={`Operating Maintenance (${(maintRate * 100).toFixed(0)}%)`} value={`-${formatMoney(hourlyMaint)}/hr`} active />}
          </View>

          <Panel.Row>
            <View style={s.rowBetween}>
              <Label>Total Base Income</Label>
              <Value size={16} ink="money">{formatMoney(bd.total)}/s</Value>
            </View>
          </Panel.Row>
        </Panel>
      )}

      {owned?.hasManager && (
        <Well contentStyle={s.managed}>
          <Slot3D size={38} material="green" icon={<Icons.manager size={18} color="#FFFFFF" />} />
          <View style={s.shrink}>
            <ValueSm size={13} ink="good">Manager hired</ValueSm>
            <Caption size={11}>Auto-collects • ×2 income</Caption>
          </View>
        </Well>
      )}

      {/* ── Condition & Renovations ── */}
      {owned && (
        <View style={{ marginTop: 16 }}>
          <T3D variant="heading" size={15} style={s.sectionHead}>Condition & Upkeep</T3D>
          <Panel padding={12}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Label>Property Condition</Label>
              <ValueSm size={13} ink={(owned.condition ?? 100) < 50 ? 'bad' : 'primary'}>{Math.round(owned.condition ?? 100)}%</ValueSm>
            </View>
            <Bar3D value={(owned.condition ?? 100) / 100} material={(owned.condition ?? 100) < 50 ? 'red' : 'green'} height={12} />
            <Caption size={11} style={{ marginTop: 8 }}>
              ⚠️ Properties degrade over time. Below 50% = income penalty!
            </Caption>
            {(owned.condition ?? 100) < 95 && (
              <Caption size={10} ink="bad" style={{ marginTop: 4 }}>
                Current penalty: -{Math.round(Math.max(0, 100 - (owned.condition ?? 100)) * 0.5)}% income
              </Caption>
            )}
            <Btn3D
              label={`🔧 Refurbish to 100%`}
              sublabel={`${formatMoney(refurbishCost)} · Restores full income`}
              material="blue"
              size="md"
              fullWidth
              muted={!canRefurbish || (owned.condition ?? 100) >= 95}
              onPress={() => refurbishProperty(def.id)}
              style={{ marginTop: 12 }}
            />
          </Panel>

          <View style={{ marginTop: 16 }}>
            <T3D variant="heading" size={15} style={s.sectionHead}>Marketing & Engagement</T3D>
            <Panel padding={12}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Label>Ad Campaign</Label>
                {activeAdCampaigns[def.id] && activeAdCampaigns[def.id] > Date.now() ? (
                  <ValueSm size={13} ink="good">ACTIVE</ValueSm>
                ) : (
                  <ValueSm size={13} ink="muted">INACTIVE</ValueSm>
                )}
              </View>
              <Caption size={11} style={{ marginBottom: 12 }}>
                Run an aggressive ad campaign to temporarily 3x this property tier's income for 1 minute!
              </Caption>
              <Btn3D
                label="Launch Ad Campaign"
                sublabel={`${formatMoney(adCampaignCost)} · 1m`}
                material="pink"
                size="md"
                fullWidth
                muted={!canRunAd || Boolean(activeAdCampaigns[def.id] && activeAdCampaigns[def.id] > Date.now())}
                onPress={() => runAdCampaign(def.id)}
              />
            </Panel>
          </View>

          {availableRenovations.length > 0 && (
            <>
              <T3D variant="heading" size={15} style={[s.sectionHead, { marginTop: 16 }]}>Renovations</T3D>
              {availableRenovations.map((ren: any) => {
                const isOwnedRen = owned.renovationIds?.includes(ren.id);
                const canAffordRen = (money as any).gte ? (money as any).gte(ren.cost) : (money as any) >= ren.cost;
                return (
                  <Panel key={ren.id} padding={12} style={{ marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View>
                        <Value size={14}>{ren.name}</Value>
                        <Caption size={11}>+{Math.round(ren.incomeBonusPct * 100)}% income</Caption>
                      </View>
                      {isOwnedRen ? (
                        <ValueSm size={13} ink="good">Installed</ValueSm>
                      ) : (
                        <Btn3D
                          label="Renovate"
                          sublabel={formatMoney(ren.cost)}
                          material="gold"
                          size="sm"
                          muted={!canAffordRen}
                          onPress={() => buyRenovation(def.id, ren.id)}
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
          <T3D variant="heading" size={15} style={s.sectionHead}>Portfolio Management</T3D>
          <Panel padding={12}>
            <Caption size={11} style={{ marginBottom: 12 }}>
              Liquidate assets for an immediate cash injection (80% value return). Max {playerLevel * 5} sales per click.
            </Caption>
            <View style={s.rowBetween}>
              <Btn3D
                label="Sell x1"
                material="red"
                size="sm"
                style={s.flex1}
                muted={owned.count < 1}
                onPress={() => setConfirmSell({id: def.id, qty: 1})}
              />
              <Btn3D
                label="Sell x5"
                material="red"
                size="sm"
                style={s.flex1}
                muted={owned.count < 5}
                onPress={() => setConfirmSell({id: def.id, qty: 5})}
              />
              <Btn3D
                label="Sell Max"
                material="red"
                size="sm"
                style={s.flex1}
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
            <T3D variant="heading" size={15} style={s.sectionHead}>Sub-businesses</T3D> ({ownedSubCount}/{subs.length})
          </Label>

          {!owned ? (
            <Well contentStyle={s.lockedBox}>
              <Slot3D size={54} material="dim" locked icon={<Icons.locked size={26} color="#FFFFFF" />} />
              <Value size={15} align="center">Acquire property first</Value>
              <Caption align="center" size={12}>Sub-businesses unlock once you own this property</Caption>
            </Well>
          ) : (
            subs.map(sub => (
              <SubCard
                key={sub.id}
                def={sub}
                owned={ownedSubBusinesses[sub.id]}
                money={money}
                onBuy={() => buySubBusiness(sub.id)}
                onUpgrade={() => upgradeSubBusiness(sub.id)}
              />
            ))
          )}
        </View>
      )}
      {confirmSell && (
        <ConfirmDialog
          visible={true}
          title="Confirm Sale"
          description={`Are you sure you want to sell ${confirmSell.qty}x ${def?.name}? You will receive 80% of the total cost spent on these specific properties.`}
          onConfirm={() => {
            sellProperty(confirmSell.id, confirmSell.qty);
            setConfirmSell(null);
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
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

/** One multiplier step in the income breakdown. */
function BreakdownRow({ label, value, active = false }: { label: string; value: string; active?: boolean }) {
  return (
    <View style={s.bdRow}>
      <View style={[s.bdDot, { backgroundColor: active ? inkOnDark.good : 'rgba(255,255,255,0.20)' }]} />
      <Caption size={12} containerStyle={s.shrink} style={s.shrink} numberOfLines={1}>{label}</Caption>
      <ValueSm size={13} ink={active ? 'primary' : 'muted'}>{value}</ValueSm>
    </View>
  );
}

function SubCard({
  def, owned, money, onBuy, onUpgrade,
}: {
  def: SubBusinessDef; owned: OwnedSubBusiness | undefined;
  money: any; onBuy: () => void; onUpgrade: () => void;
}) {
  const canBuy     = !owned && D(money).gte(def.cost);
  const canUpgrade = !!owned && owned.level < def.maxLevel && D(money).gte(owned.nextUpgradeCost);
  const isMax      = !!owned && owned.level >= def.maxLevel;
  const income     = owned ? def.baseIncome * Math.pow(2, owned.level - 1) : def.baseIncome;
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
          <Value size={15} ink={owned ? 'primary' : 'muted'} numberOfLines={1}>{def.name}</Value>
          <Caption size={11} numberOfLines={2}>{def.description}</Caption>
        </View>
      </View>

      <Well contentStyle={s.subStats} style={s.barTop}>
        <View style={s.subStatCell}>
          <Label size={9}>{owned ? 'Income / s' : 'Base Income'}</Label>
          <ValueSm size={14} ink={owned ? 'good' : 'muted'}>{formatMoney(income)}</ValueSm>
        </View>
        <View style={s.subDivider} />
        <View style={s.subStatCell}>
          <Label size={9}>Level</Label>
          <View style={s.levelDots}>
            {Array.from({ length: def.maxLevel }).map((_, i) => (
              <View
                key={i}
                style={[
                  s.levelDot,
                  i < (owned?.level ?? 0)
                    ? { backgroundColor: inkOnDark.good }
                    : { backgroundColor: 'rgba(255,255,255,0.18)' },
                ]}
              />
            ))}
          </View>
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
            haptic="success"
            onPress={onBuy}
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
            haptic="success"
            onPress={onUpgrade}
          />
        )}
      </View>
    </Panel>
  );
}

const s = StyleSheet.create({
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
  statDivider: { width: 1.5, height: 26, backgroundColor: 'rgba(255,255,255,0.12)' },

  breakdown: { paddingHorizontal: 14, paddingVertical: 8 },
  bdRow:     { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 5 },
  bdDot:     { width: 8, height: 8, borderRadius: 4, flexShrink: 0 },

  managed: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },

  subSection:  { gap: 10 },
  subHead:     { flexDirection: 'row', alignItems: 'center', gap: 12 },
  subStats:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8 },
  subStatCell: { flex: 1, alignItems: 'center', gap: 2 },
  subDivider:  { width: 1.5, height: 26, backgroundColor: 'rgba(255,255,255,0.12)' },
  levelDots:   { flexDirection: 'row', gap: 4 },
  levelDot:    { width: 8, height: 8, borderRadius: 4 },

  lockedBox: { alignItems: 'center', gap: 8, paddingVertical: 20, paddingHorizontal: 16 },

  actions: { gap: 8 },
});
