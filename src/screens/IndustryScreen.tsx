import React, { memo, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useGameStore } from '../store/gameStore';
import {
  INDUSTRY_FACILITIES, RAW_MATERIALS, FINISHED_GOODS, WAREHOUSE_TIERS,
  type OutputRoute, type RawMaterialId, type FacilityDef,
} from '../data/industry';
import {
  Panel, Well, Btn3D, Slot3D, Bar3D, Icon3D, Surface3D, Tabs3D,
  T3D, Value, ValueSm, Caption, Label,
  type MaterialName,
} from '../components/ui3d';
import { useToast } from '../components/ui';
import { fmt } from '../theme/tokens';
import { Icons } from '../theme/icons';
import { MegaProjectsContent } from './MegaProjectsScreen';

function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

// ── Warehouse Hub Panel ───────────────────────────────────────────────────────
const WarehouseHub = memo(function WarehouseHub() {
  const warehouseStock = useGameStore(s => s.warehouseStock || {});
  const warehouseTier = useGameStore(s => s.warehouseTier || 1);
  const upgradeWarehouse = useGameStore(s => s.upgradeWarehouse);
  const buyRawMaterial = useGameStore(s => s.buyRawMaterial);
  const getCapacity = useGameStore(s => s.getWarehouseCapacity);
  const getTotalItems = useGameStore(s => s.getWarehouseTotalItems);
  const money = useGameStore(s => s.money);
  const toast = useToast();

  const totalItems = getTotalItems ? getTotalItems() : 0;
  const capacity = getCapacity ? getCapacity() : 150;
  const pct = Math.min(1, totalItems / capacity);
  const nextTier = warehouseTier + 1;
  const nextTierDef = WAREHOUSE_TIERS.find(t => t.tier === nextTier);

  const canUpgrade = useGameStore(s => {
    if (!nextTierDef) return false;
    return typeof s.money === 'number' ? s.money >= nextTierDef.cost : (s.money as any).gte?.(nextTierDef.cost) ?? false;
  });

  return (
    <Panel padding={14} headerTone="gold" title="Central Industrial Warehouse"
      titleIcon={<Icon3D name="property" size={19} material="gold" flat />}>
      <View style={s.rowBetween}>
        <View style={s.shrink}>
          <ValueSm size={14}>Storage Tier {warehouseTier} / 5</ValueSm>
          <Caption size={11}>{totalItems} / {capacity} pallets stored</Caption>
        </View>
        {nextTierDef && (
          <Btn3D
            label={`Expand (${fmt(nextTierDef.cost)})`}
            material="blue"
            size="sm"
            muted={!canUpgrade}
            haptic="success"
            onPress={() => {
              const ok = upgradeWarehouse();
              if (ok) toast.show({ variant: 'success', title: 'Warehouse Expanded', subtitle: `Capacity increased to ${nextTierDef.capacity} units` });
              else toast.show({ variant: 'error', title: 'Insufficient Funds', subtitle: `Need ${fmt(nextTierDef.cost)}` });
            }}
          />
        )}
      </View>

      <Bar3D value={pct} material={pct >= 0.9 ? 'red' : pct >= 0.7 ? 'gold' : 'blue'} height={12} style={s.mt10}
        label={`${Math.round(pct * 100)}% Full`} />

      <T3D variant="heading" size={13} style={s.subSectionTitle}>Raw Materials</T3D>
      <View style={s.resourceGrid}>
          {(Object.keys(RAW_MATERIALS) as RawMaterialId[]).map(matId => {
            const mat = RAW_MATERIALS[matId];
            const count = warehouseStock[matId] || 0;
            const availableSpace = capacity - totalItems;
            const moneyNum = typeof money === 'number' ? money : (money as any).toNumber?.() ?? 0;
            const maxAffordable = Math.floor(moneyNum / mat.costPerUnit);
            const maxBuy = Math.max(0, Math.min(availableSpace, maxAffordable));

            return (
              <Well key={matId} style={s.resourceCard} contentStyle={s.resourceContent}>
                <View style={s.rowBetween}>
                  <View style={[s.row, { flex: 1 }]}>
                    <Slot3D size={32} material={mat.material} icon={<Icon3D name={mat.glyph} size={16} material={mat.material} />} />
                    <View style={s.shrink}>
                      <ValueSm size={13} numberOfLines={1}>{mat.name}</ValueSm>
                      <Caption size={10}>{count} in stock • ${mat.costPerUnit}/ea</Caption>
                    </View>
                  </View>
                  <View style={[s.row, { gap: 4 }]}>
                    <Btn3D
                      label="+10"
                      sublabel={fmt(mat.costPerUnit * 10)}
                      material="blue"
                      size="xs"
                      muted={maxBuy < 10}
                      onPress={() => {
                        const ok = buyRawMaterial(matId, 10);
                        if (ok) toast.show({ variant: 'success', title: `+10 ${mat.name}`, subtitle: `Purchased for ${fmt(mat.costPerUnit * 10)}` });
                        else toast.show({ variant: 'error', title: 'Cannot Order', subtitle: 'Not enough cash or space' });
                      }}
                    />
                    <Btn3D
                      label="+100"
                      sublabel={fmt(mat.costPerUnit * 100)}
                      material="indigo"
                      size="xs"
                      muted={maxBuy < 100}
                      onPress={() => {
                        const ok = buyRawMaterial(matId, 100);
                        if (ok) toast.show({ variant: 'success', title: `+100 ${mat.name}`, subtitle: `Purchased for ${fmt(mat.costPerUnit * 100)}` });
                        else toast.show({ variant: 'error', title: 'Cannot Order', subtitle: 'Not enough cash or space' });
                      }}
                    />
                    <Btn3D
                      label="Max"
                      sublabel={maxBuy > 0 ? fmt(mat.costPerUnit * maxBuy) : '—'}
                      material={maxBuy > 0 ? "gold" : "slate"}
                      size="xs"
                      muted={maxBuy === 0}
                      onPress={() => {
                        if (maxBuy <= 0) return;
                        const ok = buyRawMaterial(matId, maxBuy);
                        if (ok) toast.show({ variant: 'success', title: `+${maxBuy} ${mat.name}`, subtitle: `Purchased for ${fmt(mat.costPerUnit * maxBuy)}` });
                      }}
                    />
                  </View>
                </View>
              </Well>
            );
          })}
      </View>

      <T3D variant="heading" size={13} style={s.subSectionTitle}>Manufactured Goods in Storage</T3D>
      <View style={s.finishedRow}>
        {(Object.keys(FINISHED_GOODS) as (keyof typeof FINISHED_GOODS)[]).map(goodId => {
          const good = FINISHED_GOODS[goodId];
          const count = warehouseStock[goodId] || 0;
          return (
            <View key={goodId} style={s.finishedPill}>
              <Slot3D size={26} material={good.material} icon={<Icon3D name={good.glyph} size={14} material={good.material} />} />
              <View>
                <ValueSm size={12}>{count}</ValueSm>
                <Caption size={9} numberOfLines={1}>{good.name.split(' ')[0]}</Caption>
              </View>
            </View>
          );
        })}
      </View>
    </Panel>
  );
});

