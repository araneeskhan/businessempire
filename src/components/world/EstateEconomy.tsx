import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Caption, Label, ValueSm, Well } from '../ui3d';
import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { publishedWealth, recentlyActive } from '../../data/worldMap';
import type { WorldEstate } from '../../data/world';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";


export const EstateEconomy = memo(function EstateEconomy({ estate, offset,compact=false }: { estate: WorldEstate; offset: number;compact?:boolean }) {
  const money = useGameStore(s => estate.mine ? s.money : null);
  const now = useScreenNow(10_000) + offset;
  const synced = Date.parse(estate.synced_at ?? '');
  return <View style={s.root}>
    <Well contentStyle={s.row}><View style={s.metric}><Label localize size={10}>{estate.mine ? 'EMPIRE NET WORTH' : 'PUBLIC NET WORTH'}</Label>
      <ValueSm size={compact?15:18} numberOfLines={1} adjustsFontSizeToFit>{publishedWealth(estate.mine ? useGameStore.getState().netWorth() : estate.net_worth)}</ValueSm></View>
      <View style={s.metric}><Label localize size={10}>{estate.mine ? 'BUSINESS CASH' : 'LIFETIME EARNED'}</Label>
        <ValueSm size={compact?15:18} numberOfLines={1} adjustsFontSizeToFit>{publishedWealth(money?.toString() ?? estate.total_earned)}</ValueSm></View>
      {compact && <View style={s.metric}><Label localize size={10}>Power</Label>
        <ValueSm size={15} numberOfLines={1} adjustsFontSizeToFit>{Math.round(estate.power).toLocaleString()}</ValueSm></View>}
    </Well>
    {!estate.mine && <Caption localize size={9}><GameLocalizedMessage message={"{{v1}} / Not military credits"} values={{v1: (Number.isFinite(synced) ? `Cloud record / ${new Date(synced).toLocaleString()}` : 'No public economy record synced yet')}} /></Caption>}
    {recentlyActive(estate, now) && <Caption localize size={10} ink="good">Recently active in World</Caption>}
    {!!estate.prestige_count && <Caption localize size={10}><GameLocalizedMessage message={"Prestige {{v1}}"} values={{v1: (estate.prestige_count)}} /></Caption>}
  </View>;
});
const s = StyleSheet.create({ root: { gap: 7 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, padding: 9 }, metric: { flexGrow: 1, flexBasis: 72, minWidth: 0, gap: 4 } });
