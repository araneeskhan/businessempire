import React, { useState, useMemo, memo, useCallback, useRef, useEffect, RefObject } from 'react';
import { useToast } from '../components/ui';
import { View, StyleSheet, ScrollView, Pressable, Image, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  useGameStore, PROPERTY_CATALOG, nextMilestone, getPriceMult,
  getRefurbishCost, getAdCampaignCost, type OwnedProperty,
} from '../store/gameStore';
import { PropertyWorkProgress } from '../components/PropertyWorkProgress';
import { refurbishmentDurationMs, propertyPurchaseDurationMs } from '../data/propertyWork';
import { getActivePropertyDiscount } from '../store/slices/propertiesSlice';
import { getPropertyHourlyMaintenance, getPropertyBaseNetPerSecond, getPropertyMilestoneMultiplier } from '../data/properties';
import { useScreenNow } from '../context/ClockContext';
import { PropertyDetailModal } from '../components/PropertyDetailModal';
import { LivingDistrictsPanel } from '../components/LivingDistrictsPanel';
import { MarketEventBanner } from '../components/MarketEventBanner';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import { fmt, fmtIPS } from '../theme/tokens';
import { Icons } from '../theme/icons';
import { TIER_GLYPH } from '../components/glyphs';
import {
  Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Surface3D, Tabs3D, Icon3D, Divider3D,
  T3D, Value, ValueSm, Caption, Label,
  materialForColor, inkOnDark, glyphOn, type MaterialName, type InkRole,
} from '../components/ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { useGuidedView } from '../hooks/useGuidedView';
import { PropertyDistrict } from '../components/properties/PropertyDistrict';
import type { PropertyLot } from '../data/propertyDistrict';

function workDuration(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
}

// ×NEXT = buy exactly enough to reach the next milestone
const BUY_OPTS = [
  { key: 'x1',   label: '×1',   n: 1  },
  { key: 'x5',   label: '×5',   n: 5  },
  { key: 'x10',  label: '×10',  n: 10 },
  { key: 'x25',  label: '×25',  n: 25 },
  { key: 'next', label: 'NEXT', n: -1 },
] as const;

// ── Property Card ─────────────────────────────────────────────────────────────
interface CardProps {
  def: typeof PROPERTY_CATALOG[0];
  owned: OwnedProperty | undefined;
  count: number;
  buyCost: number;
  rawBuyCost: number;
  income: number;
  buyCount: number;
  multiCost: number;
  rawMultiCost: number;
  discountPct: number;
  enterprises: string[];
  onPress: (id: string) => void;
  onBuy: (id: string, count: number) => void;
  /** Coachmark refs — only passed for the specific card being spotlit */
  outerRef?:  RefObject<View | null>;
  buyBtnRef?: RefObject<View | null>;
}