// ── Facility Card ─────────────────────────────────────────────────────────────
const FacilityCard = memo(function FacilityCard({ def }: { def: FacilityDef }) {
  const facility = useGameStore(s => s.facilities?.[def.id]);
  const buyFacility = useGameStore(s => s.buyFacility);
  const upgradeFacility = useGameStore(s => s.upgradeFacility);
  const toggleFacility = useGameStore(s => s.toggleFacility);
  const setRoute = useGameStore(s => s.setFacilityRoute);
  const playerLevel = useGameStore(s => s.xp ? Math.floor(Math.sqrt(s.xp / 100)) + 1 : 1);
  const toast = useToast();

  const isUnlocked = playerLevel >= def.unlockLevel;
  const isOwned = !!facility;
  const level = facility?.level || 0;
  const isActive = facility?.active ?? false;
  const currentRoute = facility?.route || def.supportedRoutes[0];

  const upgradeCost = isOwned ? Math.floor(def.baseCost * Math.pow(def.costMult, level)) : def.baseCost;

  const canAfford = useGameStore(s => {
    return typeof s.money === 'number' ? s.money >= upgradeCost : (s.money as any).gte?.(upgradeCost) ?? false;
  });

  if (!isUnlocked) {
    return (
      <Panel padding={12} headerTone="slate" style={s.mt10}>
        <View style={s.row}>
          <Slot3D size={44} material="dim" icon={<Icon3D name="locked" size={20} material="slate" />} />
          <View style={s.shrink}>
            <ValueSm size={14} ink="muted">{def.name}</ValueSm>
            <Caption size={11} ink="warn">Unlocks at Tycoon Level {def.unlockLevel}</Caption>
            <Caption size={10} ink="muted">Produces: {FINISHED_GOODS[def.outputGood]?.name} ({Math.round(def.tickDurationMs / 1000)}s cycle)</Caption>
          </View>
          <Chip label={`LVL ${def.unlockLevel}`} material="dim" />
        </View>
      </Panel>
    );
  }

  if (!isOwned) {
    const inputPreview = RAW_MATERIALS[def.inputMaterial];
    const outputPreview = FINISHED_GOODS[def.outputGood];
    return (
      <Panel padding={14} headerTone={def.material} style={s.mt10}>
        <View style={s.row}>
          <Slot3D size={46} material={def.material} icon={<Icon3D name={def.glyph} size={22} material={def.material} />} />
          <View style={s.shrink}>
            <ValueSm size={15}>{def.name}</ValueSm>
            <Caption size={11}>{def.desc}</Caption>
          </View>
        </View>

        {/* Recipe Preview */}
        <Well style={s.recipeWell} contentStyle={s.recipeContent}>
          <View style={s.recipeSide}>
            <Label size={9}>INPUT</Label>
            <ValueSm size={11}>{def.inputQtyPerTick}x {inputPreview?.name}</ValueSm>
          </View>
          <Icon3D name="arrowRight" size={14} material="paper" flat />
          <View style={s.recipeSide}>
            <Label size={9}>OUTPUT</Label>
            <ValueSm size={11} ink="good">{def.outputQtyPerTick}x {outputPreview?.name}</ValueSm>
          </View>
        </Well>

        <Caption size={10} ink="muted" style={s.mt4}>
          Cycle: {Math.round(def.tickDurationMs / 1000)}s per batch
        </Caption>

        <Btn3D
          label={`Construct Facility (${fmt(def.baseCost)})`}
          material={def.material}
          size="md"
          fullWidth
          muted={!canAfford}
          haptic="success"
          style={s.mt10}
          onPress={() => {
            const ok = buyFacility(def.id);
            if (ok) toast.show({ variant: 'success', title: `${def.name} Constructed`, subtitle: 'Ready for industrial production' });
            else toast.show({ variant: 'error', title: 'Insufficient Funds', subtitle: `Need ${fmt(def.baseCost)}` });
          }}
        />
      </Panel>
    );
  }

  const inputDef = RAW_MATERIALS[def.inputMaterial];
  const outputDef = FINISHED_GOODS[def.outputGood];
  const inputStock = useGameStore(s => (s.warehouseStock || {})[def.inputMaterial] || 0);
  const outputStock = useGameStore(s => (s.warehouseStock || {})[def.outputGood] || 0);
  const inputNeeded = def.inputQtyPerTick * level;

  return (
    <Panel padding={14} headerTone={isActive ? def.material : 'slate'} style={s.mt10}>
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D size={44} material={isActive ? def.material : 'slate'}
            icon={<Icon3D name={def.glyph} size={22} material={isActive ? def.material : 'slate'} />} />
          <View style={s.shrink}>
            <View style={s.rowCenter}>
              <ValueSm size={15}>{def.name}</ValueSm>
              <Chip label={`LVL ${level}`} material={def.material} />
            </View>
            <Caption size={11} ink={isActive ? 'good' : 'muted'}>
              {isActive ? '● Online & Processing' : '○ Standby / Offline'}
            </Caption>
          </View>
        </View>

        <Btn3D
          label={isActive ? 'Halt' : 'Start'}
          material={isActive ? 'slate' : 'green'}
          size="sm"
          onPress={() => toggleFacility(def.id)}
        />
      </View>

      {/* Production Timer */}
      <View style={s.mt10}>
        <View style={s.rowBetween}>
          <Label size={9}>PRODUCTION CYCLE ({Math.round(def.tickDurationMs / 1000)}s)</Label>
          {isActive ? (
            <ValueSm size={10} ink="primary">{Math.max(0, Math.ceil((def.tickDurationMs - (facility?.progressMs || 0)) / 1000))}s</ValueSm>
          ) : (
            <ValueSm size={10} ink="muted">Idle</ValueSm>
          )}
        </View>
        <Bar3D value={isActive ? (facility?.progressMs || 0) / def.tickDurationMs : 0} height={8} material={isActive ? def.material : 'slate'} style={s.mt4} />
      </View>

      {/* Input/Output recipe with live stock counts */}
      <Well style={s.recipeWell} contentStyle={s.recipeContent}>
        <View style={s.recipeSide}>
          <Label size={9}>INPUT / CYCLE</Label>
          <ValueSm size={12}>{inputNeeded}x {inputDef?.name}</ValueSm>
          <Caption size={9} ink={inputStock >= inputNeeded ? 'good' : 'bad'}>
            In stock: {inputStock}
          </Caption>
        </View>
        <Icon3D name="arrowRight" size={14} material="paper" flat />
        <View style={s.recipeSide}>
          <Label size={9}>OUTPUT / CYCLE</Label>
          <ValueSm size={12} ink="good">{def.outputQtyPerTick * level}x {outputDef?.name}</ValueSm>
          <Caption size={9} ink="muted">
            In stock: {outputStock}
          </Caption>
        </View>
      </Well>

      {/* Output Route selection */}
      <Label size={9} style={s.mt8}>SUPPLY ROUTING DESTINATION</Label>
      <View style={s.routeButtons}>
        {def.supportedRoutes.map(rt => {
          const isSelected = currentRoute === rt;
          const labelMap: Record<OutputRoute, string> = {
            export: 'Export (Cash)',
            domestic: 'Domestic (+Synergy)',
            military: 'Arsenal (Supplies)',
          };
          return (
            <Btn3D
              key={rt}
              label={labelMap[rt]}
              material={isSelected ? def.material : 'slate'}
              size="sm"
              style={s.flex1}
              onPress={() => setRoute(def.id, rt)}
            />
          );
        })}
      </View>

      <Well style={{ marginTop: 12, backgroundColor: 'rgba(0, 255, 128, 0.05)', borderColor: 'rgba(0, 255, 128, 0.2)', borderWidth: 1 }} contentStyle={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon3D name={currentRoute === 'domestic' ? 'upgrade' : currentRoute === 'export' ? 'money' : 'shield'} size={24} material={currentRoute === 'domestic' ? 'green' : currentRoute === 'export' ? 'gold' : 'red'} />
        <View style={{ flex: 1 }}>
          <ValueSm size={12} ink={currentRoute === 'domestic' ? 'good' : currentRoute === 'export' ? 'money' : 'bad'}>
            {currentRoute === 'domestic' ? 'Domestic Buff Active' : currentRoute === 'export' ? 'Export Revenue Active' : 'Military Supply Active'}
          </ValueSm>
          <Caption size={11}>
            {currentRoute === 'domestic' ? def.domesticBuffDesc : currentRoute === 'export' ? `Auto-sells output for +${fmt((outputDef?.baseExportValue ?? 50) * def.outputQtyPerTick * level)} per cycle` : 'Directly converts output into military defense supplies'}
          </Caption>
        </View>
      </Well>

      {/* Upgrade row */}
      <Btn3D
        label={`Upgrade to Lvl ${level + 1}`}
        sublabel={fmt(upgradeCost)}
        material="steel"
        size="md"
        fullWidth
        muted={!canAfford}
        haptic="success"
        style={s.mt10}
        onPress={() => {
          const ok = upgradeFacility(def.id);
          if (ok) toast.show({ variant: 'success', title: `${def.name} Upgraded`, subtitle: `Now operating at Level ${level + 1}` });
          else toast.show({ variant: 'error', title: 'Insufficient Funds', subtitle: `Need ${fmt(upgradeCost)}` });
        }}
      />
    </Panel>
  );
});

// ── Main Screen View ──────────────────────────────────────────────────────────
export function IndustryContent() {
  const [activeTab, setActiveTab] = useState<'manufacturing' | 'projects'>('manufacturing');

  const tabs = [
    { key: 'manufacturing', label: 'Factories', glyph: 'gear' as const },
    { key: 'projects',      label: 'Mega-Projects', glyph: 'empire' as const },
  ];

  return (
    <View style={s.flex1}>
      <View style={s.tabBarWrap}>
        <Tabs3D
          tabs={tabs}
          active={activeTab}
          onChange={k => setActiveTab(k as 'manufacturing' | 'projects')}
          material="orange"
        />
      </View>

      {activeTab === 'manufacturing' ? (
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <WarehouseHub />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, marginBottom: 2 }}>
            <Icon3D name="gear" size={16} material="orange" flat />
            <T3D variant="heading" size={15}>Global Manufacturing Hub</T3D>
          </View>
          <Caption size={12} ink="muted" style={{ marginBottom: 4 }}>
            Build massive industrial facilities and supply them with raw materials from your warehouse. 
          </Caption>
          <Caption size={12} ink="muted" style={{ marginBottom: 8 }}>
            You can dynamically route their production:
            • Export: Sells automatically for passive income.
            • Domestic: Retains goods to unlock massive permanent empire buffs.
            • Military: Converts goods directly into defense supplies.
          </Caption>

          {INDUSTRY_FACILITIES.map(def => (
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  subSectionTitle: { marginTop: 14, marginBottom: 6 },
  sectionHead: { marginTop: 16, marginBottom: 2 },
  resourceGrid: { flexDirection: 'column', gap: 8 },
  resourceCard: { padding: 10 },
  resourceContent: { padding: 4 },
  finishedRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  finishedPill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(255,255,255,0.06)', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 8, minWidth: 90 },
  recipeWell: { marginTop: 10, alignSelf: 'stretch' },
  recipeContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  recipeSide: { alignItems: 'flex-start', gap: 2 },
  routeButtons: { flexDirection: 'row', gap: 6, marginTop: 4 },
  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  bottomPad: { height: 24 },
});
