import React, { memo, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { ArrowLeft, ArrowRight, Boxes, Factory, LockKeyhole, Map, Package, ShoppingCart, Truck, Warehouse } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../store/gameStore';
import { getPlayerLevel } from '../data/properties';
import { INDUSTRY_FACILITIES, RAW_MATERIALS, FINISHED_GOODS, WAREHOUSE_TIERS, type FacilityDef, type FinishedGoodId, type OutputRoute, type RawMaterialId } from '../data/industry';
import { facilityStatus, industryRestockPlan, industryRouteBenefit } from '../data/industryPlanning';
import { DeskButton, DeskCaption, DeskLabel, DeskPanel, DeskProgress, DeskTabs, DeskTitle, DeskValue, useDeskPalette } from '../components/ui/ManagementUI';
import { ConfirmDialog, useToast } from '../components/ui';
import { IndustryPlant } from '../components/IndustryPlant';
import { Btn3D, IconBtn3D, Modal3D, T3D, Well } from '../components/ui3d';
import { IndustryDistrict, type IndustryManagementTab } from '../components/industry/IndustryDistrict';
import { useFacilityBack } from '../hooks/useFacilityBack';
import { OperationsModal } from '../components/EmpireOperations';
import { fmt } from '../theme/tokens';
import { MegaProjectsContent } from './MegaProjectsScreen';
import { AdRescueButton } from '../components/AdRescueButton';
import { useBannerPlacement } from '../hooks/useBannerPlacement';
import { FeatureGuide } from '../components/FeatureGuide';
import { useScreenNow } from '../context/ClockContext';
import { industryUpgradeDurationMs } from '../store/slices/industrySlice';

function workTime(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return seconds >= 60 ? `${Math.floor(seconds / 60)}m ${seconds % 60}s` : `${seconds}s`;
}

type IndustryTab = 'factories' | 'warehouse' | 'projects';
type WarehouseSale = { good: FinishedGoodId; qty: number };
const routeNames: Record<OutputRoute, string> = { export: 'Export', domestic: 'Domestic', military: 'Military' };
const statusNames = { unbuilt: 'UNBUILT', paused: 'PAUSED', inputs: 'NEEDS INPUTS', storage: 'STORAGE BLOCKED', running: 'PRODUCING' };

export function IndustryContent({onBack,onHome}:{onBack?:()=>void;onHome?:()=>void}={}) {
  const [management,setManagement]=useState<IndustryManagementTab|null>(null),[selected,setSelected]=useState<string|null>(null),[freight,setFreight]=useState(false);
  useFacilityBack(!!management,()=>setManagement(null));
  const exportBonus=useGameStore(s=>s.getMegaProjectBuffs().exportPriceBonusPct??0),def=INDUSTRY_FACILITIES.find(site=>site.id===selected);
  if(management)return <SafeAreaView style={s.flex} edges={['top']}><View style={s.managementHeader}><IconBtn3D size={40} material="steel" accessibilityLabel="Back" icon={<ArrowLeft size={19} color="#F2E7BF"/>} onPress={()=>setManagement(null)}/><T3D localize variant="heading" size={20} containerStyle={s.flex}>Heavy Industry</T3D><IconBtn3D size={40} material="teal" accessibilityLabel="3D hub" icon={<Map size={19} color="#F2E7BF"/>} onPress={()=>setManagement(null)}/></View><IndustryManagementContent key={management} initialTab={management}/></SafeAreaView>;
  return <View style={s.flex}><IndustryDistrict active={!selected&&!freight} onOpenFactory={setSelected} onManage={setManagement} onFreight={()=>setFreight(true)} onBack={onBack} onHome={onHome}/>
    {!!def&&<Modal3D visible onClose={()=>setSelected(null)} title={def.name} headerTone={def.material} scrollable maxWidth={460}>
      <FacilityCard def={def} exportBonus={exportBonus} embedded/>
      <Btn3D label="Open warehouse" material="teal" onPress={()=>{setSelected(null);setManagement('warehouse');}}/>
    </Modal3D>}
    {freight&&<OperationsModal initialSection="deliveries" onClose={()=>setFreight(false)}/>}
  </View>;
}
export function IndustryManagementContent({initialTab='factories'}:{initialTab?:IndustryTab}={}) {
  const [tab, setTab] = useState<IndustryTab>(initialTab), [filter, setFilter] = useState('all'), [freight, setFreight] = useState(false);
  useBannerPlacement(tab === 'warehouse' ? 'warehouse' : null);
  const [sale, setSale] = useState<WarehouseSale | null>(null), toast = useToast();
  const palette = useDeskPalette();
  const state = useGameStore(useShallow(s => ({ facilities: s.facilities, stock: s.warehouseStock, tier: s.warehouseTier, earned: s.totalIndustryEarned,
    capacity: s.getWarehouseCapacity(), xp: s.xp, exportBonus: s.getMegaProjectBuffs().exportPriceBonusPct ?? 0 })));
  const total = Object.values(state.stock).reduce((sum, qty) => sum + qty, 0), level = getPlayerLevel(state.xp);
  const sites = useMemo(() => INDUSTRY_FACILITIES.map(def => ({ def, facility: state.facilities[def.id], status: facilityStatus(def, state.facilities[def.id], state.stock, state.capacity, total) })),
    [state.facilities, state.stock, state.capacity, total]);
  const owned = sites.filter(site => site.facility), blocked = owned.filter(site => site.status === 'inputs' || site.status === 'storage'), producing = owned.filter(site => site.status === 'running');
  const shown = sites.filter(site => filter === 'all' || filter === 'owned' && site.facility || filter === 'blocked' && (site.status === 'inputs' || site.status === 'storage'));
  return <View style={s.flex}>
    <View style={s.tabBar}>
    <DeskTabs tabs={[...(initialTab === 'factories' ? [{ key: 'factories', label: 'Factories', badge: blocked.length }] : []), { key: 'warehouse', label: 'Warehouse' }, { key: 'projects', label: 'Mega-projects' }]}
      active={tab} onChange={key => setTab(key as IndustryTab)} />
    </View>
    {tab === 'projects' ? <MegaProjectsContent onOpenIndustry={() => setTab('factories')} /> : <ScrollView key={tab} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={s.body}>
        <FeatureGuide message="Open a factory. Buy its required materials in the warehouse. Choose where its goods go." />
        <DeskPanel title={tab === 'factories' ? 'Heavy Industry' : 'Central Warehouse'} headerTone="gold" titleIcon={<Factory size={20} color="#FFFFFF" />}>
        <View style={s.row}><View style={s.flex}><DeskTitle size={18}>{tab === 'factories' ? 'Production network' : 'Storage & supply'}</DeskTitle>
          <DeskCaption size={11}>{tab === 'factories' ? owned.length + ' commissioned / Tycoon level ' + level : 'Tier ' + state.tier + ' / ' + WAREHOUSE_TIERS.length}</DeskCaption></View>
          <View style={s.art}><IndustryPlant /></View></View>
        <View style={s.metrics}><Metric label="PRODUCING" value={String(producing.length)} good /><Metric label="BLOCKED LINES" value={String(blocked.length)} warn={blocked.length > 0} />
          <Metric label="FREE PALLETS" value={Math.max(0, state.capacity - total).toLocaleString()} /><Metric label="EXPORT RECEIPTS" value={fmt(state.earned)} /></View>
        <View style={s.row}><Warehouse size={14} color={palette.blue} /><DeskCaption size={11}>{total.toLocaleString()} / {state.capacity.toLocaleString()} pallets occupied</DeskCaption>
          <View style={s.flex} /><DeskCaption size={10}>{Math.round(total / state.capacity * 100)}%</DeskCaption></View>
        <DeskProgress value={total / state.capacity} tone={total >= state.capacity ? 'bad' : total / state.capacity > 0.85 ? 'warn' : 'blue'} />
        <View style={s.actions}><DeskButton label="Freight desk" icon={<Truck size={15} color="#FFFFFF" />} style={s.action} onPress={() => setFreight(true)} />
          <DeskButton label={tab === 'warehouse' ? 'Production lines' : 'Open warehouse'} tone="secondary" icon={<Boxes size={15} color={palette.soft} />} style={s.action}
            onPress={() => setTab(tab === 'warehouse' ? 'factories' : 'warehouse')} /></View>
        </DeskPanel>
        <RestockDesk />
        {tab === 'factories' ? <>
          <DeskTabs tabs={[{ key: 'all', label: 'All sites' }, { key: 'owned', label: 'Commissioned', badge: owned.length }, { key: 'blocked', label: 'Blocked', badge: blocked.length }]}
            active={filter} onChange={setFilter} />
          {shown.map(site => <FacilityCard key={site.def.id} def={site.def} exportBonus={state.exportBonus} />)}
          {!shown.length && <Empty title={filter === 'blocked' ? 'No blocked production lines' : 'No facilities commissioned'} detail={filter === 'blocked' ? 'Inputs and storage are available.' : 'Available sites appear under All sites.'} />}
        </> : <WarehouseDesk onRequestSale={setSale} />}
      </View>
    </ScrollView>}
    <ConfirmDialog visible={!!sale} variant="warning" title="Export stored goods?" confirmLabel="Sell goods" onCancel={() => setSale(null)}
      description={sale ? sale.qty + ' ' + FINISHED_GOODS[sale.good].name + ' for ' + fmt(Math.floor(FINISHED_GOODS[sale.good].baseExportValue * sale.qty * (1 + state.exportBonus))) + '. This removes goods available to freight, construction and domestic benefits.' : ''}
      onConfirm={() => { if (!sale) return; const paid = useGameStore.getState().sellIndustrialGoods(sale.good, sale.qty); setSale(null);
        toast.show(paid ? { variant: 'success', title: fmt(paid) + ' export receipts', subtitle: 'Goods sold / Warehouse space released' }
          : { variant: 'warning', title: 'Goods not sold', subtitle: 'The available inventory changed' }); }} />
    {freight && <OperationsModal initialSection="deliveries" onClose={() => setFreight(false)} />}
  </View>;
}
function Metric({ label, value, good, warn }: { label: string; value: string; good?: boolean; warn?: boolean }) {
  return <Well style={s.metric} contentStyle={s.metricBody}><DeskLabel>{label}</DeskLabel><DeskValue size={19} ink={warn ? 'warn' : good ? 'good' : 'primary'} numberOfLines={1} adjustsFontSizeToFit>{value}</DeskValue></Well>;
}
function Empty({ title, detail }: { title: string; detail: string }) {
  const palette = useDeskPalette();
  return <View style={s.empty}><Factory size={26} color={palette.muted} /><DeskTitle size={15}>{title}</DeskTitle><DeskCaption size={11}>{detail}</DeskCaption></View>;
}
const RestockDesk = memo(function RestockDesk() {
  const [cycles, setCycles] = useState(1), toast = useToast();
  const state = useGameStore(useShallow(s => ({ facilities: s.facilities, stock: s.warehouseStock,
    canAfford: s.money.gte(industryRestockPlan(s.facilities, s.warehouseStock, cycles).cost), capacity: s.getWarehouseCapacity(), restock: s.restockIndustry })));
  const plan = useMemo(() => industryRestockPlan(state.facilities, state.stock, cycles), [state.facilities, state.stock, cycles]);
  const free = state.capacity - Object.values(state.stock).reduce((sum, qty) => sum + qty, 0);
  if (!Object.values(state.facilities).some(facility => facility.active)) return null;
  const reason = !plan.units ? 'Inputs already stocked for this plan' : plan.units > free ? 'Not enough warehouse space for the full order' : !state.canAfford ? 'Not enough cash for the full order' : null;
  return <DeskPanel title="Production Restock" headerTone="teal" titleIcon={<ShoppingCart size={18} color="#FFFFFF" />}>
    <DeskCaption size={10}>Combined input order / Active lines only</DeskCaption>
    <View style={s.heading}><DeskLabel>CYCLES PER LINE</DeskLabel><View style={s.presets}>{[1, 5, 10].map(n => <Btn3D key={n} size="xs" label={String(n)}
      accessibilityLabel={'Plan ' + n + ' production cycles'} onPress={() => setCycles(n)} material={cycles === n ? 'green' : 'slate'} />)}</View></View>
    {!!plan.units && <DeskCaption size={11}>{plan.orders.map(order => order.qty + ' ' + RAW_MATERIALS[order.material].name).join(' / ')}</DeskCaption>}
    <View style={s.heading}><DeskCaption size={11}>{plan.units.toLocaleString()} pallets / {free.toLocaleString()} free</DeskCaption><DeskValue size={16}>{fmt(plan.cost)}</DeskValue></View>
    {!!reason && <DeskCaption size={10} ink={plan.units ? 'warn' : 'good'}>{reason}</DeskCaption>}
    <DeskButton label="Order production inputs" icon={<ShoppingCart size={15} color="#FFFFFF" />} disabled={!!reason} onPress={() => {
      const ok = state.restock(cycles); toast.show(ok ? { variant: 'success', title: 'Production inputs ordered', subtitle: 'Warehouse stocked for active lines' }
        : { variant: 'warning', title: 'Restock not placed', subtitle: 'Cash, storage or demand changed. Review the updated plan.' });
    }} />
  </DeskPanel>;
});
const FacilityCard = memo(function FacilityCard({ def, exportBonus, embedded=false }: { def: FacilityDef; exportBonus: number; embedded?:boolean }) {
  const now = useScreenNow(1000);
  const palette = useDeskPalette(), toast = useToast();
  const state = useGameStore(useShallow(s => ({ facility: s.facilities[def.id], playerLevel: getPlayerLevel(s.xp),
    inputStock: s.facilities[def.id] ? s.warehouseStock[def.inputMaterial] ?? 0 : 0,
    outputStock: s.facilities[def.id] ? s.warehouseStock[def.outputGood] ?? 0 : 0,
    status: facilityStatus(def, s.facilities[def.id], s.warehouseStock, s.getWarehouseCapacity(), s.getWarehouseTotalItems()),
    job: s.industryUpgradeJobs[def.id], canAfford: s.money.gte(Math.floor(def.baseCost * Math.pow(def.costMult, s.facilities[def.id]?.level ?? 0))) })));
  const facility = state.facility, level = facility?.level ?? 1, unlocked = state.playerLevel >= def.unlockLevel, status = state.status;
  const cost = facility ? Math.floor(def.baseCost * Math.pow(def.costMult, level)) : def.baseCost, canAfford = Number.isFinite(cost) && state.canAfford;
  const input = def.inputQtyPerTick * level, output = def.outputQtyPerTick * level, available = state.inputStock;
  const route = facility?.route ?? def.supportedRoutes[0], blocked = status === 'inputs' || status === 'storage';
  const seconds = Math.max(0, Math.ceil((def.tickDurationMs - (facility?.progressMs ?? 0)) / 1000)), cash = Math.floor(FINISHED_GOODS[def.outputGood].baseExportValue * output * (1 + exportBonus));
  const act = (upgrade: boolean) => {
    const store = useGameStore.getState(), ok = upgrade ? store.upgradeFacility(def.id) : store.buyFacility(def.id);
    toast.show(ok ? { variant: 'success', title: def.name + (upgrade ? ' upgrade started' : ' commissioned'), subtitle: upgrade ? 'Production continues at the current level until work finishes' : 'Level 1 / Inputs scale with capacity' }
      : { variant: 'warning', title: 'Facility order not completed', subtitle: 'Check current funds and unlock requirements' });
  };
  const content=<>
    <View style={s.row}><View style={[s.siteIcon, { backgroundColor: palette.inset }]}>{unlocked ? <Factory size={23} color={facility ? palette.blue : palette.soft} /> : <LockKeyhole size={21} color={palette.muted} />}</View>
      <View style={s.flex}><DeskCaption size={11}>{facility ? 'LEVEL ' + level + ' / ' + statusNames[status] : unlocked ? 'AVAILABLE TO COMMISSION' : 'UNLOCKS AT LEVEL ' + def.unlockLevel}</DeskCaption></View>
      {facility && <Switch accessibilityLabel={'Operate ' + def.name} value={facility.active} trackColor={{ false: palette.track, true: '#247B59' }} thumbColor="#FFFFFF"
        onValueChange={() => { useGameStore.getState().toggleFacility(def.id); toast.show({ variant: 'info', title: def.name + (facility.active ? ' paused' : ' started') }); }} />}</View>
    {!unlocked ? <DeskCaption size={11}>{def.desc}</DeskCaption> : <>
      <Well contentStyle={s.recipe}><View style={s.flex}><DeskLabel>INPUT / CYCLE</DeskLabel><DeskValue size={13}>{input} {RAW_MATERIALS[def.inputMaterial].name}</DeskValue>
        {facility && <DeskCaption size={10} ink={available < input ? 'warn' : 'soft'}>{available.toLocaleString()} in stock</DeskCaption>}</View>
        <ArrowRight size={15} color={palette.muted} /><View style={s.flex}><DeskLabel>OUTPUT / CYCLE</DeskLabel><DeskValue size={13}>{output} {FINISHED_GOODS[def.outputGood].name}</DeskValue>
          <DeskCaption size={10}>{Math.round(def.tickDurationMs / 1000)}s cycle</DeskCaption></View></Well>
      {facility ? <>
        <View style={s.heading}><DeskCaption size={11} ink={blocked ? 'warn' : 'soft'}>{status === 'inputs' ? (input - available) + ' more input units needed' : status === 'storage' ? 'Free finished-goods storage or change output route'
          : status === 'paused' ? 'Production on standby' : seconds ? seconds + 's until next batch' : 'Next batch pending'}</DeskCaption><DeskLabel>{routeNames[route]}</DeskLabel></View>
        <DeskProgress value={(facility.progressMs ?? 0) / def.tickDurationMs} tone={blocked ? 'warn' : 'blue'} />
        <DeskTabs tabs={def.supportedRoutes.map(key => ({ key, label: routeNames[key] }))} active={route} onChange={key => {
          if (key === route) return; useGameStore.getState().setFacilityRoute(def.id, key as OutputRoute);
          toast.show({ variant: 'info', title: def.name + ' route updated', subtitle: routeNames[key as OutputRoute] });
        }} />
        <DeskCaption size={11}>{industryRouteBenefit(def, route)}</DeskCaption>
        {route === 'export' && <DeskCaption size={11} ink="good">{fmt(cash)} receipts / {fmt(cash - RAW_MATERIALS[def.inputMaterial].costPerUnit * input)} input-adjusted margin per batch</DeskCaption>}
        {route === 'military' && def.outputGood === 'munitions' && <DeskCaption size={11} ink="good">+{output * 6} base local supplies per batch</DeskCaption>}
        {route !== 'export' && !(route === 'military' && def.outputGood === 'munitions') && <DeskCaption size={10}>{state.outputStock.toLocaleString()} finished units stored</DeskCaption>}
        <DeskCaption size={10}>Next level: {def.inputQtyPerTick * (level + 1)} input units / {def.outputQtyPerTick * (level + 1)} output units per cycle</DeskCaption>
        <AdRescueButton boost="factoryRush" context={{ facilityId: def.id }} label="Accelerate one batch"
          sublabel="Normal inputs and storage required" size="sm" material="teal"
          canRun={status === 'running' && !facility.rushBatchReady}
          blockedLabel={facility.rushBatchReady ? 'Accelerated batch queued' : 'Resume and restock production'} />
      </> : <DeskCaption size={11}>{def.desc}</DeskCaption>}
      <View style={s.heading}><View style={s.flex}><DeskLabel>{facility ? 'NEXT LEVEL' : 'CONSTRUCTION'}</DeskLabel><DeskValue size={17}>{Number.isFinite(cost) ? fmt(cost) : 'Maximum expansion'}</DeskValue></View>
        <DeskButton label={state.job ? 'Upgrading' : facility ? 'Upgrade' : 'Construct'} icon={<PlusIcon />} disabled={!canAfford || !!state.job} onPress={() => act(!!facility)} /></View>
      {facility && <DeskCaption size={11}>{state.job ? `Upgrade in progress · ${workTime(state.job.completesAt - now)} remaining` : `Upgrade time ${workTime(industryUpgradeDurationMs(level))} · production continues`}</DeskCaption>}
      {!canAfford && Number.isFinite(cost) && <DeskCaption size={10} ink="warn">More capital required</DeskCaption>}
    </>}
  </>;
  return embedded?<View style={s.facilityBody}>{content}</View>:<DeskPanel title={def.name} headerTone={blocked?'red':facility?'blue':'slate'}>{content}</DeskPanel>;
});
function PlusIcon() { return <Factory size={15} color="#FFFFFF" />; }
const WarehouseDesk = memo(function WarehouseDesk({ onRequestSale }: { onRequestSale: (sale: WarehouseSale) => void }) {
  const palette = useDeskPalette(), toast = useToast();
  const now = useScreenNow(1000);
  const state = useGameStore(useShallow(s => ({ stock: s.warehouseStock, money: s.money, tier: s.warehouseTier, capacity: s.getWarehouseCapacity(),
    job: s.industryUpgradeJobs.warehouse, exportBonus: s.getMegaProjectBuffs().exportPriceBonusPct ?? 0 })));
  const total = Object.values(state.stock).reduce((sum, qty) => sum + qty, 0), next = WAREHOUSE_TIERS.find(tier => tier.tier === state.tier + 1);
  const buy = (id: RawMaterialId, qty: number) => {
    const ok = useGameStore.getState().buyRawMaterial(id, qty);
    toast.show(ok ? { variant: 'success', title: qty.toLocaleString() + ' ' + RAW_MATERIALS[id].name + ' ordered', subtitle: fmt(qty * RAW_MATERIALS[id].costPerUnit) }
      : { variant: 'warning', title: 'Order not placed', subtitle: 'Not enough cash or warehouse space' });
  };
  return <>
    <View style={s.heading}><View style={s.flex}><DeskTitle size={16}>Warehouse capacity</DeskTitle><DeskCaption size={11}>Tier {state.tier} / {WAREHOUSE_TIERS.length}{next ? ' / Next ' + next.capacity.toLocaleString() + ' base pallets' : ' / Fully expanded'}</DeskCaption></View>
      {next && <DeskButton label={state.job ? 'Expanding' : 'Expand'} tone="secondary" icon={<Warehouse size={15} color={palette.blue} />} disabled={state.money.lt(next.cost) || !!state.job}
        onPress={() => { const ok = useGameStore.getState().upgradeWarehouse(); toast.show(ok ? { variant: 'success', title: 'Warehouse expansion started' } : { variant: 'warning', title: 'Expansion not completed', subtitle: 'Check current funds or ongoing work' }); }} />}</View>
    {next && <DeskCaption size={11}>{state.job ? `Expansion in progress · ${workTime(state.job.completesAt - now)} remaining` : `Expansion cost ${fmt(next.cost)} · ${workTime(industryUpgradeDurationMs(state.tier))}`}</DeskCaption>}
    <DeskTitle size={16}>Raw materials</DeskTitle>
    {(Object.keys(RAW_MATERIALS) as RawMaterialId[]).map(id => {
      const rule = RAW_MATERIALS[id], held = state.stock[id] ?? 0, free = Math.max(0, state.capacity - total);
      const max = Math.min(free, Math.floor(state.money.toNumber() / rule.costPerUnit));
      return <DeskPanel key={id}><View style={s.row}><Package size={18} color={palette.blue} /><View style={s.flex}><DeskTitle size={14}>{rule.name}</DeskTitle>
        <DeskCaption size={10}>{fmt(rule.costPerUnit)} per pallet</DeskCaption></View><DeskValue size={18}>{held.toLocaleString()}</DeskValue></View>
        <View style={s.actions}>{[10, 100].map(qty => <DeskButton key={qty} label={'Buy ' + qty} tone="secondary" compact style={s.action} disabled={qty > max} onPress={() => buy(id, qty)} />)}
          <DeskButton label={'Max ' + max.toLocaleString()} compact style={s.action} disabled={max <= 0} onPress={() => buy(id, max)} /></View></DeskPanel>;
    })}
    <DeskTitle size={16}>Finished-goods inventory</DeskTitle>
    <DeskCaption size={11}>Stored goods also support freight, mega-projects and route benefits. Selling can deactivate stock-dependent bonuses.</DeskCaption>
    {(Object.keys(FINISHED_GOODS) as FinishedGoodId[]).filter(id => (state.stock[id] ?? 0) > 0).map(id => {
      const rule = FINISHED_GOODS[id], held = state.stock[id] ?? 0;
      return <DeskPanel key={id}><View style={s.row}><Boxes size={18} color={palette.good} /><View style={s.flex}><DeskTitle size={14}>{rule.name}</DeskTitle>
        <DeskCaption size={10}>{fmt(Math.floor(rule.baseExportValue * (1 + state.exportBonus)))} export value per unit</DeskCaption></View><DeskValue size={18}>{held.toLocaleString()}</DeskValue></View>
        <View style={s.actions}><DeskButton label={'Sell ' + Math.min(10, held)} accessibilityLabel={'Sell ' + Math.min(10, held) + ' ' + rule.name} tone="secondary" icon={<ArrowRight size={14} color={palette.soft} />} style={s.action} onPress={() => onRequestSale({ good: id, qty: Math.min(10, held) })} />
          <DeskButton label="Sell all" accessibilityLabel={'Sell all ' + rule.name} icon={<ArrowRight size={14} color="#FFFFFF" />} style={s.action} onPress={() => onRequestSale({ good: id, qty: held })} /></View></DeskPanel>;
    })}
    {!Object.keys(FINISHED_GOODS).some(id => (state.stock[id] ?? 0) > 0) && <Empty title="No stored finished goods" detail="Non-export routes retain eligible output in this warehouse." />}
  </>;
});
const s = StyleSheet.create({ flex: { flex: 1, minWidth: 0 }, content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 36 }, body: { maxWidth: 900, width: '100%', alignSelf: 'center', gap: 10 },
  managementHeader:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingVertical:8},facilityBody:{gap:10},
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, heading: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between', flexWrap: 'wrap' },
  tabBar: { paddingHorizontal: 14, paddingTop: 6 }, art: { width: '40%', maxWidth: 200 }, metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, metric: { flexBasis: '45%', flexGrow: 1, minWidth: 0 }, metricBody: { padding: 10, gap: 4 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, action: { flexGrow: 1, flexBasis: 100 }, presets: { flexDirection: 'row', gap: 6 },
  siteIcon: { width: 44, height: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  recipe: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 }, empty: { alignItems: 'center', paddingVertical: 28, gap: 8 },
});