const PropertyCard = memo(function PropertyCard({
  def, owned, count, buyCost, rawBuyCost, income, buyCount, multiCost, rawMultiCost, discountPct,
  enterprises, onPress, onBuy, outerRef, buyBtnRef,
}: CardProps) {
  const { guided } = useGuidedView();
  const purchase = useGameStore(s => s.pendingPropertyPurchases[def.id]);
  const repair = useGameStore(s => s.propertyRefurbishments[def.id]);
  const upgrade = useGameStore(s => s.propertyUpgrades[def.id]);
  const busy = !!purchase || !!repair || !!upgrade;
  const totalCost = buyCount > 1 ? multiCost : buyCost;
  const rawTotalCost = buyCount > 1 ? rawMultiCost : rawBuyCost;
  const hasDiscount = !purchase && discountPct > 0 && rawTotalCost > totalCost;
  const canAfford = useGameStore(s => {
    const m = s.money;
    return typeof m === 'number' ? m >= buyCost : (m as any).gte?.(buyCost) ?? false;
  });
  const activeAdCampaigns = useGameStore(s => s.activeAdCampaigns || {});
  const now = useScreenNow(5_000);
  const toast = useToast();
  const canAffordThis = useGameStore(s => {
    const m = s.money;
    return typeof m === 'number' ? m >= totalCost : (m as any).gte?.(totalCost) ?? false;
  });
  const refurbishCost = useGameStore(s => {
    const existing = s.ownedProperties[def.id];
    return existing ? getRefurbishCost(def, existing, s) : 0;
  });
  const adCost = useGameStore(s => {
    const existing = s.ownedProperties[def.id];
    return existing ? getAdCampaignCost(def, existing, s) : 0;
  });
  const canAffordRefurbish = useGameStore(s => {
    const m = s.money;
    const existing = s.ownedProperties[def.id];
    const cost = existing ? getRefurbishCost(def, existing, s) : 0;
    return typeof m === 'number' ? m >= cost : (m as any).gte?.(cost) ?? false;
  });
  const canAffordAd = useGameStore(s => {
    const m = s.money;
    const existing = s.ownedProperties[def.id];
    const cost = existing ? getAdCampaignCost(def, existing, s) : 0;
    return typeof m === 'number' ? m >= cost : (m as any).gte?.(cost) ?? false;
  });

  const nextMile       = nextMilestone(count);
  const isOwned        = !!owned;
  const isEnterprise   = enterprises.includes(def.id);
  const milePct        = nextMile ? Math.min(count / nextMile, 1) : 0;
  const rawMaint = isOwned
    ? getPropertyHourlyMaintenance(def, count, owned?.upgradeLevel, owned?.hasManager) * (isEnterprise ? 2 : 1)
    : 0;

  const handlePress = useCallback(() => onPress(def.id), [onPress, def.id]);
  const handleBuy   = useCallback(() => onBuy(def.id, buyCount), [onBuy, def.id, buyCount]);

  // Each tier carries its own identity colour in the catalog.
  const material: MaterialName = isEnterprise
    ? 'gold'
    : isOwned ? materialForColor(def.color, 'blue')
    : canAfford ? 'blue'
    : 'dim';

  return (
    <View ref={outerRef} collapsable={false}>
      {/* No accessibilityRole="button" here: this card always renders a real
          "Buy" Btn3D (below) inside it. A role of "button" makes RN-Web emit
          an actual <button> element, and a <button> cannot contain another
          <button> — invalid HTML that throws a hydration error on web. The
          Pressable stays fully clickable and keyboard-focusable without it. */}
      <Pressable onPress={handlePress} accessibilityLabel={`${def.name} details`}>
        <Panel padding={12}>
          {/* ── Top row ── */}
          <View style={s.topRow}>
            <Slot3D
              size={52}
              material={material}
              icon={def.image
                ? <Image source={def.image} style={s.iconImage} resizeMode="cover" />
                : <Icon3D name={TIER_GLYPH[def.tier]} size={26} material={glyphOn(material)} />}
              qty={isOwned ? count : undefined}
            />

            <View style={s.nameBlock}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Value localize size={16} numberOfLines={1}>{def.name}</Value>
                {hasDiscount && (
                  <Surface3D material="gold" radius={6} depth={1} stroke={1} contentStyle={{ paddingHorizontal: 5, paddingVertical: 1 }}>
                    <T3D variant="label" size={9} ink="money" style={{ fontWeight: '700' }}>-{Math.round(discountPct * 100)}%</T3D>
                  </Surface3D>
                )}
              </View>
              {purchase && !isOwned
                ? <ValueSm localize size={12} ink="money">Ownership pending</ValueSm>
                : isOwned
                ? <Caption size={12}><GameLocalizedMessage message="×{{v1}} owned" values={{ v1: count }} />{isEnterprise && <> · <GameLocalizedMessage message="enterprise" /></>}</Caption>
                : canAfford
                  ? <ValueSm localize size={12} ink="good">Ready to buy</ValueSm>
                  : <Caption localize size={12}>Saving up…</Caption>}
            </View>

            {/* Explicit affordance — the card body opens the detail sheet, which
                was previously undiscoverable (see AUDIT N1). Deliberately has
                NO onPress: the surrounding Pressable already owns the action,
                and giving this one too nested <button> in <button> (invalid
                HTML on web) for an action the card itself already handled. */}
            <IconBtn3D
              icon={<Icons.chevronRight size={16} color="#FFFFFF" />}
              material={material}
              size={30}
              depth={3}
            />
          </View>

          {/* ── Stats ── */}
          <Well style={s.statsWell} contentStyle={s.statsRow}>
            <View style={s.statCol}>
              <Label localize size={9}>Base income / sec</Label>
              <ValueSm localize size={14} ink={isOwned ? 'good' : 'muted'}>
                {isOwned ? fmt(income) : purchase ? 'Not active yet' : `${fmt(def.baseIncome)}/s`}
              </ValueSm>
            </View>
            <Divider3D />
            {isOwned && rawMaint > 0 && (
              <>
                <View style={s.statCol}>
                  <Label localize size={9}>Maint / hr</Label>
                  <ValueSm size={13} ink="bad">-{fmt(rawMaint)}</ValueSm>
                </View>
                <Divider3D />
              </>
            )}
            <View style={s.statCol}>
              <Label localize size={9}>
                {purchase ? 'Paid / pending' : buyCount === -1
                  ? (nextMile ? <GameLocalizedMessage message={"Cost ×{{v1}}"} values={{v1: (nextMile - count)}} /> : 'Cost')
                  : buyCount > 1 ? <GameLocalizedMessage message={"Cost ×{{v1}}"} values={{v1: (buyCount)}} /> : 'Cost'}
              </Label>
              <ValueSm size={14} ink={purchase || canAffordThis ? 'money' : 'muted'}>{fmt(purchase?.cost ?? totalCost)}</ValueSm>
              {hasDiscount && (
                <Caption size={10} style={{ textDecorationLine: 'line-through', opacity: 0.6 }}>{fmt(rawTotalCost)}</Caption>
              )}
            </View>
          </Well>

          {/* ── Milestone ── */}
          {!guided && isOwned && nextMile && (
            <Bar3D
              value={milePct}
              material={material}
              height={18}
              label={`${count} / ${nextMile}  ·  ${getPropertyMilestoneMultiplier(def, nextMile)}× at ${nextMile}`}
              style={s.bar}
            />
          )}

          {/* ── Condition & Ads ── */}
          {!guided && isOwned && (() => {
              const campaignEndsAt = activeAdCampaigns[def.id] || 0;
              const hasAd = campaignEndsAt > now;
              const adRemaining = Math.max(0, Math.ceil((campaignEndsAt - now) / 1000));
              const condition = Math.floor(owned?.condition ?? 100);
              const isRefurbished = (owned?.condition ?? 100) >= 100;

              return (
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8, marginTop: 4 }}>
                  <Btn3D
                    label={hasAd ? 'Ads Active' : 'Run Ads (1m)'}
                    sublabel={hasAd ? `${adRemaining}s left` : fmt(adCost)}
                    material={hasAd ? 'green' : 'teal'}
                    size="sm"
                    block
                    style={{ flex: 1 }}
                    contentStyle={{ paddingHorizontal: 6 }}
                    muted={hasAd || !canAffordAd}
                    onPress={() => {
                      if (hasAd) {
                        toast.show({ variant: 'info', title: 'Ads Active', subtitle: `${adRemaining}s remaining on campaign` });
                        return;
                      }
                      if (!canAffordAd) {
                        toast.show({ variant: 'error', title: 'Cannot Run Ads', subtitle: `Need ${fmt(adCost)}` });
                        return;
                      }
                      const ok = useGameStore.getState().runAdCampaign(def.id);
                      if (ok) {
                        toast.show({ variant: 'success', title: 'Ad Campaign Started', subtitle: `${def.name} income x3 for 1 minute` });
                      } else {
                        toast.show({ variant: 'error', title: 'Cannot Run Ads', subtitle: 'Failed to start campaign' });
                      }
                    }}
                  />
                  <Btn3D
                    label={repair ? 'Refurbishing...' : condition < 100 ? `Refurbish (${condition}%)` : 'Refurbish'}
                    sublabel={repair ? 'Work underway' : `${fmt(refurbishCost)} · ${workDuration(refurbishmentDurationMs(owned?.condition ?? 100, def.id))}`}
                    material="gold"
                    size="sm"
                    block
                    style={{ flex: 1 }}
                    contentStyle={{ paddingHorizontal: 6 }}
                    disabled={busy}
                    muted={isRefurbished || !canAffordRefurbish}
                    onPress={() => {
                      if (isRefurbished) {
                        toast.show({ variant: 'info', title: 'Already 100%', subtitle: 'Property is in perfect condition' });
                        return;
                      }
                      if (!canAffordRefurbish) {
                        toast.show({ variant: 'error', title: 'Cannot Refurbish', subtitle: `Need ${fmt(refurbishCost)}` });
                        return;
                      }
                      const ok = useGameStore.getState().refurbishProperty(def.id);
                      if (ok) {
                        toast.show({ variant: 'success', title: 'Refurbishment started', subtitle: `${def.name} · ${workDuration(refurbishmentDurationMs(owned?.condition ?? 100, def.id))}` });
                      } else {
                        toast.show({ variant: 'error', title: 'Cannot Refurbish', subtitle: 'Failed to refurbish' });
                      }
                    }}
                  />
                </View>
              );
            })()}

          <PropertyWorkProgress propertyId={def.id} />

          {/* ── BUY ── */}
          <View ref={buyBtnRef} collapsable={false} style={s.bar}>
            <Btn3D
              label={purchase ? 'Buying...' : repair ? 'Repairs underway' : upgrade ? 'Improvements underway' : canAffordThis
                ? (buyCount === -1 && nextMile ? `Buy ×${nextMile - count} to milestone` : `Buy${buyCount > 1 ? ` ×${buyCount}` : ''}`)
                : 'Not enough cash'}
              sublabel={purchase ? `${purchase.quantity} pending · paid ${fmt(purchase.cost)}` : repair ? 'Available after refurbishment' : upgrade ? 'Available after improvements' : `${fmt(totalCost)}${hasDiscount ? ` (-${Math.round(discountPct * 100)}%)` : ''} / ${workDuration(propertyPurchaseDurationMs(def.id, count < 1))} closing`}
              material={buyCount === -1 ? 'gold' : hasDiscount ? 'gold' : 'blue'}
              size="md"
              fullWidth
              disabled={busy}
              muted={!canAffordThis}
              glow={!busy && canAffordThis && (buyCount === -1 || hasDiscount)}
              haptic="none"
              onPress={handleBuy}
            />
          </View>
        </Panel>
      </Pressable>
    </View>
  );
});

