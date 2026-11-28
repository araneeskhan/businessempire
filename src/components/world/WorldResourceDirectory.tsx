import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronRight, LockKeyhole, MapPin, Pickaxe } from 'lucide-react-native';
import Svg from 'react-native-svg';
import { Btn3D, Caption, Label, Tabs3D, ValueSm } from '../ui3d';
import { LocalizedMessage } from '../../i18n/LocalizedText';
import { t } from '../../i18n';
import { useScreenNow } from '../../context/ClockContext';
import { ARMY_ITEMS, EXPEDITION_SITES, miningRules, nearbyExpeditions, type ArmyItem, type ExpeditionKind, type SilverMine } from '../../data/armyExpedition';
import { fieldLootDrops, type FieldLootRule } from '../../data/fieldLoot';
import { FieldItemIcon } from './FieldLootPreview';
import { useCommandPalette } from './CommandUI';
import { SilverMineArt } from './SilverMineArt';

const PAGE = 5;
const filters = [{ key: 'all', label: 'All' }, ...Object.entries(EXPEDITION_SITES).map(([key, rule]) => ({ key, label: rule.name }))];

export function WorldResourceDirectory({ sites, home, offset, onSelect, onActivity, openCampaign = false, loot, initialItem, freeFieldDispatch = false }: {
  sites: readonly SilverMine[]; home: { x: number; y: number }; offset: number;
  openCampaign?: boolean;
  freeFieldDispatch?: boolean;
  loot?: readonly FieldLootRule[];
  initialItem?: ArmyItem;
  onSelect: (site: SilverMine) => void; onActivity?: () => void;
}) {
  const palette = useCommandPalette();
  const now = useScreenNow(5000) + offset;
  const [kind, setKind] = useState<ExpeditionKind | 'all'>('all');
  const [item, setItem] = useState(initialItem);
  const [starterOnly, setStarterOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const ordered = useMemo(() => nearbyExpeditions(sites, home, now), [sites, home, now]);
  const prizes = useMemo(() => {
    const table = new Map<string, ReturnType<typeof fieldLootDrops>>();
    for (const source of Object.keys(EXPEDITION_SITES) as ExpeditionKind[]) {
      for (let level = 1; level <= 5; level++) table.set(source + level, fieldLootDrops(loot, source, level));
    }
    return table;
  }, [loot]);
  const visible = ordered.filter(row => (kind === 'all' || row.kind === kind) && (!starterOnly || row.site.level === 1))
    .map(row => ({ ...row, drops: prizes.get(row.kind + row.site.level) ?? [] }))
    .filter(row => !item || row.drops.some(drop => drop.id === item));
  if (item) visible.sort((a, b) => Number(a.occupied) - Number(b.occupied)
    || (b.drops.find(drop => drop.id === item)?.chance ?? 0) - (a.drops.find(drop => drop.id === item)?.chance ?? 0)
    || a.distance - b.distance);
  return <View style={styles.stack} testID="world-resource-directory">
    <View style={styles.row}><Pickaxe size={15} color={palette.primary} /><Label localize size={11}>Resource sites</Label></View>
    {item && <View style={styles.filter}>
      <FieldItemIcon item={item} size={14} /><Caption localize size={12} style={styles.flex}>{ARMY_ITEMS[item].name}</Caption>
      <Btn3D label="Clear" material="paper" size="xs" onPress={() => { setItem(undefined); setLimit(PAGE); }} />
    </View>}
    {onActivity && <Btn3D label="Active expeditions" material="steel" size="sm" fullWidth onPress={onActivity} />}
    <Tabs3D scrollable tabs={filters} active={kind} onChange={key => { setKind(key as typeof kind); setLimit(PAGE); }} material="teal" />
    {openCampaign && <Btn3D label="Starter sites" sublabel={freeFieldDispatch ? undefined : 'No supplies required'} material={starterOnly ? 'teal' : 'paper'}
      size="sm" fullWidth onPress={() => { setStarterOnly(value => !value); setLimit(PAGE); }} />}
    {!!visible.length && <Caption localize size={11}>{item ? 'Best drop chances at available sites first.' : 'Available sites first, then nearest to home.'}</Caption>}
    {visible.slice(0, limit).map(row => {
      const { site, kind: siteKind, occupied } = row;
      const rule = EXPEDITION_SITES[siteKind];
      const featuredDrop = item ? row.drops.find(drop => drop.id === item) : row.drops[0];
      const { minSilver, maxSilver, supplies } = miningRules(site.level, siteKind, openCampaign, freeFieldDispatch);
      return <Pressable key={site.id} testID={`resource-option-${site.id}`} accessibilityRole="button"
        accessibilityLabel={`${t(rule.name)} · ${t('Level')} ${site.level} · ${site.x}:${site.y} · ${t(occupied ? 'Occupied' : 'Available')}`}
        onPress={() => onSelect(site)} style={({ pressed }) => [styles.card, {
          backgroundColor: pressed ? palette.inset : palette.panel, borderColor: palette.border,
        }]}>
        <Svg width={48} height={48} viewBox="-52 -45 104 92" pointerEvents="none"><SilverMineArt kind={siteKind} occupied={occupied} /></Svg>
        <View style={styles.flex}>
          <ValueSm localize size={13}>{rule.name}</ValueSm>
          <View style={styles.row}>
            <MapPin size={10} color={palette.muted} />
            <Caption size={10}>{t('Level')} {site.level} · {site.x}:{site.y}</Caption>
          </View>
          <Caption size={11}><LocalizedMessage message="{{v1}}–{{v2}} potential silver" values={{ v1: minSilver.toLocaleString(), v2: maxSilver.toLocaleString() }} /></Caption>
          {featuredDrop ? <View style={styles.row}>
            <FieldItemIcon item={featuredDrop.id} size={11} />
            <Caption size={11} style={styles.flex} ink={featuredDrop.chance === 100 ? 'good' : 'muted'}>
              {t(ARMY_ITEMS[featuredDrop.id].name)} · {featuredDrop.chance}%
            </Caption>
          </View> : <Caption localize size={10}>{rule.detail}</Caption>}
          {openCampaign && !freeFieldDispatch && site.level === 1 && <Caption localize size={10} ink="good">No supplies required</Caption>}
          {!!supplies && <Caption size={10}>{t('Supplies')}: {supplies}</Caption>}
        </View>
        {occupied ? <LockKeyhole size={14} color={palette.warn} /> : <ChevronRight size={15} color={palette.primary} />}
      </Pressable>;
    })}
    {!visible.length && <Caption localize size={11}>No sites match this filter. Explore more of the map.</Caption>}
    {visible.length > limit && <Btn3D label="Show more" size="sm" fullWidth material="paper" onPress={() => setLimit(value => value + PAGE)} />}
  </View>;
}

const styles = StyleSheet.create({
  stack: { gap: 7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  filter: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 3 },
  card: { minHeight: 64, padding: 7, flexDirection: 'row', alignItems: 'center', gap: 7, borderWidth: 1, borderRadius: 9 },
});
