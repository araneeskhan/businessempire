import React, { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowUpRight } from 'lucide-react-native';
import { useGameStore } from '../../store/gameStore';
import { PROPERTY_CATALOG, getPropertyBaseNetPerSecond } from '../../data/properties';
import { STOCK_CATALOG } from '../../data/stocks';
import type { DashboardDestination } from '../../store/dashboardSelector';
import { Caption, Icon3D, Label, Panel, ValueSm, useInk } from '../ui3d';
import { fmtIPS } from '../../theme/tokens';
import { LocalizedMessage } from '../../i18n/LocalizedText';

export const DashboardMarkets = memo(function DashboardMarkets({ onOpen }: { onOpen: (destination: DashboardDestination) => void }) {
  const prices = useGameStore(s => s.stockPrices), owned = useGameStore(s => s.ownedProperties);
  const enterprises = useGameStore(s => s.enterprises), ink = useInk();
  const movers = useMemo(() => STOCK_CATALOG.flatMap(stock => {
    const price = prices[stock.id];
    const previous = price?.history[0];
    if (!price || price.history.length < 2 || !previous || previous <= 0 || !Number.isFinite(price.price)) return [];
    const change = (price.price - previous) / previous * 100;
    return Number.isFinite(change) ? [{ ...stock, change }] : [];
  }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 4), [prices]);
  const performers = useMemo(() => PROPERTY_CATALOG.flatMap(def => {
    const property = owned[def.id];
    return property?.count ? [{ def, property, income: getPropertyBaseNetPerSecond(def, property, enterprises.includes(def.id)) }] : [];
  }).sort((a, b) => b.income - a.income).slice(0, 3), [owned, enterprises]);

  return <View style={s.section}>
    <Panel title="Market movers" headerTone="teal" padding={0}>
      <View style={s.note}><Caption localize size={11}>Change across recorded price history</Caption></View>
      {movers.map((m, i) => <Panel.Row key={m.id} first={i === 0}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open stocks. ${m.ticker}, ${m.change.toFixed(1)} percent`}
          style={({ pressed }) => [s.row, pressed && s.pressed]} onPress={() => onOpen({ kind: 'screen', tab: 'Empire', focus: 'stocks' })}>
          <Icon3D name={m.change >= 0 ? 'trending' : 'trendingDown'} size={22} material={m.change >= 0 ? 'green' : 'red'} />
          <View style={s.flex}><ValueSm size={14}>{m.ticker}</ValueSm><Caption localize size={11}>{m.name}</Caption></View>
          <ValueSm ink={m.change >= 0 ? 'good' : 'bad'} size={14}>{m.change >= 0 ? '+' : ''}{m.change.toFixed(1)}%</ValueSm>
          <ArrowUpRight size={17} color={ink.soft} />
        </Pressable>
      </Panel.Row>)}
      {!movers.length && <View style={s.note}><Caption localize>Waiting for a second market price update.</Caption></View>}
    </Panel>
    {!!performers.length && <Panel title="Property earners" headerTone="gold" padding={0}>
      <View style={s.note}><Caption localize size={11}>Base income before leases, districts, taxes and empire-wide effects</Caption></View>
      {performers.map(({ def, property, income }, i) => <Panel.Row key={def.id} first={i === 0}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Manage ${def.name}`} style={({ pressed }) => [s.row, pressed && s.pressed]}
          onPress={() => onOpen({ kind: 'screen', tab: 'Empire', focus: 'properties' })}>
          <Icon3D name="property" size={24} material={i === 0 ? 'gold' : 'blue'} />
          <View style={s.flex}><ValueSm localize size={14}>{def.name}</ValueSm><Label size={9}><LocalizedMessage message="{{v1}} OWNED / LEVEL {{v2}}"
            values={{ v1: property.count, v2: property.upgradeLevel }} /></Label></View>
          <ValueSm size={13} ink="good">{fmtIPS(income)}</ValueSm>
        </Pressable>
      </Panel.Row>)}
    </Panel>}
  </View>;
});
const s = StyleSheet.create({ section: { gap: 12 }, note: { padding: 12 }, row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  flex: { flex: 1, minWidth: 0, gap: 3 }, pressed: { opacity: 0.7 },
});
