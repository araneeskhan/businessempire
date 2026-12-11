import React, { memo, useCallback, useMemo, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent, useWindowDimensions } from 'react-native';
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Crown, Minus, Plus, RotateCcw, Search, TrendingDown, X } from 'lucide-react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useShallow } from 'zustand/react/shallow';
import { useGameStore } from '../../store/gameStore';
import { STOCK_CATALOG, type StockDef, type StockShortPosition } from '../../data/stocks';
import { getPlayerLevel } from '../../data/properties';
import { BOARDROOM_CATALOG } from '../../data/boardrooms';
import { maxAffordableStock, shortClosingQuote, shortOpeningQuote, stockQuota, STOCK_DIVIDEND_INTERVAL_MS, STOCK_FEE, type StockOrderSide } from '../../data/stockTrading';
import { useScreenNow } from '../../context/ClockContext';
import { BoardroomModal } from '../BoardroomModal';
import {SearchField3D} from '../ui3d/SearchField3D';
import {
  Bar3D, Btn3D, Caption, Chip3D, Icon3D, IconBtn3D, Input3D, Label, Modal3D, Panel,
  Slot3D, Surface3D, SurfaceProvider, Tabs3D, Value, ValueSm, Well,
  glyphOn, materialForColor, resolveMaterial, useInk, type GlyphName, type MaterialName,
} from '../ui3d';
import { useSkinTheme } from '../../theme/skinTheme';
import { ConfirmDialog, useToast } from '../ui';
import { fmt } from '../../theme/tokens';
import { formatDelta } from '../../utils/formatMoney';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";
import { toNumberSafe } from '../../lib/num';



type MarketFilter = 'all' | 'owned' | 'shorts' | 'gainers' | 'losers';
type MarketSort = 'name' | 'change' | 'value' | 'risk';
const sortNames: Record<MarketSort, string> = { name: 'Ticker', change: 'Top movers', value: 'Position value', risk: 'Lowest volatility' };
interface MarketRow { stock: StockDef; price: number; history: number[]; held: number; value: number; pnl: number; change: number; }
type OpenStock = (id: string, side?: StockOrderSide) => void;
const COMPANY_GLYPHS: Record<string, GlyphName> = {
  BIZX: 'hq', REAI: 'property', FINX: 'legal', LUXE: 'gem', MEGA: 'factory',
  TECH: 'research', GOLD: 'coins', SKYH: 'plane', STRS: 'rocket', XBIT: 'money',
};
const ORDER_MATERIAL: Record<StockOrderSide, MaterialName> = { buy: 'green', sell: 'blue', short: 'orange', cover: 'teal' };
const ORDER_LABEL: Record<StockOrderSide, string> = { buy: 'Buy', sell: 'Sell', short: 'Short', cover: 'Cover' };
const MARKET_FILTERS = [
  { key: 'all', label: 'Market' }, { key: 'owned', label: 'Owned' }, { key: 'shorts', label: 'Shorts' },
  { key: 'gainers', label: 'Gainers' }, { key: 'losers', label: 'Losers' },
];

