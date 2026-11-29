import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowUpRight, Check, Coins, Crown, LockKeyhole, MapPin, Medal, Star } from 'lucide-react-native';
import { Btn3D, Caption, HeroPortrait, T3D, Value, Well } from '../ui3d';
import { ShowcaseCard } from '../ui3d/ShowcaseCard';
import { useScreenNow } from '../../context/ClockContext';
import { WORLD_GENERALS, generalUpgrade, type WorldGeneralId } from '../../data/worldGenerals';
import type { WorldSnapshot } from '../../data/world';
import { CommandProgress, useCommandPalette } from '../world/CommandUI';
import type { MilitaryAction } from '../world/WorldWarRoom';
import { t, useLanguage } from '../../i18n';

const ids = Object.keys(WORLD_GENERALS) as WorldGeneralId[];
const accents = { quartermaster:'#B9C789', vanguard:'#D9A377', pathfinder:'#9CBFD2' } as const;

export function ArmyGenerals({ snapshot, busy, offset, onAction, onFindSeals }: {
  snapshot: WorldSnapshot; busy: boolean; offset: number; onAction: MilitaryAction; onFindSeals?: () => void;
}) {
  const language = useLanguage();
  const palette = useCommandPalette();
  const now = useScreenNow(5000) + offset;
  const [selection, setSelection] = useState<WorldGeneralId | null>(null);
  const { generals: command, army_inventory: inventory } = snapshot;
  if (!command || !inventory) return <Caption localize>Temporarily unavailable. Please try again later.</Caption>;

  const id = selection ?? command.active ?? ids[0];
  const rule = WORLD_GENERALS[id];
  const rank = command.ranks[id] ?? 0, xp = command.xp[id] ?? 0;
  const campaign = !!snapshot.account?.campaign_version;
  const active = command.active === id;
  const marches = snapshot.jobs.filter(job => ['raid','duel','spy','objective','mine'].includes(job.kind));
  const deployed = marches.length > 0 || !!snapshot.mining_missions?.length;
  const commandersOut = new Set([...marches, ...(snapshot.mining_missions ?? [])].map(march => march.general_id));
  const cooldown = Math.max(0, Math.ceil(((Date.parse(command.change_at ?? '') || 0) + 300000 - now) / 1000));
  const cost = rank ? generalUpgrade(rank) : { silver: 8000, seals: 3, xp: 0 };
  const seals = inventory.items.command_seal ?? 0;
  const canPay = inventory.silver >= cost.silver && seals >= cost.seals && xp >= cost.xp;
  const format = (n: number) => n.toLocaleString(language.code);

  return <View style={s.stack} testID="army-generals">
    <Well contentStyle={s.wallet}>
      <View style={s.walletItem}><Coins size={18} color={palette.warn} /><View style={s.flex}>
        <Caption localize size={10}>Silver</Caption><Value size={18}>{format(inventory.silver)}</Value>
      </View></View>
      <View style={s.walletItem}><Crown size={18} color={palette.warn} /><View style={s.flex}>
        <Caption localize size={10}>Command seals</Caption><Value size={18}>{format(seals)}</Value>
      </View></View>
    </Well>
    <View style={s.selectors}>
      {ids.map(generalId => {
        const general = WORLD_GENERALS[generalId], generalRank = command.ranks[generalId] ?? 0;
        const chosen = generalId === id;
        const status = !generalRank ? 'Locked' : campaign && commandersOut.has(generalId) ? 'Deployed'
          : command.active === generalId ? 'Home commander' : 'Available';
        return <Pressable key={generalId} testID={`general-select-${generalId}`} accessibilityRole="tab"
          accessibilityState={{ selected: chosen }} accessibilityLabel={general.name}
          onPress={() => setSelection(generalId)} style={({ pressed }) => [s.selector, {
            borderColor: chosen ? palette.good : palette.border,
            backgroundColor: chosen || pressed ? palette.inset : palette.panel,
          }]}>
          <HeroPortrait hero={general.portrait} size={38} material={general.material} silhouette={!generalRank} />
          <Caption localize size={11}>{general.role}</Caption>
          <Caption localize size={10} ink={status === 'Deployed' ? 'warn' : 'muted'}>{status}</Caption>
        </Pressable>;
      })}
    </View>
    <ShowcaseCard title={rule.name} subtitle={rule.role} accent={accents[id]}
      art={<HeroPortrait hero={rule.portrait} size={105} material={rule.material} silhouette={!rank} />} testID="general-detail-card" />
    <Caption localize size={11}>The same commander serves your home army in Heroes. World rank and home hero level are still tracked separately.</Caption>
    <Well contentStyle={s.detail}>
      <View style={s.row}>
        {rank ? <Medal size={20} color={palette.warn} /> : <LockKeyhole size={17} color={palette.warn} />}
        <View style={s.flex}>
          <T3D localize size={15} stroke={0}>{rule.effect}</T3D>
          <Caption size={11}>{rank ? `${t('Rank')} ${rank}` : t('Locked')}</Caption>
        </View>
        <View style={s.stars} accessible={false}>
          {[1,2,3].map(star => <Star key={star} size={14} color={rank >= star ? '#C69538' : palette.muted} fill={rank >= star ? '#F2CD73' : 'none'} />)}
        </View>
      </View>
      <View style={s.wallet}>
        <View style={s.flex}><Caption localize size={10}>{active ? 'Active bonus' : 'When assigned'}</Caption><Value size={19}>{rank ? `${rule.perRank * rank}%` : '—'}</Value></View>
        {rank < 3 && <>
          <ArrowUpRight size={16} color={palette.good} />
          <View style={s.flex}><Caption localize size={10}>Next rank</Caption><Value ink="good" size={19}>{rule.perRank * (rank + 1)}%</Value></View>
        </>}
      </View>
      {rank > 0 && <View style={s.detail}>
        <Caption size={11}>{`${format(xp)}${rank < 3 ? ` / ${format(cost.xp)}` : ''} XP`}</Caption>
        {rank < 3 && <CommandProgress value={xp / cost.xp} tone="good" />}
      </View>}
      {rank < 3 && <>
        <Caption size={11} ink={canPay ? 'muted' : 'warn'}>{format(cost.silver)} {t('Silver')} · {cost.seals} {t('Command seals')}</Caption>
        <Btn3D testID={`general-progress-${id}`} label={rank ? 'Promote' : 'Recruit general'} material={rule.material} size="sm" fullWidth
          disabled={busy || !canPay} onPress={() => { void onAction(rank ? 'general_upgrade' : 'general_recruit', { general_id:id }, 'Command updated'); }} />
        {onFindSeals && seals < cost.seals && <Btn3D label="Find sites" material="paper" size="sm" fullWidth
          disabled={busy} icon={<MapPin size={15} color={palette.primary} />} onPress={onFindSeals} />}
      </>}
      {rank > 0 && <Btn3D testID={`general-equip-${id}`}
        label={campaign ? active ? 'Home commander' : 'Set home commander' : active ? 'Active general' : 'Assign commander'}
        material={active ? 'steel' : 'teal'} size="sm" fullWidth disabled={busy || active || deployed || cooldown > 0}
        icon={active ? <Check size={16} color="#DBF0E3" /> : undefined}
        onPress={() => { void onAction('general_equip', { general_id:id }, 'Command updated'); }} />}
      {!active && deployed && <Caption localize ink="warn" size={11}>{campaign
        ? 'You can change the home commander after troops return. Available generals can still lead new missions.'
        : 'Troops must return before changing generals'}</Caption>}
      {!active && cooldown > 0 && <Caption size={11}>{t('Command change cooldown')} · {Math.ceil(cooldown / 60)} {t('min')}</Caption>}
    </Well>
    <Caption localize size={11}>Find command seals in ruins. Generals earn experience when expeditions return and after player raids.</Caption>
  </View>;
}
const s = StyleSheet.create({
  stack:{ gap:12 }, row:{ flexDirection:'row', alignItems:'center', gap:9 }, flex:{ flex:1, minWidth:0 },
  wallet:{ flexDirection:'row', alignItems:'center', gap:10, paddingVertical:6 },
  walletItem:{ flex:1, minWidth:0, flexDirection:'row', alignItems:'center', gap:7 },
  selectors:{ flexDirection:'row', flexWrap:'wrap', gap:7 },
  selector:{ flex:1, minWidth:85, alignItems:'center', gap:4, padding:6, borderWidth:1, borderRadius:10 },
  detail:{ gap:8, paddingVertical:5 }, stars:{ flexDirection:'row', gap:2 },
});

