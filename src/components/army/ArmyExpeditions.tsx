import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';
import { Coins, MapPin, PackageOpen, Pickaxe } from 'lucide-react-native';
import { Btn3D, Caption, Modal3D, Slot3D, Tabs3D, T3D, Value, Well } from '../ui3d';
import { AdvancedOptions } from '../AdvancedOptions';
import { SearchField3D } from '../ui3d/SearchField3D';
import { useOverlayDismissal } from '../GameModal';
import { useScreenNow } from '../../context/ClockContext';
import { ARMY_ITEMS, ARMY_ITEM_IDS, EXPEDITION_SITES, armyItemEntries, canRecallExpedition, expeditionOccupied, expeditionLosses, expeditionSilver, inventoryUseIssue, miningArmy, miningJob, miningQuote, miningRules, type ExpeditionFrontline, type ExpeditionKind, type ArmyItem, type SilverMine } from '../../data/armyExpedition';
import { fieldLootHistory } from '../../data/fieldLoot';
import { FieldItemIcon, FieldLootPreview } from '../world/FieldLootPreview';
import { WORLD_UNIT_RULES, worldArmyCount, worldUnitCount, worldUnitsFor, type WorldArmy, type WorldJob, type WorldSnapshot } from '../../data/world';
import { WORLD_GENERALS, planMissionGeneral, type MissionGeneral } from '../../data/worldGenerals';
import { SUPPORT_RULES, SUPPORT_UNITS, supportCount, type SupportRoster } from '../../data/worldConvoys';
import { netMilitarySupplies } from '../../data/worldMilitary';
import { FieldResupply } from '../world/FieldResupply';
import { WorldFormationEditor } from '../world/WorldFormationEditor';
import { WorldQuantity } from '../world/WorldQuantity';
import { MissionGeneralPicker } from '../world/MissionGeneralPicker';
import { SilverMineArt } from '../world/SilverMineArt';
import { t, useLanguage } from '../../i18n';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import type { MilitaryAction } from '../world/WorldWarRoom';