export const StocksDesk = memo(function StocksDesk() {
  const state = useGameStore(useShallow(s => ({ prices: s.stockPrices, holdings: s.stockHoldings, costs: s.stockAvgCost, shorts: s.shortHoldings, profit: s.totalStockProfit })));
  const theme = useSkinTheme();
  const [query, setQuery] = useState(''), [filter, setFilter] = useState<MarketFilter>('all'), [sort, setSort] = useState<MarketSort>('name');
  const [sortOpen, setSortOpen] = useState(false);
  const [selected, setSelected] = useState<{ id: string; side: StockOrderSide } | null>(null);
  const [boardroom, setBoardroom] = useState<string | null>(null), [liquidate, setLiquidate] = useState(false);
  const toast = useToast();
  const select = useCallback<OpenStock>((id, side = 'buy') => { Keyboard.dismiss(); setSelected({ id, side }); }, []);
  const rows = useMemo<MarketRow[]>(() => STOCK_CATALOG.map(stock => {
    const price = state.prices[stock.id]?.price ?? stock.basePrice, history = state.prices[stock.id]?.history ?? [];
    const held = state.holdings[stock.id] ?? 0, base = history[0] ?? price;
    return { stock, price, history, held, value: price * held, pnl: (price - (state.costs[stock.id] ?? price)) * held,
      change: base > 0 ? (price / base - 1) * 100 : 0 };
  }), [state.prices, state.holdings, state.costs]);
  const owned = rows.filter(row => row.held > 0), total = owned.reduce((sum, row) => sum + row.value, 0);
  const pnl = owned.reduce((sum, row) => sum + row.pnl, 0);
  const largest = owned.reduce<MarketRow | undefined>((best, row) => !best || row.value > best.value ? row : best, undefined);
  const shown = useMemo(() => rows.filter(row => (!query.trim() || `${row.stock.ticker} ${row.stock.name} ${row.stock.sector}`.toLowerCase().includes(query.trim().toLowerCase()))
    && (filter === 'all' || filter === 'owned' && row.held > 0 || filter === 'shorts' && !!state.shorts[row.stock.id]
      || filter === 'gainers' && row.change > 0 || filter === 'losers' && row.change < 0))
    .sort((a, b) => sort === 'change' ? b.change - a.change : sort === 'value' ? b.value - a.value : sort === 'risk' ? a.stock.volatility - b.stock.volatility : a.stock.ticker.localeCompare(b.stock.ticker)),
  [rows, query, filter, sort, state.shorts]);
  const sellPreview = () => {
    const s = useGameStore.getState(), now = Date.now(), level = getPlayerLevel(s.xp);
    return rows.reduce((sum, row) => sum + row.price * Math.min(row.held, stockQuota(s.stockTradeWindows[row.stock.id], level, now).sell.remaining) * (1 - STOCK_FEE), 0);
  };
  return <SurfaceProvider material={theme.panel}><View style={s.flex}><ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <View style={s.body}>
      <Panel title="Stock Exchange" headerTone="gold" titleIcon={<Icon3D name="trending" material={glyphOn('gold')} size={21} flat />}
        titleRight={<MarketCash />} bodyStyle={s.summary}>
      {/* Before the first trade, three $0.00 tiles say nothing; one line says what to do. */}
      {owned.length || state.profit !== 0 || Object.keys(state.shorts).length ? <View style={s.metrics}>
        <Metric label="Portfolio value" value={fmt(total)} glyph="portfolio" featured />
        <Metric label="Open profit / loss" value={formatDelta(pnl)} tone={pnl >= 0 ? 'good' : 'bad'} />
        <Metric label="Realized + dividends" value={formatDelta(state.profit)} tone={state.profit >= 0 ? 'good' : 'bad'} />
      </View> : <View testID="stocks-first-trade" style={s.firstTrade}>
        <Slot3D size={40} material="gold" icon={<Icon3D name="trending" size={20} material={glyphOn('gold')} />} />
        <View style={s.flex}><ValueSm localize size={14}>No shares yet</ValueSm>
          <Caption localize size={12}>Pick a company below and press Trade. Dividends pay while you hold.</Caption></View>
      </View>}
      <DividendStatus />
      {!!owned.length && <><View style={s.heading}><ValueSm localize size={14}>Your holdings</ValueSm>
        <Btn3D label="Sell Available" material="blue" size="xs" disabled={sellPreview() <= 0}
          icon={<Icon3D name="portfolio" size={14} material={glyphOn('blue')} />} onPress={() => setLiquidate(true)} /></View>
        <View style={s.allocation}>{owned.map(row => <View key={row.stock.id} style={{ flex: row.value / Math.max(1, total), backgroundColor: row.stock.color }} />)}</View>
        <View style={s.legend}>{owned.map(row => <Pressable key={row.stock.id} onPress={() => select(row.stock.id)} style={s.legendItem} accessibilityRole="button" accessibilityLabel={`Trade ${row.stock.ticker}`}>
          <View style={[s.dot, { backgroundColor: row.stock.color }]} /><Caption size={11}>{row.stock.ticker} {Math.round(row.value / Math.max(1, total) * 100)}%</Caption></Pressable>)}</View>
        {!!largest && largest.value / Math.max(1, total) > 0.65 && <Caption localize size={11} ink="warn"><GameLocalizedMessage2 message={"{{v1}}: {{v2}}% of your long portfolio."} values={{v1: (largest.stock.ticker), v2: (Math.round(largest.value / total * 100))}} /></Caption>}</>}
      </Panel>
      <Tabs3D tabs={MARKET_FILTERS.map(tab => ({ ...tab, badge: tab.key === 'owned' ? owned.length : tab.key === 'shorts' ? Object.keys(state.shorts).length : undefined }))}
        active={filter} onChange={key => setFilter(key as MarketFilter)} scrollable material="blue" />
      <View style={s.toolbar}>
        <StockSearch query={query} onChange={setQuery} />
        <IconBtn3D material="blue" size={44} shape="squircle" icon={<ArrowUpDown size={18} color={resolveMaterial('blue').ink} />}
          accessibilityLabel="Sort stocks" onPress={() => { Keyboard.dismiss(); setSortOpen(true); }} />
      </View>
      <View style={s.heading}><Label size={11}>{shown.length} {shown.length === 1 ? 'company' : 'companies'}</Label><Caption size={11}>{sortNames[sort]}</Caption></View>
      {shown.map(row => <MarketListing key={row.stock.id} row={row} short={state.shorts[row.stock.id]} onSelect={select} />)}
      {!shown.length && <Well contentStyle={s.empty}>
        <Slot3D size={44} material="blue" icon={<Search size={22} color={resolveMaterial('blue').ink} />} />
        <Value localize size={16}>No matching stocks</Value><Caption localize size={12}>No companies in this selection.</Caption>
        <Btn3D label="Clear Filters" material="blue" size="sm" icon={<RotateCcw size={15} color={resolveMaterial('blue').ink} />}
          onPress={() => { setQuery(''); setFilter('all'); }} />
      </Well>}
    </View>
  </ScrollView>
    {sortOpen && <Modal3D visible title="Sort Stocks" onClose={() => setSortOpen(false)} maxWidth={360} bodyStyle={s.summary}>
      {(Object.keys(sortNames) as MarketSort[]).map(key => <Btn3D key={key} label={sortNames[key]} material={sort === key ? 'green' : theme.panel}
        size="md" fullWidth accessibilityLabel={`Sort by ${sortNames[key]}`} icon={sort === key ? <Check size={16} color={resolveMaterial('green').ink} /> : undefined}
        onPress={() => { setSort(key); setSortOpen(false); }} />)}
    </Modal3D>}
    {selected && <StockTicket stock={STOCK_CATALOG.find(stock => stock.id === selected.id)!} initialSide={selected.side} onClose={() => setSelected(null)}
      onBoardroom={() => { setBoardroom(selected.id); setSelected(null); }} />}
    {boardroom && <BoardroomModal stockId={boardroom} onClose={() => setBoardroom(null)} />}
    <ConfirmDialog visible={liquidate} variant="warning" title="Sell available portfolio shares" confirmLabel="Sell available" onCancel={() => setLiquidate(false)}
      description={`Base proceeds approximately ${fmt(sellPreview())}, after 2% fees and current quotas. Remaining shares stay invested. Majority sales can revoke boardroom control.`}
      onConfirm={() => { const result = useGameStore.getState().sellAllStocks(); setLiquidate(false);
        toast.show(result.revenue ? { variant: result.profit >= 0 ? 'success' : 'warning', title: `${fmt(result.revenue)} received`, subtitle: `Realized ${formatDelta(result.profit)}` }
          : { variant: 'info', title: 'No shares available to sell', subtitle: 'The trade quota may have changed' }); }} />
  </View></SurfaceProvider>;
});