// ── Embedded Stats ────────────────────────────────────────────────────────────

function AffordableStat() {
  const count = useGameStore(s => {
    let c = 0;
    const money = s.money;
    const discount = getActivePropertyDiscount(s);
    for (const def of PROPERTY_CATALOG) {
      if (s.pendingPropertyPurchases[def.id] || s.propertyRefurbishments[def.id] || s.propertyUpgrades[def.id]) continue;
      const owned = s.ownedProperties[def.id];
      const rawCost = owned ? owned.nextCost : def.cost;
      const cost = Math.ceil(rawCost * (1 - discount));
      const canAfford = typeof money === 'number' ? money >= cost : (money as any).gte?.(cost) ?? false;
      if (canAfford) c++;
    }
    return c;
  });
  return <StatCell value={String(count)} label="Affordable" />;
}

function PropertyIncomeStat() {
  const income = useGameStore(s => s.incomePerSecond().toNumber());
  return <StatCell value={fmtIPS(income)} label="Empire / sec" ink="good" />;
}

// ── Embeddable content (no SafeAreaView) ─────────────────────────────────────
export const PropertiesContent = memo(function PropertiesContent({ onBack, onHome }: { onBack?: () => void; onHome?: () => void } = {}) {
  const { height: windowHeight } = useWindowDimensions();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [buyKey,     setBuyKey]     = useState<string>('x1');
  const { guided } = useGuidedView();
  const [allProperties, setAllProperties] = useState(false);
  const [view, setView] = useState('district');
  const buyOpt   = BUY_OPTS.find(o => o.key === buyKey) ?? BUY_OPTS[0];
  const buyCount = guided ? 1 : buyOpt.n;

  const ownedProperties = useGameStore(s => s.ownedProperties);
  const pendingPurchases = useGameStore(s => s.pendingPropertyPurchases);
  const pendingUnits = Object.values(pendingPurchases).reduce((sum, job) => sum + job.quantity, 0);
  const repairsInProgress = useGameStore(s => Object.keys(s.propertyRefurbishments).length);
  const upgradesInProgress = useGameStore(s => Object.keys(s.propertyUpgrades).length);
  const enterprises         = useGameStore(s => s.enterprises);
  const buyProperty         = useGameStore(s => s.buyProperty);
  const buyPropertyMultiple = useGameStore(s => s.buyPropertyMultiple);
  const tutorialStep        = useGameStore(s => s.tutorialStep);
  const advanceTutorial     = useGameStore(s => s.advanceTutorial);
  const tutorialMoney       = useGameStore(s => s.tutorialStep === 2 ? (typeof s.money === 'number' ? s.money : s.money.toNumber()) : 0);

  // Coachmark refs — registered globally so CoachmarkOverlay can measure them
  const buyBtnRef = useRef<View>(null);
  const cardRef   = useRef<View>(null);
  useRegisterCoachmark(view === 'list' && tutorialStep === 2 ? 'buy-first-property' : null, buyBtnRef);
  useRegisterCoachmark(view === 'list' && tutorialStep === 3 ? 'property-card' : null, cardRef);

  // Auto-advance step 2 → 3 when the first property is purchased
  const hasAnyOwned = useMemo(
    () => Object.values(ownedProperties).some(p => p.count > 0),
    [ownedProperties],
  );
  useEffect(() => {
    if (tutorialStep === 2 && hasAnyOwned) advanceTutorial();
  }, [tutorialStep, hasAnyOwned, advanceTutorial]);

  const totalProps = Object.values(ownedProperties).reduce((sum, p) => sum + p.count, 0);
  const ownedTypes = Object.values(ownedProperties).filter(p => p.count > 0).length;
  const propValue  = useMemo(() => PROPERTY_CATALOG.reduce((sum, def) => {
    const owned = ownedProperties[def.id];
    return sum + (owned ? def.cost * owned.count : 0);
  }, 0), [ownedProperties]);

  const totalDiscount = useGameStore(s => getActivePropertyDiscount(s));
  const refurbishmentJobs = useGameStore(s => s.propertyRefurbishments);
  const upgradeJobs = useGameStore(s => s.propertyUpgrades);
  const districtLots = useMemo<PropertyLot[]>(() => PROPERTY_CATALOG.map(def => {
    const property = ownedProperties[def.id];
    const job = pendingPurchases[def.id] ?? refurbishmentJobs[def.id] ?? upgradeJobs[def.id];
    return { id: def.id, name: def.name, tier: def.tier, count: property?.count ?? 0, level: property?.upgradeLevel ?? 0,
      condition: property?.condition ?? 100, cost: Math.ceil((property?.nextCost ?? def.cost) * (1 - totalDiscount)),
      income: property ? getPropertyBaseNetPerSecond(def, property, enterprises.includes(def.id)) : 0,
      work: pendingPurchases[def.id] ? 'purchase' : refurbishmentJobs[def.id] ? 'refurbish' : upgradeJobs[def.id] ? 'upgrade' : 'none',
      startedAt: job?.startedAt, completesAt: job?.completesAt };
  }), [ownedProperties, totalDiscount, enterprises, pendingPurchases, refurbishmentJobs, upgradeJobs]);
  const tutorialList = false;
  const districtView = view === 'district' && !tutorialList;

  const multiCost = useCallback((id: string, n: number): { total: number; rawTotal: number } => {
    const def       = PROPERTY_CATALOG.find(p => p.id === id)!;
    const tierIndex = PROPERTY_CATALOG.indexOf(def);
    const owned     = ownedProperties[id];
    let cost  = owned ? owned.nextCost : def.cost;
    let count = owned?.count ?? 0;
    let total = 0;
    let rawTotal = 0;
    for (let i = 0; i < n; i++) {
      rawTotal += cost;
      total += Math.ceil(cost * (1 - totalDiscount));
      cost = Math.ceil(cost * getPriceMult(tierIndex, count + i));
    }
    return { total, rawTotal };
  }, [ownedProperties, totalDiscount]);

  const handleSelect = useCallback((id: string) => setSelectedId(id), []);

  const list = useMemo(() => PROPERTY_CATALOG.map(def => {
    const owned      = ownedProperties[def.id];
    const count      = owned?.count ?? 0;
    const rawBuyCost = owned ? owned.nextCost : def.cost;
    const buyCost    = Math.ceil(rawBuyCost * (1 - totalDiscount));
    const income = owned ? getPropertyBaseNetPerSecond(def, owned, enterprises.includes(def.id)) : 0;
    return { def, owned, count, buyCost, rawBuyCost, income };
  }), [ownedProperties, enterprises, totalDiscount]);
  const visibleList = guided && !allProperties ? list.filter(item => item.count > 0
    || !!pendingPurchases[item.def.id]
    || list.filter(row => row.count === 0).slice(0, 2).includes(item)) : list;

  const handleBuy = useCallback((id: string, overrideCount?: number) => {
    const state = useGameStore.getState();
    if (state.pendingPropertyPurchases[id] || state.propertyRefurbishments[id] || state.propertyUpgrades[id]) {
      toast.show({ variant: 'info', title: 'Property work in progress', subtitle: 'Wait for the current job to finish' });
      return;
    }
    const n  = overrideCount ?? buyCount;
    const bought = n === 1 ? (buyProperty(id) ? 1 : 0) : buyPropertyMultiple(id, n);
    const name = PROPERTY_CATALOG.find(p => p.id === id)?.name ?? 'Property';
    const job = useGameStore.getState().pendingPropertyPurchases[id];
    const duration = job ? (job.completesAt - job.startedAt) / 1000 : 0;
    toast.show(bought === 0
      ? { variant: 'error', title: 'Purchase declined', subtitle: `Not enough cash for ${name}` }
      : bought < n
      ? { variant: 'warning', title: `${bought} of ${n} ordered`, subtitle: `${name} · ${duration}s closing · remaining units unaffordable` }
      : { variant: 'success', title: 'Closing started', subtitle: `${name} x${bought} · ${duration}s until handover` });
  }, [buyCount, buyProperty, buyPropertyMultiple, toast]);

  const renderItem = useCallback(({ item, index }: { item: typeof list[0]; index: number }) => {
    const { def, owned, count, buyCost, rawBuyCost, income } = item;
    const isNextMode = buyCount === -1;
    const cardCount  = isNextMode
      ? (nextMilestone(count) !== null ? nextMilestone(count)! - count : 25)
      : buyCount;
    const computedMulti = multiCost(def.id, cardCount);
    const cardMultiCost = cardCount > 1 ? computedMulti.total : buyCost;
    const cardRawCost   = cardCount > 1 ? computedMulti.rawTotal : rawBuyCost;

    // Step 2: BUY button on the first affordable unowned card
    const isFirstAffordable = tutorialStep === 2 && !owned
      && (typeof tutorialMoney === 'number' ? tutorialMoney >= buyCost : (tutorialMoney as any).gte?.(buyCost) ?? false)
      && list.slice(0, index).every(x => x.owned || (typeof tutorialMoney === 'number' ? tutorialMoney < x.buyCost : !(tutorialMoney as any).gte?.(x.buyCost)));
    // Step 3: the first owned property card
    const isFirstOwned = tutorialStep === 3 && !!owned
      && list.slice(0, index).every(x => !x.owned);

    return (
      <PropertyCard
        def={def} owned={owned} count={count} buyCost={buyCost} rawBuyCost={rawBuyCost} income={income}
        buyCount={cardCount}
        multiCost={cardMultiCost}
        rawMultiCost={cardRawCost}
        discountPct={totalDiscount}
        enterprises={enterprises}
        onPress={handleSelect}
        onBuy={handleBuy}
        buyBtnRef={isFirstAffordable ? buyBtnRef : undefined}
        outerRef={isFirstOwned ? cardRef : undefined}
      />
    );
  }, [buyCount, multiCost, tutorialStep, tutorialMoney, list, enterprises, handleSelect, handleBuy, totalDiscount]);

  if (districtView) return <View style={s.root}>
    <PropertyDistrict lots={districtLots} active={!selectedId} onSelect={handleSelect} onList={() => setView('list')} onBack={onBack} onHome={onHome} />
    {!!selectedId && <PropertyDetailModal propertyId={selectedId} immersive onClose={() => setSelectedId(null)} />}
  </View>;

  return (
    <SafeAreaView edges={onBack ? ['top'] : []} style={[s.root, s.listRoot]}>

      {/* ── Header ── */}
      <View style={s.header}>
        {/* Back · title · map toggle on one row, so the list starts higher (UI redesign). */}
        <View style={s.titleRow}>
          {onBack && <IconBtn3D size={40} material="steel" accessibilityLabel="Back" icon={<Icons.chevronLeft size={18} color="#FFFFFF" />} onPress={onBack} />}
          <View style={s.titleBlock}><Label localize>Real Estate</Label><T3D localize variant="display" size={24} numberOfLines={1}>Properties</T3D></View>
          {!tutorialList && <Btn3D label="3D district" material="teal" size="sm" onPress={() => setView('district')} />}
        </View>
        {guided && !districtView && <Caption localize size={12}>Buy a business, wait for it to open, then reinvest its income.</Caption>}
        {(pendingUnits > 0 || repairsInProgress > 0 || upgradesInProgress > 0) && (
          <Caption size={11} style={{ marginTop: 4 }}>
            {pendingUnits > 0 ? `${pendingUnits} ${pendingUnits === 1 ? 'unit' : 'units'} awaiting handover` : ''}
            {pendingUnits > 0 && repairsInProgress > 0 ? ' · ' : ''}
            {repairsInProgress > 0 ? `${repairsInProgress} refurbishment ${repairsInProgress === 1 ? 'job' : 'jobs'} underway` : ''}
            {upgradesInProgress > 0 ? `${pendingUnits > 0 || repairsInProgress > 0 ? ' · ' : ''}${upgradesInProgress} improvement ${upgradesInProgress === 1 ? 'job' : 'jobs'} underway` : ''}
          </Caption>
        )}

        {!guided && !districtView && <Tabs3D
          tabs={BUY_OPTS.map(o => ({ key: o.key, label: o.label }))}
          active={buyKey}
          onChange={setBuyKey}
          material="gold"
          style={s.buySelector}
        />}

        {(!districtView || windowHeight >= 600) && <View style={!districtView ? { padding: 8 } : undefined}>
          <View style={s.statsStrip}>
            <StatCell value={String(ownedTypes)}  label={`${totalProps} owned`} />
            <PropertyIncomeStat />
            <AffordableStat />
            <StatCell value={fmt(propValue)}      label="Prop value" ink="money" />
          </View>
        </View>}
      </View>

      {/* ── List ── */}
      <FlashList
        data={visibleList}
        keyExtractor={item => item.def.id}
        contentContainerStyle={s.list}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            {!guided && <><LivingDistrictsPanel /><MarketEventBanner /></>}
          </View>
        }
        ListFooterComponent={<View style={s.bottomPad}>
          {guided && <Btn3D label={allProperties ? 'Show fewer businesses' : 'Browse all businesses'}
            material="teal" onPress={() => setAllProperties(!allProperties)} />}
        </View>}
        renderItem={renderItem}
      />

      {/* Lazily mounted — a closed detail sheet should cost nothing. */}
      {!!selectedId && (
        <PropertyDetailModal propertyId={selectedId} immersive={districtView} onClose={() => setSelectedId(null)} />
      )}
    </SafeAreaView>
  );
});

/** One cell of the header stats strip. */
function StatCell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {
  return (
    <View style={s.statsCell}>
      <ValueSm size={14} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</ValueSm>
      <Label localize size={9} align="center" numberOfLines={1}>{label}</Label>
    </View>
  );
}

export default function PropertiesScreen() {
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <PropertiesContent />
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe: { flex: 1 },
  root: { flex: 1 },
  listRoot: { width: '100%', maxWidth: 960, alignSelf: 'center' },

  header:      { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, gap: 8 },
  titleRow:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleBlock:  { flex: 1, minWidth: 0 },
  buySelector: { marginTop: 4 },

  statsStrip: { flexDirection: 'row', alignItems: 'center' },
  statsCell:  { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 2 },

  list:      { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  bottomPad: { height: 32 },

  // Card
  topRow:    { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconImage: { width: '100%', height: '100%' },
  nameBlock: { flex: 1, minWidth: 0, gap: 2 },

  statsWell:   { marginTop: 10 },
  statsRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8 },
  statCol:     { flex: 1, alignItems: 'center', gap: 2 },

  bar:    { marginTop: 10 },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 },
});