const number = (n: number) => Math.max(0, Math.floor(n)).toLocaleString();
const timer = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`; };
const inventoryTabs = [{key:'owned',label:'Items'},{key:'exchange',label:'Exchange'},{key:'recovered',label:'Recovered'}];
const inventoryEffects = [
  { id: 'peace_8h', key: 'peace_until', label: 'Peace treaty active' },
  { id: 'assault_orders', key: 'assault_until', label: 'Assault orders' },
  { id: 'training_orders', key: 'training_until', label: 'Training orders' },
] as const;

export function ArmyInventory({ snapshot, busy, onAction, offset, onGenerals, onExplore }: {
  snapshot: WorldSnapshot; busy: boolean; onAction: MilitaryAction; offset: number;
  onGenerals?: () => void; onExplore?: (item?: ArmyItem) => void;
}) {
  const language = useLanguage();
  const now = useScreenNow(5000) + offset, inventory = snapshot.army_inventory;
  const [selected, setSelected] = useState<ArmyItem | null>(null);
  const [tab, setTab] = useState('owned');
  // Game-style bag: owned items are a grid of slots; tapping one opens its card below.
  const [focus, setFocus] = useState<ArmyItem | null>(null);
  const [category, setCategory] = useState<ItemCategory>('all');
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  const cancelItem = () => { if (!busy) setSelected(null); };
  useOverlayDismissal(!!selected, cancelItem);
  const recent = useMemo(() => fieldLootHistory(snapshot).slice(0, 8), [snapshot]);
  if (!inventory) return <Caption localize>Temporarily unavailable. Please try again later.</Caption>;

  const expeditionSpeedups = (snapshot.account?.army_expansion_version ?? 0) >= 6;
  const jobs = selected && ARMY_ITEMS[selected].kind === 'speed'
    ? [...snapshot.jobs.filter(job => ['train','heal','upgrade'].includes(job.kind) && job.status === 'outbound' && Date.parse(job.due_at) > now),
      ...(expeditionSpeedups ? (snapshot.mining_missions ?? []).filter(mission => Date.parse(mission.returns_at) > now)
        .map(mission => miningJob(mission, now)) : [])]
    : [];
  const owned = armyItemEntries(inventory.items);
  const effects = inventoryEffects.flatMap(effect => {
    const expiry = Date.parse(inventory[effect.key] ?? '');
    return expiry > now ? [{ ...effect, expiry }] : [];
  });
  const selectedIssue = selected ? inventoryUseIssue(selected, snapshot, now) : null;
  const use = async (jobId?: string) => {
    if (selected && !selectedIssue && await onAction('use_item', { item_id: selected, ...(jobId ? { job_id: jobId } : {}) }, 'Item used'))
      setSelected(null);
  };
  const lowered = query.trim().toLowerCase();
  const rows = (tab === 'exchange' ? ARMY_ITEM_IDS.filter(id => ARMY_ITEMS[id].price > 0)
    : showAll ? ARMY_ITEM_IDS.slice() : owned.map(entry => entry.id))
    .filter(id => category === 'all' || ARMY_ITEMS[id].kind === category)
    .filter(id => !lowered || t(ARMY_ITEMS[id].name).toLowerCase().includes(lowered) || ARMY_ITEMS[id].name.toLowerCase().includes(lowered))
    .map(id => ({ id, quantity: inventory.items[id] ?? 0 }));
  return <View style={s.stack} testID="army-inventory">
    <Well contentStyle={s.wallet}>
      <View style={s.icon}><Coins size={22} color="#F0D491" /></View>
      <View style={s.flex}><Caption localize size={10}>Silver</Caption><Value size={20}>{number(inventory.silver)}</Value></View>
      <View style={s.walletCount}><Caption localize size={10}>Army items</Caption><Value size={17}>{number(owned.reduce((sum, entry) => sum + entry.quantity, 0))}</Value></View>
      {onExplore && <Btn3D label="Find loot" size="xs" material="gold" icon={<MapPin size={14} color="#50330E" />} onPress={() => onExplore()} />}
    </Well>
    {effects.length > 0 && <Well contentStyle={s.effects}>
      <T3D localize size={13} stroke={0}>Active effects</T3D>
      {effects.map(({ id, key, label, expiry }) => <View style={s.row} key={key}>
        <FieldItemIcon item={id} size={14} />
        <T3D localize size={12} stroke={0} style={s.flex}>{label}</T3D>
        <Value size={13} ink="good">{timer(expiry - now)}</Value>
      </View>)}
    </Well>}
    <Tabs3D scrollable tabs={inventoryTabs} active={tab} onChange={key => { setTab(key); setSelected(null); setFocus(null); }} material="teal" />
    {tab !== 'recovered' && <>
      <View style={s.chips}>{ITEM_CATEGORIES.map(c => <Pressable key={c.key} accessibilityRole="button" accessibilityState={{ selected: category === c.key }}
        onPress={() => setCategory(c.key)} style={[s.chip, category === c.key && s.chipOn]}>
        <Caption localize size={11} color={category === c.key ? '#2A1E08' : undefined}>{c.label}</Caption>
      </Pressable>)}</View>
      <View style={s.filterRow}>
        <View style={s.flex}><SearchField3D value={query} onChangeText={setQuery} maxLength={30} placeholder="Search items"
          accessibilityLabel="Search items" clearLabel="Clear item search" /></View>
        {tab === 'owned' && <View style={s.toggle}>
          {([[true, 'Show all'], [false, 'Only owned']] as const).map(([value, label]) => <Pressable key={label} accessibilityRole="button"
            accessibilityState={{ selected: showAll === value }} onPress={() => setShowAll(value)} style={[s.toggleSeg, showAll === value && s.toggleOn]}>
            <Caption localize size={10} color={showAll === value ? '#FFFFFF' : undefined}>{label}</Caption>
          </Pressable>)}
        </View>}
      </View>
    </>}
    {tab === 'recovered' && (recent.length ? recent.map(entry => <Well key={entry.id} contentStyle={s.effects}>
      <View style={s.row}><T3D localize size={14} stroke={0} style={s.flex}>{entry.label}</T3D>
        {entry.level != null && <Caption size={11}>{t('Level')} {entry.level}</Caption>}</View>
      <Caption size={10}>{new Date(entry.time).toLocaleString(language.code)}</Caption>
      {entry.silver > 0 && <Caption size={12} ink="good">+{number(entry.silver)} {t('Silver')}</Caption>}
      {entry.items.map(({id, quantity}) => <View style={s.row} key={id}>
        <FieldItemIcon item={id} size={13} /><Caption localize style={s.flex}>{ARMY_ITEMS[id].name}</Caption><Value size={14}>+{number(quantity)}</Value>
      </View>)}
    </Well>) : <Caption localize>No recovered loot yet.</Caption>)}
    {tab === 'owned' && !owned.length && !showAll && <Well contentStyle={s.effects}>
      <View style={s.row}><PackageOpen size={23} color="#9A713D" /><T3D localize size={15} stroke={0}>No items yet</T3D></View>
      <Caption localize>These items are for your shared-world army.</Caption>
      <Caption localize>Complete expeditions or trade silver in Exchange.</Caption>
    </Well>}
    {tab !== 'recovered' && !!rows.length && <View style={s.list} testID="inventory-grid">{rows.map(({ id, quantity }, index) => {
      const item = ARMY_ITEMS[id];
      const sources = (snapshot.field_loot ?? []).filter(row => row.item === id);
      const canFindSite = sources.some(row => row.source !== 'raid');
      const useIssue = item.kind !== 'seal' && tab === 'owned' ? quantity < 1 ? 'None owned' : inventoryUseIssue(id, snapshot, now)
        ?? (item.kind === 'speed' && selected === id && !jobs.length ? 'No eligible active jobs.' : null) : null;
      const shop = tab === 'exchange' || (quantity < 1 && item.price > 0);
      return <View key={id} style={[s.itemRow, index > 0 && s.itemDivider, focus === id && s.itemFocus]}>
        <View style={s.row}>
          <View style={s.itemArt}>
            <Slot3D size={58} material={ITEM_RARITY[item.kind]} onPress={() => { setFocus(id); }}
              icon={<FieldItemIcon item={id} size={26} />} testID={`inventory-slot-${id}`} />
            <Caption size={10} ink={quantity ? 'good' : 'muted'} align="center">{t('Owned: {{v1}}', { v1: number(quantity) })}</Caption>
          </View>
          <View style={s.flex}>
            <T3D localize size={15} stroke={0} numberOfLines={1}>{item.name}</T3D>
            <Caption localize size={11} numberOfLines={2}>{item.kind === 'speed' && expeditionSpeedups ? 'Training, healing, facility upgrades or expeditions' : item.detail}</Caption>
            {!!sources.length && <Caption size={10} numberOfLines={1}>
              <LocalizedMessage message="Found at {{v1}}" values={{ v1: sources.map(row => t(row.source === 'raid' ? 'Player raid' : EXPEDITION_SITES[row.source].name)).join(' · ') }} />
            </Caption>}
            {!!useIssue && quantity > 0 && <Caption localize size={10} ink="warn">{useIssue}</Caption>}
          </View>
          <View style={s.itemActions}>
            {shop ? <Btn3D label="Buy" sublabel={`${number(item.price)} ${t('Silver')}`} size="sm" material={inventory.silver >= item.price ? 'gold' : 'dim'}
              disabled={busy || inventory.silver < item.price || quantity >= 9999} testID={`inventory-buy-${id}`}
              onPress={() => { void onAction('buy_item', { item_id: id }, 'Item added to inventory'); }} />
            : <Btn3D testID={selected === id ? 'inventory-cancel-use' : `inventory-use-${id}`}
              label={selected === id ? 'Cancel' : item.kind === 'seal' ? 'Generals' : item.kind === 'crate' ? 'Open' : 'Use'}
              size="sm" material={selected === id ? 'paper' : (item.kind === 'seal' ? !onGenerals : !!useIssue) ? 'dim' : 'teal'}
              disabled={busy || (selected !== id && (item.kind === 'seal' ? !onGenerals : !!useIssue))}
              onPress={() => { setFocus(id); if (selected === id) cancelItem(); else if (item.kind === 'seal') onGenerals?.(); else setSelected(id); }} />}
            {onExplore && canFindSite && selected !== id && <Btn3D label="Find" size="xs" material="paper" disabled={busy} onPress={() => onExplore(id)} />}
          </View>
        </View>
        {selected === id && <View style={s.useDetails} testID="inventory-use-details">
          {item.kind === 'speed' ? <>
            <T3D localize size={16} stroke={0}>Choose a job</T3D>
            {expeditionSpeedups && <Caption localize size={11}>For expeditions, the speed-up applies to the current phase. Unused time does not carry over.</Caption>}
            {jobs.map(job => {
              const remaining = Date.parse(job.due_at) - now;
              return <Btn3D key={job.id} label={job.kind === 'train' ? 'Training' : job.kind === 'heal' ? 'Healing' : job.kind === 'mine' ? 'Expedition' : 'Upgrade'}
                sublabel={`${job.unit ? t(WORLD_UNIT_RULES[job.unit].name) : t(job.target_name || 'Facilities')} · ${timer(remaining)} → ${timer(remaining - item.seconds * 1000)}`}
                material="teal" fullWidth disabled={busy || !!selectedIssue} onPress={() => { void use(job.id); }} />;
            })}
          </> : <>
            {item.kind === 'peace' && <><Caption localize>Peace treaties block player raids. You cannot raid while protected.</Caption><Caption localize>Adds to existing protection, up to 7 days.</Caption></>}
            {item.kind === 'boost' && <Caption localize>Bonuses apply to new orders. Troops already marching keep their original orders.</Caption>}
            <Btn3D testID="inventory-confirm-use" label={item.kind === 'crate' ? 'Open' : 'Use'} material="teal" fullWidth
              disabled={busy || !!selectedIssue || quantity < 1} onPress={() => { void use(); }} />
          </>}
        </View>}
      </View>;
    })}</View>}
    {tab !== 'recovered' && !rows.length && (tab !== 'owned' || showAll || owned.length > 0) && <Caption localize align="center">No items match this filter.</Caption>}
  </View>;
}
const ITEM_CATEGORIES = [{ key: 'all', label: 'All' }, { key: 'speed', label: 'Speed-ups' }, { key: 'peace', label: 'Protection' },
  { key: 'boost', label: 'Boosts' }, { key: 'crate', label: 'Chests' }, { key: 'seal', label: 'Seals' }] as const;
type ItemCategory = typeof ITEM_CATEGORIES[number]['key'];
export function ExpeditionRecall({ job, busy, now, offset, onAction }: {
  job: WorldJob; busy: boolean; now: number; offset: number; onAction: MilitaryAction;
}) {
  const [confirm, setConfirm] = useState(false);
  if (!canRecallExpedition(job, now)) return null;
  return <View style={s.stack}>
    {confirm && <Caption localize size={11}>Your troops and cargo units will return safely. You will receive no rewards, and travel supplies are already spent.</Caption>}
    <View style={s.presets}>
      <Btn3D label={confirm ? 'Confirm expedition recall' : 'Recall expedition'} size="sm" material="steel" disabled={busy} onPress={() => {
        if (!confirm) { setConfirm(true); return; }
        if (!canRecallExpedition(job, Date.now() + offset)) { setConfirm(false); return; }
        void onAction('recall_expedition', { job_id: job.id }, 'Expedition returning').then(recalled => { if (recalled) setConfirm(false); });
      }} />
      {confirm && <Btn3D label="Keep marching" size="sm" material="teal" disabled={busy} onPress={() => setConfirm(false)} />}
    </View>
  </View>;
}
export function ArmyMines({ snapshot, busy, offset, onViewMap, onAction, onFindLoot }: {
  snapshot: WorldSnapshot; busy: boolean; offset: number; onViewMap: (mine: SilverMine) => void; onAction?: MilitaryAction; onFindLoot?: () => void;
}) {
  useLanguage(); const account=snapshot.account!, now=useScreenNow(1000)+offset;
  const [filter,setFilter]=useState('all'),[limit,setLimit]=useState(12);
  const sites=snapshot.expedition_sites??snapshot.silver_mines;
  const mines = useMemo(() => onFindLoot ? [] : [...(sites ?? [])].filter(site => filter === 'all' || (site.site_type ?? 'mine') === filter)
    .sort((a,b) => Math.hypot(a.x-account.x,a.y-account.y)-Math.hypot(b.x-account.x,b.y-account.y)), [sites,filter,account.x,account.y,onFindLoot]);
  return <View style={s.stack} testID="army-mines">
    <T3D localize size={22} stroke={0}>Expeditions</T3D>
    {onFindLoot ? <>
      <Btn3D label="Find loot" material="gold" size="sm" fullWidth icon={<MapPin size={16} color="#50330E" />} onPress={onFindLoot} />
      {!!snapshot.mining_missions?.length && <T3D localize size={16} stroke={0}>Active expeditions</T3D>}
    </> : <Tabs3D scrollable tabs={[{key:'all',label:'All'},...Object.entries(EXPEDITION_SITES).map(([key,rule])=>({key,label:rule.name}))]} active={filter} onChange={key=>{setFilter(key);setLimit(12);}} material="teal"/>}
    {!snapshot.army_inventory&&<Caption localize>Temporarily unavailable. Please try again later.</Caption>}
    {(snapshot.mining_missions??[]).map(mission => {
      const job = miningJob(mission, now), support = supportCount(mission.support_escort);
      const remaining = Date.parse(job.due_at) - now;
      return <Well key={mission.id} contentStyle={s.stack}>
        <View style={s.row}><Pickaxe size={23} color="#BFCED0"/><View style={s.flex}>
          <T3D localize size={14} stroke={0}>{job.mining_phase}</T3D>
          <Caption>{`${t(job.target_name)} · ${worldArmyCount(mission.army)} ${t('Troops')}`}</Caption>
        </View><Caption localize size={11}>{remaining > 0 ? timer(remaining) : 'Resolving expedition'}</Caption></View>
        {!!support && <Caption size={11}><LocalizedMessage message="{{v1}} cargo units deployed" values={{v1: support}} /></Caption>}
        {(account.campaign_version ?? 0) >= 3 && onAction && <ExpeditionRecall job={job} busy={busy} now={now} offset={offset} onAction={onAction} />}
      </Well>;
    })}
    {mines.slice(0,limit).map(mine=>{const rule=miningRules(mine.level,mine.site_type), occupied=expeditionOccupied(mine, now),kind=mine.site_type??'mine'; return <Well key={mine.id} contentStyle={s.row}>
      <Svg width={72} height={80} viewBox="-52 -45 104 92"><SilverMineArt occupied={occupied} kind={kind}/></Svg><View style={s.flex}><T3D size={15} stroke={0}>{t(EXPEDITION_SITES[kind].name)} · {t('Level')} {mine.level}</T3D><Caption><LocalizedMessage message="{{v1}}–{{v2}} potential silver" values={{
        v1: number(expeditionSilver(rule.minSilver, account.campaign_version ? 1 : account.command_loot_multiplier)),
        v2: number(expeditionSilver(rule.maxSilver, account.campaign_version ? 1 : account.command_loot_multiplier)),
      }} /></Caption><Caption localize size={11}>{EXPEDITION_SITES[kind].detail}</Caption><Caption localize size={11}>{occupied?'Occupied':'Available'}</Caption>
        <Btn3D label="View on map" size="sm" material="teal" icon={<MapPin size={14} color="#FFF"/>} disabled={busy} onPress={()=>onViewMap(mine)}/></View>
    </Well>;})}
    {limit<mines.length&&<Btn3D label="Show more" material="steel" size="sm" onPress={()=>setLimit(n=>n+12)}/>}
    {!!snapshot.mining_receipts?.length&&<T3D localize size={18} stroke={0}>Recent expeditions</T3D>}
    {snapshot.mining_receipts?.slice(0,5).map(receipt=><Well key={receipt.id} contentStyle={s.stack}>
      <T3D size={15} stroke={0}>{t(EXPEDITION_SITES[receipt.site_type??'mine'].name)} · {t('Level')} {receipt.level}</T3D>
      {!!receipt.outcome && <Caption localize ink={receipt.outcome==='victory'?'good':'warn'}>{receipt.outcome==='victory'?'Expedition succeeded':receipt.outcome==='recalled'?'Expedition recalled':'Expedition failed'}</Caption>}
      {receipt.silver > 0 && <Value size={20}>+{number(receipt.silver)} {t('Silver')}</Value>}<Caption>{new Date(receipt.created_at).toLocaleString()}</Caption>
      {receipt.troops_returned!=null&&<Caption>{`${t('Troops returned')}: ${number(receipt.troops_returned)}`}</Caption>}
      {!!receipt.cargo_units_returned && <Caption size={11}><LocalizedMessage message="{{v1}} cargo units returned" values={{v1: receipt.cargo_units_returned}} /></Caption>}
      {expeditionLosses(receipt).map(({unit,wounded,lost})=><Caption key={unit}>{`${t(WORLD_UNIT_RULES[unit].name)} · ${t('Wounded')}: ${number(wounded)} · ${t('Lost')}: ${number(lost)}`}</Caption>)}
      {!!receipt.general_id&&!!receipt.general_xp&&<Caption>{WORLD_GENERALS[receipt.general_id]?.name??''} · +{receipt.general_xp} XP</Caption>}
      {armyItemEntries(receipt.items).map(({ id, quantity }) => <View key={id} style={s.row}>
        <FieldItemIcon item={id} size={13} /><Caption localize style={s.flex}>{ARMY_ITEMS[id].name}</Caption>
        <Value size={14}>+{number(quantity)}</Value>
      </View>)}
    </Well>)}
  </View>;
}
export interface ExpeditionDraft {
  army: WorldArmy;
  escort: Partial<SupportRoster>;
  general: MissionGeneral;
}

export function MineDispatch({ mine, snapshot, busy, onAction, offset, onClose, onTrain, onInventory, onGenerals, draft, onSaveDraft }: {
  mine: SilverMine; snapshot: WorldSnapshot; busy: boolean; onAction: MilitaryAction; offset: number;
  onClose: () => void; onTrain: () => void; onInventory?: () => void; onGenerals?: () => void;
  draft?: ExpeditionDraft; onSaveDraft?: (draft: ExpeditionDraft) => void;
}) {
  useLanguage();
  const account = snapshot.account!;
  const now = useScreenNow(1000) + offset;
  const kind = mine.site_type ?? 'mine';
  const site = EXPEDITION_SITES[kind];
  const openCampaign = snapshot.open_campaign_dispatch === true;
  const freeFieldDispatch = snapshot.free_field_dispatch === true;
  const rule = miningRules(mine.level, kind, openCampaign, freeFieldDispatch);
  const [generalChoice, setGeneralChoice] = useState<MissionGeneral>(draft?.general);
  const [escort, setEscort] = useState<Partial<SupportRoster>>(draft?.escort ?? {});
  const plan = planMissionGeneral(account, snapshot, generalChoice);
  const recommend=(preferred: ExpeditionFrontline = 'infantry')=>miningArmy(account,Math.ceil(rule.power/(plan.account.command_attack_multiplier??1)),preferred);
  const [army, setArmy] = useState<WorldArmy>(() => draft?.army ?? recommend());
  const visit = (open: () => void) => {
    onSaveDraft?.({ army, escort, general: generalChoice });
    onClose();
    open();
  };
  // The parent keys this panel by mine. Live snapshots revalidate the draft,
  // but must never overwrite counts while the player is editing them.
  const quote = miningQuote(plan.account, mine, army, escort, openCampaign, freeFieldDispatch);
  const occupied = expeditionOccupied(mine, now);
  const slotsFull = (snapshot.mining_missions?.length ?? 0) >= 2 + Math.floor(account.logistics_level / 2);
  const version = account.army_expansion_version ?? 0;
  const count = worldArmyCount(army);
  const launchBlocked = busy || !quote.ready || occupied || slotsFull || !!plan.issue;
  const silver = quote.belowRecommendedPower && version === 3 ? '0' : quote.minSilver === quote.maxSilver
    ? number(quote.minSilver) : `${number(quote.minSilver)}–${number(quote.maxSilver)}`;
  const dispatch = () => {
    if (launchBlocked) return;
    const payload = { mine_id: mine.id, army, ...(account.campaign_version ? {
      support_escort: escort, general_id: plan.selected,
    } : {}) };
    void onAction('mine', payload, 'Expedition dispatched').then(ok => { if (ok) onClose(); });
  };
  return <Modal3D visible title={site.name} onClose={() => { if (!busy) onClose(); }} scrollable footer={<View style={s.footer}>
    <Caption size={11}>{rule.supplies ? `${t('Supplies')}: ${number(rule.supplies)}` : t(freeFieldDispatch ? 'No deployment cost' : 'No supplies required')} · {t('Round trip')}: {timer(quote.seconds * 1000)}</Caption>
    {occupied || slotsFull ? <Caption localize ink="warn" size={11}>{occupied ? 'Occupied' : 'All mining formations are deployed'}</Caption>
      : account.supplies < rule.supplies && <Caption ink="warn" size={11}><LocalizedMessage
        message="You need {{v1}} more supplies for this march." values={{ v1: number(rule.supplies - account.supplies) }} /></Caption>}
    <Btn3D label="Send troops" material="teal" fullWidth disabled={launchBlocked} onPress={dispatch} />
  </View>}>
    <View style={s.row}>
      <Svg width={70} height={70} viewBox="-52 -45 104 92"><SilverMineArt occupied={occupied} kind={kind} /></Svg>
      <View style={s.flex}>
        <Caption size={11}>{t('Level')} {mine.level} · {mine.x}:{mine.y} · {t(occupied ? 'Occupied' : 'Available')}</Caption>
        <Value size={21}>{silver}</Value>
        <Caption localize size={11}>Silver on success</Caption>
      </View>
    </View>
    <Well contentStyle={s.quote}>
      <View style={s.flex}><Caption localize size={10}>{version >= 3 ? 'Recommended power' : 'Required power'}</Caption><Value size={16}>{number(rule.power)}</Value></View>
      <View style={s.flex}><Caption localize size={10}>Formation power</Caption><Value size={16} ink={quote.belowRecommendedPower ? 'warn' : 'good'}>{number(quote.power)}</Value></View>
      {version >= 4 && <View style={s.flex}><Caption localize size={10}>Chance of success</Caption><Value size={16}>{count ? Math.round(quote.successChance * 100) + '%' : '—'}</Value></View>}
    </Well>
    <FieldLootPreview rules={snapshot.field_loot} source={kind} level={mine.level} />
    {count > 0 && quote.belowRecommendedPower && version >= 4 && <Caption localize size={11} ink="warn">{account.campaign_version
      ? 'Failure yields no loot. Troop health affects casualties, and available hospital beds can save some.'
      : version >= 5 ? 'Failure means no rewards and 15% casualties per troop type, rounded up. Hospital beds can save some.'
        : 'You can still send this formation. Failure returns no rewards.'}</Caption>}
    {account.supplies < rule.supplies && <>
      <FieldResupply snapshot={snapshot} busy={busy} onAction={onAction} />
      <Caption localize size={11}>{account.campaign_version && netMilitarySupplies(account) <= 0
        ? 'Upkeep is using your supply production. Open a supply crate or ask an ally to send a convoy.'
        : 'Supplies regenerate over time. You can also open a supply crate.'}</Caption>
      {onInventory && <Btn3D label="Open inventory" material="steel" size="xs" disabled={busy} onPress={() => visit(onInventory)} />}
    </>}
    <WorldFormationEditor account={account} army={army} limit={500} disabled={busy} onChange={setArmy} onRecommend={() => setArmy(recommend())} />
    <Caption localize size={11}>Build a formation around your preferred troop type. Your home reserves stay protected.</Caption>
    <View style={s.presets}>{(['infantry','armor','artillery'] as const).map(unit=><Btn3D key={unit}
      label={t('{{unit}} first',{unit:t(WORLD_UNIT_RULES[unit].name)})} material="steel" size="sm" disabled={busy}
      onPress={()=>setArmy(recommend(unit))}/>)}</View>
    {account.campaign_version
      ? <MissionGeneralPicker generals={snapshot.generals} busy={plan.busy} choice={generalChoice} selected={plan.selected} issue={plan.issue}
        disabled={busy} onChange={setGeneralChoice} onGenerals={onGenerals ? () => visit(onGenerals) : undefined} />
      : snapshot.generals?.active && <Caption>{`${t('Active general')}: ${WORLD_GENERALS[snapshot.generals.active]?.name??''} · ${t('Rank')} ${snapshot.generals.ranks[snapshot.generals.active]??1}`}</Caption>}
    {!!account.campaign_version && <Well contentStyle={s.stack}>
      <T3D localize size={16} stroke={0}>Cargo escort</T3D>
      <Caption size={11}><LocalizedMessage message="This formation can bring home up to {{v1}} silver." values={{v1: number(quote.capacity)}} /></Caption>
      {SUPPORT_UNITS.map(unit => {
        const available = account.logistics_roster?.[unit] ?? 0;
        return <View key={unit} style={s.row}><View style={s.flex}>
          <T3D localize size={13} stroke={0}>{SUPPORT_RULES[unit].name}</T3D>
          <Caption size={11}><LocalizedMessage message="{{v1}} ready · carries {{v2}} silver each" values={{v1: available, v2: number(SUPPORT_RULES[unit].carry * 100)}} /></Caption>
        </View><WorldQuantity value={escort[unit] ?? 0}
          label={`${t(SUPPORT_RULES[unit].name)} ${t('quantity')}`} disabled={busy} showOverLimit
          max={Math.min(available, Math.max(0, 25 - supportCount(escort) + (escort[unit] ?? 0)))}
          onChange={n => setEscort(current => ({ ...current, [unit]: n }))} /></View>;
      })}
      {!quote.validEscort && <Caption localize size={11} ink="warn">Review your available logistics units.</Caption>}
    </Well>}
    {quote.belowRecommendedPower && account.army_expansion_version === 3 && <Caption localize ink="warn">Below recommended power: this expedition will return without silver or items. Troops still return safely.</Caption>}
    {worldArmyCount(army) < 1 && <Caption localize ink="warn">Choose at least one available frontline troop.</Caption>}
    {worldUnitsFor(account).some(unit=>worldUnitCount(army,unit)>Math.max(0,worldUnitCount(account.troops,unit)-(account.defense_reserve?.[unit]??0))) && <Caption localize ink="warn">Your formation exceeds available troops. Reserved troops stay home to defend.</Caption>}
    {worldArmyCount(army)>500 && <Caption localize ink="warn">An expedition can contain at most 500 troops.</Caption>}
    {quote.belowRecommendedPower && (account.army_expansion_version ?? 0) < 3 && <Caption localize ink="warn">This server requires more formation power for this site.</Caption>}
    {(worldArmyCount(recommend()) === 0 || ((account.army_expansion_version ?? 0) < 3 && quote.belowRecommendedPower))
      && <Btn3D label="Train troops" material="blue" size="sm" disabled={busy} onPress={() => visit(onTrain)} />}
    <AdvancedOptions compact title="Expedition details" summary={site.detail}>
      <View style={s.quote}>
        <View style={s.flex}><Caption localize size={10}>Outbound</Caption><Value size={14}>{timer(quote.travelSeconds * 1000)}</Value></View>
        <View style={s.flex}><Caption localize size={10}>At site</Caption><Value size={14}>{timer(rule.gatherSeconds * 1000)}</Value></View>
        <View style={s.flex}><Caption localize size={10}>Return</Caption><Value size={14}>{timer(quote.travelSeconds * 1000)}</Value></View>
      </View>
      <Caption localize size={11}>Silver arrives when your troops return.</Caption>
      {version >= 6 && <Caption localize size={11}>Speed-ups can shorten the current phase of this expedition.</Caption>}
      {!snapshot.field_loot && <><Caption localize size={11}>Possible item drops</Caption>
      <Caption localize size={11}>{quote.belowRecommendedPower && version === 3 ? 'No items will be recovered by this formation.'
        : kind === 'ruins' ? 'Command seals on a successful expedition.'
          : kind === 'camp' ? '1-minute speed-ups on a successful expedition.'
            : kind === 'convoy' ? 'Supply crate on a successful expedition.' : 'Find speed-ups, silver crates and peace treaties.'}</Caption></>}
    </AdvancedOptions>
  </Modal3D>;
}
/** A short slot caption (the full name is on the card below the grid). */
function slotLabel(id: ArmyItem): string {
  const item = ARMY_ITEMS[id];
  if (item.kind === 'speed') return item.seconds >= 3600 ? t('{{v1}}h speed-up', { v1: item.seconds / 3600 }) : t('{{v1}}m speed-up', { v1: item.seconds / 60 });
  if (item.kind === 'peace') return t('{{v1}}h peace', { v1: item.seconds / 3600 });
  return t(item.name);
}
/** Slot colour by item kind, the way a game bag colours by rarity. */
const ITEM_RARITY: Record<string, 'blue' | 'purple' | 'gold' | 'red' | 'teal'> = { speed: 'blue', peace: 'purple', crate: 'gold', boost: 'red', seal: 'teal' };
const s=StyleSheet.create({bag:{flexDirection:'row',flexWrap:'wrap',gap:12},
  chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
  chip:{paddingHorizontal:11,paddingVertical:5,borderRadius:14,borderWidth:1,borderColor:'#B38A3F99',backgroundColor:'#FFFFFF10'},
  chipOn:{backgroundColor:'#E8C46F',borderColor:'#E8C46F'},
  filterRow:{flexDirection:'row',alignItems:'center',gap:8},
  toggle:{flexDirection:'row',borderRadius:10,overflow:'hidden',borderWidth:1,borderColor:'#3D7B6C'},
  toggleSeg:{paddingHorizontal:9,paddingVertical:7},toggleOn:{backgroundColor:'#2E8B74'},
  list:{borderRadius:12,borderWidth:1,borderColor:'#77938955',overflow:'hidden'},
  itemRow:{padding:10,gap:8},itemDivider:{borderTopWidth:StyleSheet.hairlineWidth,borderColor:'#77938988'},itemFocus:{backgroundColor:'#3B82F614'},
  itemArt:{alignItems:'center',gap:3,width:72},itemActions:{alignItems:'stretch',gap:6,minWidth:84},useDetails:{gap:8,paddingTop:10,borderTopWidth:StyleSheet.hairlineWidth,borderColor:'#77938988'},footer:{gap:4},quote:{flexDirection:'row',alignItems:'center',paddingHorizontal:8,paddingVertical:7,gap:8},stack:{gap:12},row:{flexDirection:'row',alignItems:'center',gap:12},presets:{flexDirection:'row',flexWrap:'wrap',gap:8},flex:{flex:1,minWidth:0},effects:{gap:7,paddingVertical:10},actionRow:{flexDirection:'row',gap:8},walletCount:{alignItems:'flex-end',maxWidth:'40%'},wallet:{flexDirection:'row',alignItems:'center',gap:14,paddingVertical:12},item:{gap:12,paddingVertical:12},icon:{width:44,height:48,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'#31594C'}});