const MarketCash = memo(function MarketCash() {
  const cash = useGameStore(state => state.money);
  const theme = useSkinTheme();
  return <Chip3D value={fmt(cash.toNumber())} tone={theme.well} iconTone="gold" height={26}
    icon={<Icon3D name="coins" size={15} material={glyphOn('gold')} />} style={s.cash} />;
});

function StockSearch({ query, onChange }: { query: string; onChange: (value: string) => void }) {
  return <SearchField3D value={query} onChangeText={onChange} maxLength={60} placeholder="Search companies"
    accessibilityLabel="Search ticker, company or sector" clearLabel="Clear stock search" style={s.flex}/>;
}

function Metric({ label, value, tone = 'primary', glyph, featured = false }: {
  label: string; value: string; tone?: 'primary' | 'good' | 'bad'; glyph?: GlyphName; featured?: boolean;
}) {
  return <Well style={[s.metric, featured && s.featuredMetric]} contentStyle={[s.metricBody, featured && s.featuredBody]}>
    {glyph && <Slot3D size={38} material="gold" icon={<Icon3D name={glyph} size={20} material={glyphOn('gold')} />} />}
    <View style={s.flex}><Label size={10} numberOfLines={2}>{label}</Label>
      <Value size={featured ? 23 : 18} ink={tone} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{value}</Value>
    </View>
  </Well>;
}
const DividendStatus = memo(function DividendStatus() {
  const now = useScreenNow(1000);
  const last = useGameStore(state => state.lastDividendTick), held = useGameStore(state => state.stockHoldings);
  const seconds = Math.max(0, Math.ceil((last + STOCK_DIVIDEND_INTERVAL_MS - now) / 1000));
  if (!Object.values(held).some(qty => qty > 0)) return null;
  return <Well contentStyle={s.dividend}>
    <Icon3D name="coins" size={23} material="gold" flat />
    <View style={s.flex}><ValueSm localize size={13}>Dividends</ValueSm><Caption localize size={11}>Next settlement</Caption></View>
    <View style={s.dividendTimer}><ValueSm localize size={14} ink="good">{seconds ? <GameLocalizedMessage2 message={"{{v1}}s"} values={{v1: (seconds)}} /> : 'Settling...'}</ValueSm></View>
  </Well>;
});
function MovementBadge({ change }: { change: number }) {
  const up = change >= 0, material = up ? 'green' : 'red', ink = resolveMaterial(material).ink;
  return <Surface3D material={material} radius={8} depth={2} stroke={1} grow={false} contentStyle={s.movement}>
    {up ? <ArrowUp size={12} color={ink} /> : <ArrowDown size={12} color={ink} />}
    <ValueSm size={11}>{Math.abs(change).toFixed(1)}%</ValueSm>
  </Surface3D>;
}
const MarketListing = memo(function MarketListing({ row, short, onSelect }: { row: MarketRow; short?: StockShortPosition; onSelect: OpenStock }) {
  const material = materialForColor(row.stock.color, 'blue');
  const shortPnl = short ? shortClosingQuote(short, row.price, short.shares).pnl : 0;
  return <Panel padding={12} bodyStyle={s.listingBody}>
    <Pressable style={s.companyHeading} onPress={() => onSelect(row.stock.id)} accessibilityRole="button" accessibilityLabel={`Open ${row.stock.ticker} trade ticket`}>
      <Slot3D size={46} material={material} icon={<Icon3D name={COMPANY_GLYPHS[row.stock.id] ?? 'trending'} size={25} material={glyphOn(material)} />} />
      <View style={s.flex}>
        <View style={s.companyTicker}><Value size={17}>{row.stock.ticker}</Value>{short && <Label localize size={9} ink="warn">SHORT</Label>}</View>
        <Caption localize size={12} numberOfLines={2}>{row.stock.name}</Caption><Caption size={10}>{row.stock.sector}</Caption>
      </View>
      <View style={s.priceColumn}>
        <Value size={19} numberOfLines={1} adjustsFontSizeToFit>{fmt(row.price)}</Value>
        <MovementBadge change={row.change} />
      </View>
    </Pressable>
    <Well contentStyle={s.positionRow}>
      <View style={s.positionMetric}>
        <Label localize size={10}>{row.held ? 'Your shares' : short ? 'Short shares' : 'Dividend / share'}</Label>
        <ValueSm localize size={15}>{row.held ? row.held.toLocaleString() : short ? short.shares.toLocaleString() : <GameLocalizedMessage message={"{{v1}}/min"} values={{v1: (fmt(row.price * row.stock.dividendPct))}} />}</ValueSm>
      </View>
      <View style={s.positionMetric}>
        <Label localize size={10}>{row.held || short ? 'Position profit / loss' : 'Volatility'}</Label>
        <ValueSm size={15} ink={row.held ? row.pnl >= 0 ? 'good' : 'bad' : short ? shortPnl >= 0 ? 'good' : 'bad' : 'primary'}>
          {row.held ? formatDelta(row.pnl) : short ? formatDelta(shortPnl) : `${(row.stock.volatility * 100).toFixed(0)}%`}
        </ValueSm>
      </View>
    </Well>
    <View style={s.cardFooter}>
      <View style={s.sparkline}><PriceChart history={row.history} height={36} /></View>
      <Btn3D label="Trade" material="blue" size="sm" icon={<ArrowUpDown size={15} color={resolveMaterial('blue').ink} />}
        onPress={() => onSelect(row.stock.id)} />
      {row.held > 0 && <Btn3D label="Sell" material="green" size="sm" onPress={() => onSelect(row.stock.id, 'sell')} />}
      {short && !row.held && <Btn3D label="Cover" material="teal" size="sm" onPress={() => onSelect(row.stock.id, 'cover')} />}
    </View>
  </Panel>;
});
const PriceChart = memo(function PriceChart({ history, height }: { history: number[]; height: number }) {
  const ink = useInk();
  const [width, setWidth] = useState(0);
  const measure = useCallback((event: LayoutChangeEvent) => {
    const next = Math.round(event.nativeEvent.layout.width);
    if (next > 0) setWidth(previous => previous === next ? previous : next);
  }, []);
  const points = history.filter(Number.isFinite).slice(-24), low = Math.min(...points), high = Math.max(...points);
  const range = high - low, y = (v: number) => range ? height - 4 - (v - low) / range * (height - 8) : height / 2;
  const step = (width - 8) / Math.max(1, points.length - 1), color = points[points.length - 1] >= points[0] ? ink.good : ink.bad;
  const line = points.map((v, i) => `${i ? 'L' : 'M'}${(4 + step * i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  return <View style={[s.chart, { height }]} onLayout={measure}>
    {width > 8 && points.length >= 2 ? <Svg width={width} height={height} accessibilityLabel="Recent stock price history">
      <Path d={`${line} L${width - 4} ${height} L4 ${height} Z`} fill={color} opacity={0.1} />
      <Path d={line} stroke={color} strokeWidth={2} fill="none" strokeLinejoin="round" />
      <Circle cx={width - 4} cy={y(points[points.length - 1])} r={2.5} fill={color} />
    </Svg> : <View style={s.chartPlaceholder}><Caption localize size={10}>History pending</Caption></View>}
  </View>;
});

const StockTicket = memo(function StockTicket({ stock, initialSide, onClose, onBoardroom }: {
  stock: StockDef; initialSide: StockOrderSide; onClose: () => void; onBoardroom: () => void;
}) {
  const state = useGameStore(useShallow(s => ({ price: s.stockPrices[stock.id], held: s.stockHoldings[stock.id] ?? 0, average: s.stockAvgCost[stock.id],
    short: s.shortHoldings[stock.id], window: s.stockTradeWindows[stock.id], money: s.money, xp: s.xp, whispers: s.whispers, boardroom: s.boardrooms[stock.id] })));
  const [side, setSide] = useState<StockOrderSide>(initialSide), [quantity, setQuantity] = useState(1), [confirmShort, setConfirmShort] = useState(false);
  const theme = useSkinTheme(), toast = useToast(), now = useScreenNow(1000), { height } = useWindowDimensions();
  const price = state.price?.price ?? stock.basePrice, history = state.price?.history ?? [], quota = stockQuota(state.window, getPlayerLevel(state.xp), now);
  const max = side === 'buy' ? maxAffordableStock(price, toNumberSafe(state.money), quota.buy.remaining) : side === 'sell' ? Math.min(state.held, quota.sell.remaining)
    : side === 'short' ? maxAffordableStock(price, toNumberSafe(state.money), quota.limit, true) : Math.min(state.short?.shares ?? 0, quota.limit);
  const count = Math.min(quantity, max), opening = shortOpeningQuote(price, count), closing = state.short ? shortClosingQuote(state.short, price, count) : null;
  const cost = price * count, fee = side === 'short' ? opening.fee : side === 'cover' ? 0 : cost * STOCK_FEE;
  const total = side === 'short' ? opening.total : side === 'cover' ? closing?.returnedCash ?? 0 : side === 'sell' ? cost - fee : cost + fee;
  const reason = count > 0 ? null : side === 'buy' ? quota.buy.remaining ? 'Not enough cash for one share.' : `Buy quota resets in ${quota.buy.seconds}s.`
    : side === 'sell' ? state.held ? `Sell quota resets in ${quota.sell.seconds}s.` : 'No long shares to sell.' : side === 'short' ? 'Not enough cash for margin and fees.' : 'No short position to cover.';
  const whisper = state.whispers.find(item => item.ticker === stock.ticker && item.expiresAt > now);
  const material = materialForColor(stock.color, 'blue');
  const orderMaterial = ORDER_MATERIAL[side];
  const validHistory = history.filter(Number.isFinite);
  const firstPrice = validHistory[0] ?? price;
  const change = firstPrice > 0 ? (price / firstPrice - 1) * 100 : 0;
  const execute = () => {
    Keyboard.dismiss();
    const current = useGameStore.getState(); let ok = false, result = '';
    if (side === 'buy') { ok = current.buyStock(stock.id, count); result = `${count} shares added`; }
    else if (side === 'sell') { ok = current.sellStock(stock.id, count); result = `${count} shares sold`; }
    else if (side === 'short') { ok = current.shortStock(stock.id, count); result = `${count} shares shorted`; }
    else { const covered = current.coverShort(stock.id, count); ok = !!covered; result = covered ? `${fmt(covered.returnedCash)} returned / ${formatDelta(covered.pnl)} trading P&L` : ''; }
    setConfirmShort(false);
    toast.show(ok ? { variant: 'success', title: `${stock.ticker} order executed`, subtitle: result } : { variant: 'warning', title: 'Order not executed', subtitle: 'Cash, holdings or quota changed. Review the updated ticket.' });
  };
  return <><Modal3D visible title={stock.ticker} headerTone={material}
    titleIcon={<Icon3D name={COMPANY_GLYPHS[stock.id] ?? 'trending'} material={glyphOn(material)} size={21} flat />}
    onClose={() => { Keyboard.dismiss(); onClose(); }} maxWidth={460} scrollable
    maxBodyHeight={Math.max(140, Math.min(470, height - 240))} bodyStyle={s.ticketBody}
    footer={<View style={s.ticketFooter}>
      <View style={s.heading}><Caption localize size={11}>{side === 'sell' ? 'Base proceeds' : side === 'cover' ? 'Cash returned' : 'Cash required'}</Caption>
        <Value size={20} numberOfLines={1} adjustsFontSizeToFit>{fmt(total)}</Value></View>
      <Btn3D label={`${ORDER_LABEL[side]} ${count.toLocaleString()} ${count === 1 ? 'share' : 'shares'}`} disabled={!count}
        material={orderMaterial} size="md" fullWidth
        icon={side === 'short' ? <TrendingDown size={17} color={resolveMaterial(orderMaterial).ink} />
          : side === 'sell' ? <Minus size={17} color={resolveMaterial(orderMaterial).ink} />
          : <Icon3D name={side === 'buy' ? 'plus' : 'shield'} size={17} material={glyphOn(orderMaterial)} />}
        onPress={() => { Keyboard.dismiss(); if (side === 'short') setConfirmShort(true); else execute(); }} />
    </View>}>
    <View style={s.companyHeading}>
      <Slot3D size={48} material={material} icon={<Icon3D name={COMPANY_GLYPHS[stock.id] ?? 'trending'} size={26} material={glyphOn(material)} />} />
      <View style={s.flex}><Value localize size={18} numberOfLines={2}>{stock.name}</Value><Caption size={12}>{stock.sector}</Caption></View>
      <View style={s.priceColumn}><Value size={23} numberOfLines={1} adjustsFontSizeToFit>{fmt(price)}</Value><MovementBadge change={change} /></View>
    </View>
    <Well contentStyle={s.chartWell}>
      <View style={s.heading}><Label localize size={10}>Recent price</Label><Caption localize size={11}><GameLocalizedMessage2 message={"Volatility {{v1}}%"} values={{v1: ((stock.volatility * 100).toFixed(0))}} /></Caption></View>
      <PriceChart history={history} height={96} />
      {validHistory.length > 0 && <View style={s.heading}>
        <Caption localize size={11}><GameLocalizedMessage2 message={"Low {{v1}}"} values={{v1: (fmt(Math.min(...validHistory)))}} /></Caption><Caption localize size={11}><GameLocalizedMessage2 message={"High {{v1}}"} values={{v1: (fmt(Math.max(...validHistory)))}} /></Caption>
      </View>}
    </Well>
    <View style={s.metrics}><Metric label="Your shares" value={state.held.toLocaleString()} /><Metric label="Average cost" value={fmt(state.average ?? 0)} />
      {state.short && <><Metric label="Short shares" value={state.short.shares.toLocaleString()} /><Metric label="Locked collateral" value={fmt(state.short.collateral)} /></>}
    </View>
    <Caption localize size={12}><GameLocalizedMessage2 message={"Base dividend: {{v1}} / minute"} values={{v1: (fmt(price * state.held * stock.dividendPct))}} /></Caption>
    {state.short?.marginCallWarning && <Well contentStyle={s.alert}>
      <Icon3D name="warning" size={22} material="red" flat /><Caption localize size={12} ink="bad" containerStyle={s.flex}>Margin warning. This position is nearing forced liquidation.</Caption>
    </Well>}
    {whisper && <Well contentStyle={s.intel}>
      <View style={s.row}><Icon3D name="spy" size={22} material={whisper.sentiment === 'bullish' ? 'green' : 'red'} flat />
        <View style={s.flex}><Label size={10} ink={whisper.sentiment === 'bullish' ? 'good' : 'bad'}>{whisper.sentiment}</Label>
          <Caption size={11}>{whisper.source}</Caption></View></View>
      <ValueSm size={13}>{whisper.headline}</ValueSm>
      <Caption localize size={11}><GameLocalizedMessage2 message={"Expires in {{v1}}s"} values={{v1: (Math.max(0, Math.ceil((whisper.expiresAt - now) / 1000)))}} /></Caption>
    </Well>}
    <Tabs3D tabs={[{ key: 'buy', label: 'Buy' }, { key: 'sell', label: 'Sell' }, { key: 'short', label: 'Short' }, { key: 'cover', label: 'Cover' }]}
      active={side} material={orderMaterial}
      onChange={key => { setSide(key as StockOrderSide); setQuantity(1); }} />
    <View style={s.heading}><View style={s.flex}><Label localize size={11}>Shares</Label><Caption localize size={11}><GameLocalizedMessage message={"{{v1}} available"} values={{v1: (max.toLocaleString())}} /></Caption></View>
      <Well contentStyle={s.quantity}>
        <IconBtn3D material={theme.panel} size={34} shape="squircle" icon={<Minus size={17} color={resolveMaterial(theme.panel).ink} />}
          accessibilityLabel="Decrease stock quantity" disabled={count <= 0} onPress={() => setQuantity(Math.max(0, count - 1))} />
        <Input3D value={String(count)} accessibilityLabel="Stock share quantity" selectTextOnFocus keyboardType="number-pad" maxLength={6}
          onChangeText={value => setQuantity(Math.min(max, Number(value.replace(/[^0-9]/g, '')) || 0))} style={s.quantityInput} />
        <IconBtn3D material={theme.panel} size={34} shape="squircle" icon={<Plus size={17} color={resolveMaterial(theme.panel).ink} />}
          accessibilityLabel="Increase stock quantity" disabled={count >= max} onPress={() => setQuantity(Math.min(max, count + 1))} />
      </Well></View>
    <View style={s.presets}>{[1, 10, 25].map(n => <Btn3D key={n} label={String(n)} material={count === n ? 'gold' : theme.panel}
      size="sm" style={s.preset} disabled={n > max} onPress={() => setQuantity(n)} />)}
      <Btn3D label="Max" material={count === max && max > 0 ? 'gold' : theme.panel} size="sm" style={s.preset} disabled={!max} onPress={() => setQuantity(max)} /></View>
    <Well contentStyle={s.quote}><Quote label={side === 'short' ? 'Margin collateral' : side === 'cover' ? 'Released collateral' : 'Share value'} value={fmt(side === 'short' ? opening.collateral : side === 'cover' ? closing?.collateral ?? 0 : cost)} />
      <Quote label={side === 'cover' ? 'Trading P&L' : 'Transaction fee (2%)'} value={side === 'cover' ? formatDelta(closing?.pnl ?? 0) : fmt(fee)} />
      <Quote label="Cash available" value={fmt(toNumberSafe(state.money))} /></Well>
    {side === 'buy' || side === 'sell' ? <View style={s.quota}>
      <View style={s.heading}><Label localize size={10}><GameLocalizedMessage2 message={"{{v1}} quota"} values={{v1: (ORDER_LABEL[side])}} /></Label><ValueSm size={12}>{quota[side].remaining} / {quota.limit}</ValueSm></View>
      <Bar3D value={(quota.limit - quota[side].remaining) / quota.limit} material={orderMaterial} height={12} animate={false} />
      <Caption localize size={11}>{quota[side].seconds ? <GameLocalizedMessage message={"Resets in {{v1}}s"} values={{v1: (quota[side].seconds)}} /> : 'New minute window'}</Caption>
    </View> : <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} shares maximum per order{{v2}}"} values={{v1: (quota.limit), v2: (side === 'short' ? ' / 50% collateral + 2% opening fee' : ' / Opening fees are not refunded')}} translateValues={["v2"]} /></Caption>}
    {!!reason && <Caption size={12} ink="warn">{reason}</Caption>}
    {side === 'sell' && state.boardroom?.takenOver && state.held - count < (state.boardroom.controlShares ?? BOARDROOM_CATALOG[stock.id]?.takeoverReqShares ?? Infinity)
      && <Caption localize size={12} ink="warn">This sale removes majority control and deactivates boardroom perks.</Caption>}
    {BOARDROOM_CATALOG[stock.id] && <Btn3D label={state.boardroom?.takenOver ? 'Open Boardroom' : 'Boardroom'}
      sublabel={state.boardroom?.takenOver ? 'Chairman' : `${(state.held / BOARDROOM_CATALOG[stock.id].totalShares * 100).toFixed(1)}% stake`}
      material="gold" size="md" fullWidth icon={<Crown size={17} color={resolveMaterial('gold').ink} />}
      onPress={() => { Keyboard.dismiss(); onBoardroom(); }} />}
  </Modal3D><ConfirmDialog visible={confirmShort} variant="warning" title={`Short ${stock.ticker}?`} confirmLabel="Open short" onCancel={() => setConfirmShort(false)} onConfirm={execute}
    description={`${count} shares / ${fmt(opening.collateral)} locked collateral + ${fmt(opening.fee)} opening fee. A rising price can trigger forced liquidation and loss of collateral.`} /></>;
});
function Quote({ label, value }: { label: string; value: string }) {
  return <View style={s.row}><Caption size={12} containerStyle={s.flex}>{label}</Caption>
    <ValueSm size={14} numberOfLines={1} adjustsFontSizeToFit containerStyle={s.quoteValue} style={s.quoteText}>{value}</ValueSm></View>;
}
const s = StyleSheet.create({
  firstTrade: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4 },
  flex: { flex: 1, minWidth: 0 },
  content: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 40 },
  body: { maxWidth: 720, width: '100%', alignSelf: 'center', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  summary: { gap: 12 },
  cash: { maxWidth: 124 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flexGrow: 1, flexBasis: '46%', minWidth: 108 },
  metricBody: { padding: 10, minHeight: 76, justifyContent: 'center' },
  featuredMetric: { flexBasis: '100%' },
  featuredBody: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 78 },
  dividend: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  dividendTimer: { width: 76, alignItems: 'flex-end' },
  allocation: { flexDirection: 'row', height: 10, borderRadius: 4, overflow: 'hidden' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 30 },
  dot: { width: 7, height: 7, borderRadius: 3 },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  search: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 8, minHeight: 44 },
  input: { flex: 1, minWidth: 0, height: 44, fontFamily: 'Fredoka_500Medium', fontSize: 14, padding: 0 },
  searchClear: { width: 28, height: 32, alignItems: 'center', justifyContent: 'center' },
  listingBody: { gap: 10 },
  companyHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  companyTicker: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  priceColumn: { alignItems: 'flex-end', gap: 5, minWidth: 76, maxWidth: '40%' },
  movement: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 3 },
  positionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, padding: 10 },
  positionMetric: { flex: 1, minWidth: 100, gap: 4 },
  cardFooter: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  sparkline: { flex: 1, minWidth: 64 },
  chart: { width: '100%', overflow: 'hidden' },
  chartPlaceholder: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  chartWell: { padding: 10, gap: 8 },
  empty: { alignItems: 'center', gap: 12, padding: 24 },
  ticketBody: { gap: 14 },
  ticketFooter: { padding: 12, gap: 10 },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 },
  intel: { padding: 10, gap: 8 },
  quantity: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 4, minHeight: 44 },
  quantityInput: { width: 66, textAlign: 'center', fontFamily: 'Fredoka_600SemiBold', fontSize: 17, padding: 0 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preset: { flexGrow: 1, flexBasis: '20%', minWidth: 48 },
  quote: { gap: 12, padding: 12 },
  quoteValue: { maxWidth: '52%', minWidth: 0, alignItems: 'flex-end' },
  quoteText: { textAlign: 'right' },
  quota: { gap: 8 },
});
