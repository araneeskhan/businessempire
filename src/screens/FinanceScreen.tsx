import React, { useState, useEffect } from 'react';
import { useScreenNow } from '../context/ClockContext';
import { View, StyleSheet, ScrollView, Pressable, TextInput } from 'react-native';
import {
  useGameStore, STOCK_CATALOG, PROPERTY_CATALOG,
  CONTRACT_CATALOG, getAvailableContracts, getContractProgress,
  VENTURE_CATALOG, DEAL_REFRESH_SEC, AUCTION_DURATION_MS,
  CONTRABAND_CATALOG, TERRITORY_CATALOG,
  DEAL_RARITY_LABEL, getPlayerLevel,
} from '../store/gameStore';
import { CONTRACT_TYPE_LABEL } from '../data/contracts';
import { NPC_BIDDER_NAMES } from '../data/auctions';
import { CORRUPT_OFFICIALS } from '../data/corruptOfficials';
import { ConfirmDialog, EmptyState, useToast, EmojiIcon } from '../components/ui';
import { Icons } from '../theme/icons';
import { fmt, fmtIPS, fmtMult } from '../theme/tokens';
import {
  Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D, Modal3D,
  T3D, Value, ValueSm, Caption, Label,
  materialForColor, resolveMaterial, inkOnDark, type MaterialName, type InkRole,
} from '../components/ui3d';

// ─── Shared presentation ──────────────────────────────────────────────────────

/** A recessed KPI cell. */
function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {
  return (
    <Well style={s.flex1} contentStyle={s.cell}>
      <Value size={14} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/** Small material-tinted status chip. */
function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

function SectionTitle({ title, action }: { title: string; action?: string }) {
  return (
    <View style={s.sectionRow}>
      <T3D variant="heading" size={15} containerStyle={s.shrink} numberOfLines={1}>{title}</T3D>
      {!!action && <Caption size={11}>{action}</Caption>}
    </View>
  );
}

/** Tiny 20-tick sparkline. Kept as a plain View bar chart — no kit primitive needed. */
function MiniChart({ history, size = 20 }: { history: number[]; size?: number }) {
  const slice = history.slice(-20);
  const min   = Math.min(...slice);
  const max   = Math.max(...slice);
  const range = max - min || 1;
  const up    = slice[slice.length - 1] >= slice[0];
  const c     = up ? inkOnDark.good : inkOnDark.bad;
  return (
    <View style={[s.sparkline, { height: size }]}>
      {slice.map((v, i) => (
        <View
          key={i}
          style={{
            width: 2.5, borderRadius: 1.5,
            backgroundColor: i === slice.length - 1 ? c : c + '60',
            height: Math.max(2, ((v - min) / range) * (size - 2)),
          }}
        />
      ))}
    </View>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// STOCKS TAB
// ────────────────────────────────────────────────────────────────────────────
type StockFilter = 'all' | 'owned' | 'gainers' | 'losers';
const STOCK_QTY_OPTS = [
  { key: 'x1', label: '×1' }, { key: 'x10', label: '×10' },
  { key: 'x25', label: '×25' }, { key: 'x100', label: '×100' }, { key: 'max', label: 'MAX' },
];

function StocksTab() {
  const money            = useGameStore(s => s.money);
  const stockPrices      = useGameStore(s => s.stockPrices);
  const stockHoldings    = useGameStore(s => s.stockHoldings);
  const stockAvgCost     = useGameStore(s => s.stockAvgCost);
  const totalStockProfit = useGameStore(s => s.totalStockProfit);
  const portfolioValue   = useGameStore(s => s.stockPortfolioValue)();
  const buyStock         = useGameStore(s => s.buyStock);
  const sellStock        = useGameStore(s => s.sellStock);
  const sellAllStocks    = useGameStore(s => s.sellAllStocks);
  const claimDividends   = useGameStore(s => s.claimDividends);
  const lastDividendTick = useGameStore(s => s.lastDividendTick);
  const [qtySel, setQtySel] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<StockFilter>('all');
  const [confirmSellAll, setConfirmSellAll] = useState(false);
  const toast = useToast();
  const now   = useScreenNow();

  const divReady  = now - lastDividendTick >= 600_000;
  const totalHeld = Object.values(stockHoldings).reduce((a, b) => a + b, 0);

  const rows = STOCK_CATALOG.map(stock => {
    const sp        = stockPrices[stock.id] || { price: stock.basePrice, history: [] as number[] };
    const held      = stockHoldings[stock.id] || 0;
    const avgCost   = stockAvgCost[stock.id] ?? sp.price;
    const changePct = sp.history.length > 1 ? ((sp.price - sp.history[0]) / sp.history[0]) * 100 : 0;
    const unrealized = held > 0 ? (sp.price - avgCost) * held : 0;
    return { stock, sp, held, avgCost, changePct, unrealized, holdVal: held * sp.price };
  });

  const ownedRows = rows.filter(r => r.held > 0);
  const totalVal  = ownedRows.reduce((a, r) => a + r.holdVal, 0) || 1;
  const totalUnrealized = ownedRows.reduce((a, r) => a + r.unrealized, 0);
  const estDividend = ownedRows.reduce((a, r) => a + r.sp.price * r.held * r.stock.dividendPct, 0);

  const sorted     = [...rows].sort((a, b) => b.changePct - a.changePct);
  const topMover   = sorted[0];
  const worstMover = sorted[sorted.length - 1];

  const filtered = rows.filter(r =>
    filter === 'all' ? true :
    filter === 'owned' ? r.held > 0 :
    filter === 'gainers' ? r.changePct >= 0 :
    r.changePct < 0
  );

  function qtyFor(stockId: string, price: number): number {
    const sel = qtySel[stockId] ?? 'x1';
    if (sel === 'max') return Math.max(1, Math.floor(money / (price * 1.02)));
    return parseInt(sel.replace('x', ''), 10) || 1;
  }

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <View style={s.tileRow}>
        <Cell value={fmt(portfolioValue)} label="Holdings" />
        <Cell value={`${totalUnrealized >= 0 ? '+' : ''}${fmt(totalUnrealized)}`} label="Unrealized" ink={totalUnrealized >= 0 ? 'good' : 'bad'} />
        <Cell value={`${totalStockProfit >= 0 ? '+' : ''}${fmt(totalStockProfit)}`} label="Realized P&L" ink={totalStockProfit >= 0 ? 'good' : 'bad'} />
      </View>

      {topMover && worstMover && topMover !== worstMover && (
        <View style={s.pulseRow}>
          <Well style={s.flex1} contentStyle={s.pulseCell}>
            <Icons.arrowUp size={14} color={inkOnDark.good} />
            <ValueSm size={13} color={materialColor(topMover.stock.color)}>{topMover.stock.ticker}</ValueSm>
            <ValueSm size={12} ink="good">+{topMover.changePct.toFixed(1)}%</ValueSm>
          </Well>
          <Well style={s.flex1} contentStyle={s.pulseCell}>
            <Icons.arrowDown size={14} color={inkOnDark.bad} />
            <ValueSm size={13} color={materialColor(worstMover.stock.color)}>{worstMover.stock.ticker}</ValueSm>
            <ValueSm size={12} ink="bad">{worstMover.changePct.toFixed(1)}%</ValueSm>
          </Well>
        </View>
      )}

      {ownedRows.length > 0 && (
        <Panel padding={12}>
          <Label>Portfolio Allocation</Label>
          <View style={s.allocBar}>
            {ownedRows.map(r => (
              <View key={r.stock.id} style={{ flex: r.holdVal / totalVal, backgroundColor: r.stock.color }} />
            ))}
          </View>
          <View style={s.allocLegend}>
            {ownedRows.map(r => (
              <View key={r.stock.id} style={s.allocLegendItem}>
                <View style={[s.allocDot, { backgroundColor: r.stock.color }]} />
                <Caption size={11}>{r.stock.ticker} {((r.holdVal / totalVal) * 100).toFixed(0)}%</Caption>
              </View>
            ))}
          </View>
        </Panel>
      )}

      {totalHeld > 0 && (
        <View style={s.actionRow}>
          <Btn3D
            label={divReady ? 'Claim Dividends' : `Ready in ${Math.ceil((600_000 - (now - lastDividendTick)) / 60_000)}m`}
            sublabel={divReady ? fmt(estDividend) : undefined}
            material="blue"
            size="sm"
            style={s.flex1}
            muted={!divReady}
            haptic="success"
            onPress={() => {
              const paid = claimDividends();
              if (paid > 0) toast.show({ variant: 'success', title: `+${fmt(paid)} dividends`, subtitle: 'Paid out across your holdings' });
            }}
          />
          <Btn3D label="Sell All" material="slate" size="sm" style={s.flex1} onPress={() => setConfirmSellAll(true)} />
        </View>
      )}

      <Tabs3D
        tabs={[
          { key: 'all', label: 'All' },
          { key: 'owned', label: `Owned${ownedRows.length ? ` ${ownedRows.length}` : ''}` },
          { key: 'gainers', label: 'Gainers' },
          { key: 'losers', label: 'Losers' },
        ]}
        active={filter}
        onChange={k => setFilter(k as StockFilter)}
        material="green"
        scrollable
      />

      {filtered.map(({ stock, sp, held, avgCost, changePct, unrealized, holdVal }) => {
        const buyQty  = qtyFor(stock.id, sp.price);
        const buyCost = sp.price * buyQty * 1.02;
        const canBuy  = typeof money === 'number' ? money >= buyCost : (money as any).gte?.(buyCost) ?? false;
        const up      = changePct >= 0;
        const material = materialForColor(stock.color, 'blue');
        const histMin = sp.history.length ? Math.min(...sp.history) : sp.price;
        const histMax = sp.history.length ? Math.max(...sp.history) : sp.price;
        const rangePos = histMax > histMin ? (sp.price - histMin) / (histMax - histMin) : 0.5;
        const divPerClaim = sp.price * Math.max(held, 1) * stock.dividendPct;

        return (
          <Panel key={stock.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={44} material={material} icon={<EmojiIcon emoji={stock.emoji} size={20} color="#FFFFFF" fallback="income" />} />
              <View style={s.shrink}>
                <Value size={15} numberOfLines={1}>{stock.ticker}</Value>
                <Caption size={11} numberOfLines={1}>{stock.name} · {stock.sector}</Caption>
              </View>
              <MiniChart history={sp.history} />
              <View style={s.alignEnd}>
                <ValueSm size={14}>{fmt(sp.price)}</ValueSm>
                <View style={s.pctRow}>
                  {up ? <Icons.arrowUp size={12} color={inkOnDark.good} /> : <Icons.arrowDown size={12} color={inkOnDark.bad} />}
                  <Caption size={11} ink={up ? 'good' : 'bad'}>{Math.abs(changePct).toFixed(1)}%</Caption>
                </View>
              </View>
            </View>

            <View style={s.rangeRow}>
              <Caption size={9}>{fmt(histMin)}</Caption>
              <View style={s.rangeTrack}>
                <View style={[s.rangeDot, { left: `${rangePos * 100}%`, backgroundColor: up ? inkOnDark.good : inkOnDark.bad }]} />
              </View>
              <Caption size={9}>{fmt(histMax)}</Caption>
            </View>

            {held > 0 && (
              <Well contentStyle={s.positionRow}>
                <ValueSm size={12} color={materialColor(stock.color)}>{held} sh · {fmt(holdVal)}</ValueSm>
                <Caption size={11}>avg {fmt(avgCost)}</Caption>
                <ValueSm size={12} ink={unrealized >= 0 ? 'good' : 'bad'}>{unrealized >= 0 ? '+' : ''}{fmt(unrealized)}</ValueSm>
                <ValueSm size={12} ink="money">div {fmt(divPerClaim)}/10m</ValueSm>
              </Well>
            )}

            <Tabs3D
              tabs={STOCK_QTY_OPTS}
              active={qtySel[stock.id] ?? 'x1'}
              onChange={v => setQtySel(p => ({ ...p, [stock.id]: v }))}
              material={material}
              scrollable
              height={34}
              style={s.mt10}
            />

            <View style={s.actionRow}>
              <Btn3D
                label={`Buy ×${buyQty}`}
                sublabel={fmt(buyCost)}
                material={material}
                size="sm"
                style={s.flex1}
                muted={!canBuy}
                haptic="success"
                onPress={() => {
                  const ok = buyStock(stock.id, buyQty);
                  if (ok) toast.show({ variant: 'success', title: `Bought ${buyQty}× ${stock.ticker}`, subtitle: `${fmt(buyCost)} incl. 2% fee` });
                  else    toast.show({ variant: 'error', title: 'Cannot buy', subtitle: 'Not enough cash' });
                }}
              />
              {held > 0 && (
                <Btn3D
                  label={`Sell ×${Math.min(buyQty, held)}`}
                  material="slate"
                  size="sm"
                  style={s.flex1}
                  haptic="success"
                  onPress={() => {
                    const qty = Math.min(buyQty, held);
                    const proceeds = sp.price * qty * 0.98;
                    const pnl = proceeds - avgCost * qty;
                    const ok = sellStock(stock.id, qty);
                    if (ok) toast.show({
                      variant: pnl >= 0 ? 'success' : 'warning',
                      title: `+${fmt(proceeds)} from ${stock.ticker}`,
                      subtitle: `${pnl >= 0 ? 'Profit' : 'Loss'}: ${pnl >= 0 ? '+' : ''}${fmt(pnl)}`,
                    });
                  }}
                />
              )}
            </View>
          </Panel>
        );
      })}

      {filtered.length === 0 && (
        <EmptyState
          icon="chart"
          title={filter === 'owned' ? 'No holdings yet' : 'Nothing here'}
          caption={filter === 'owned' ? 'Buy shares from the All tab to build your portfolio.' : 'No stocks match this filter right now.'}
        />
      )}

      <ConfirmDialog
        visible={confirmSellAll}
        variant="warning"
        title="Liquidate Portfolio"
        description={`Sell all ${totalHeld} shares for ~${fmt(portfolioValue * 0.98)} (2% fee)? Unrealized P&L: ${totalUnrealized >= 0 ? '+' : ''}${fmt(totalUnrealized)}.`}
        confirmLabel="Sell Everything"
        onConfirm={() => {
          const r = sellAllStocks();
          setConfirmSellAll(false);
          if (r.revenue > 0) toast.show({
            variant: r.profit >= 0 ? 'success' : 'warning',
            title: `+${fmt(r.revenue)} liquidated`,
            subtitle: `${r.profit >= 0 ? 'Total profit' : 'Total loss'}: ${r.profit >= 0 ? '+' : ''}${fmt(r.profit)}`,
          });
        }}
        onCancel={() => setConfirmSellAll(false)}
      />
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

/** Route a hex through the material palette and hand back its ink colour — for
 * spots (ticker labels next to a MiniChart) that need a plain string colour
 * rather than a <T3D> consuming SurfaceContext. */
function materialColor(hex: string): string {
  return resolveMaterial(materialForColor(hex, 'blue')).ink;
}

// ────────────────────────────────────────────────────────────────────────────
// MERGERS TAB
// ────────────────────────────────────────────────────────────────────────────
function MergersTab() {
  const ownedProperties = useGameStore(s => s.ownedProperties);
  const enterprises     = useGameStore(s => s.enterprises);
  const money           = useGameStore(s => s.money);
  const merge           = useGameStore(s => s.mergeToEnterprise);
  const toast           = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const owned = Object.entries(ownedProperties).map(([id, o]) => ({
    ...o, id, def: PROPERTY_CATALOG.find(p => p.id === id)!,
  })).filter(o => o.def).sort((a, b) => {
    if (enterprises.includes(a.id) !== enterprises.includes(b.id)) return enterprises.includes(a.id) ? -1 : 1;
    return b.count - a.count;
  });

  const totalMerged   = enterprises.length;
  const totalEligible = owned.filter(o => o.count >= 10 && !enterprises.includes(o.id)).length;

  const selectedItem = selectedId ? owned.find(o => o.id === selectedId) : null;
  const selIsEnt     = selectedId ? enterprises.includes(selectedId) : false;
  const selCanMerge  = selectedItem ? selectedItem.count >= 10 && !selIsEnt : false;
  const selMergeCost = selectedItem ? selectedItem.def.cost * 5 : 0;
  const selCanAfford = selCanMerge && (typeof money === 'number' ? money >= selMergeCost : (money as any).gte?.(selMergeCost) ?? false);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <View style={s.tileRow}>
        <Cell value={String(totalMerged)} label="Merged" ink="money" />
        <Cell value={String(owned.length)} label="Properties" />
        <Cell value={String(totalEligible)} label="Ready" ink={totalEligible > 0 ? 'good' : 'muted'} />
        <Cell value="2×" label="Boost" ink="money" />
      </View>

      <Panel padding={12} headerTone="gold" title="Enterprise Mergers" titleIcon={<Icons.crown size={18} color="#FFFFFF" />}>
        <Caption size={12}>
          Consolidate 10 properties of the same type into an Enterprise for a permanent 2× income boost.
          Tap any property to view details.
        </Caption>
      </Panel>

      {owned.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D size={56} material="dim" icon={<Icons.property size={26} color="#FFFFFF" />} />
            <Value size={15} align="center">No Properties Yet</Value>
            <Caption size={12} align="center">Buy properties in the Real Estate tab to unlock merger opportunities</Caption>
          </View>
        </Panel>
      ) : (
        owned.map(({ id, count, def }) => {
          const isEnt    = enterprises.includes(id);
          const canMerge = count >= 10 && !isEnt;
          const progress = Math.min(count / 10, 1);
          const material: MaterialName = isEnt ? 'gold' : canMerge ? 'green' : materialForColor(def.color, 'blue');

          return (
            <Pressable key={id} onPress={() => setSelectedId(id)}>
              <Panel padding={12}>
                <View style={s.row}>
                  <Slot3D size={44} material={material} icon={<Icons.property size={20} color="#FFFFFF" />} />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <Value size={14} ink={isEnt ? 'money' : 'primary'} numberOfLines={1} containerStyle={s.shrink}>
                        {def.name}{isEnt ? ' Enterprise' : ''}
                      </Value>
                      {isEnt && <Chip label="2× Active" material="gold" />}
                      {canMerge && <Chip label="Merge Ready" material="green" />}
                    </View>
                    <Caption size={12} ink={isEnt ? 'good' : 'soft'}>
                      {isEnt ? 'Income doubled — enterprise active' : `${count} / 10 properties owned`}
                    </Caption>
                  </View>
                </View>
                {!isEnt && (
                  <Bar3D value={progress} material={canMerge ? 'gold' : material} height={14} style={s.mt10}
                    label={canMerge ? `Cost: ${fmt(def.cost * 5)}` : `${count}/10 · ${10 - count} more needed`} />
                )}
              </Panel>
            </Pressable>
          );
        })
      )}

      {selectedItem && (() => {
        const accentMat: MaterialName = selIsEnt ? 'gold' : selCanMerge ? 'green' : materialForColor(selectedItem.def.color, 'blue');
        return (
          <Modal3D
            visible={!!selectedId}
            onClose={() => setSelectedId(null)}
            title={`${selectedItem.def.name}${selIsEnt ? ' Enterprise' : ''}`}
            titleIcon={<Icons.property size={20} color="#FFFFFF" />}
            headerTone={accentMat}
            tone="steel"
            maxWidth={420}
          >
            <Caption size={12}>{selIsEnt ? 'Fully merged enterprise' : `${selectedItem.count} / 10 properties owned`}</Caption>

            <View style={s.tileRow}>
              <Cell value={String(selectedItem.count)} label="Owned" />
              <Cell value={selIsEnt ? '2×' : '—'} label="Boost" ink="money" />
              <Cell value={String(selectedItem.upgradeLevel)} label="Upgrades" />
              <Cell value={selectedItem.hasManager ? 'Yes' : 'No'} label="Manager" ink={selectedItem.hasManager ? 'good' : 'muted'} />
            </View>

            <Panel flush title="Merger Benefits" titleIcon={<Icons.target size={16} color="#FFFFFF" />}>
              <Panel.Row first>
                <View style={s.rowBetween}>
                  <Caption size={12}>Income Multiplier</Caption>
                  <ValueSm size={13} ink={selIsEnt ? 'good' : 'muted'}>{selIsEnt ? '2× active' : '2× on merge'}</ValueSm>
                </View>
              </Panel.Row>
              <Panel.Row>
                <View style={s.rowBetween}>
                  <Caption size={12}>Merge Cost</Caption>
                  <ValueSm size={13}>{fmt(selectedItem.def.cost * 5)}</ValueSm>
                </View>
              </Panel.Row>
              <Panel.Row>
                <View style={s.rowBetween}>
                  <Caption size={12}>Properties Required</Caption>
                  <ValueSm size={13}>10</ValueSm>
                </View>
              </Panel.Row>
              <Panel.Row>
                <View style={s.rowBetween}>
                  <Caption size={12}>Status</Caption>
                  <ValueSm size={13} ink={selIsEnt ? 'money' : selCanMerge ? 'good' : 'muted'}>
                    {selIsEnt ? 'Enterprise' : selCanMerge ? 'Ready to Merge' : `${10 - selectedItem.count} more needed`}
                  </ValueSm>
                </View>
              </Panel.Row>
            </Panel>

            {!selIsEnt && (
              <Bar3D value={Math.min(selectedItem.count / 10, 1)} material={selCanMerge ? 'gold' : 'slate'} height={16}
                label={`${selectedItem.count}/10`} />
            )}

            {selIsEnt ? (
              <Well contentStyle={s.calloutRow}>
                <Icons.crown size={16} color={inkOnDark.money} />
                <ValueSm size={13} ink="money">Enterprise active — income is doubled</ValueSm>
              </Well>
            ) : selCanMerge ? (
              <Btn3D
                label={selCanAfford ? 'Merge Enterprise' : `Need ${fmt(selMergeCost - money)} more`}
                sublabel={selCanAfford ? fmt(selMergeCost) : undefined}
                material="gold"
                size="lg"
                fullWidth
                muted={!selCanAfford}
                glow={selCanAfford}
                haptic="success"
                onPress={() => {
                  if (!selCanAfford) {
                    toast.show({ variant: 'error', title: 'Insufficient Funds', subtitle: `Need ${fmt(selMergeCost)}` });
                    return;
                  }
                  merge(selectedItem.id);
                  toast.show({ variant: 'success', title: `${selectedItem.def.name} Enterprise created!`, subtitle: '2× income boost applied permanently' });
                  setSelectedId(null);
                }}
              />
            ) : (
              <Well contentStyle={s.calloutRow}>
                <Icons.locked size={15} color={inkOnDark.muted} />
                <Caption size={12} containerStyle={s.shrink} style={s.shrink}>
                  Own {10 - selectedItem.count} more {selectedItem.def.name} properties to unlock this merger
                </Caption>
              </Well>
            )}
          </Modal3D>
        );
      })()}

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CONTRACTS TAB
// ────────────────────────────────────────────────────────────────────────────
type DiffFilter = 'all' | 'bronze' | 'silver' | 'gold' | 'platinum';
type TypeFilter = 'all' | 'supply' | 'transport' | 'government' | 'exclusive' | 'milestone';

const DIFF_MATERIAL: Record<string, MaterialName> = {
  bronze: 'orange', silver: 'slate', gold: 'gold', platinum: 'purple',
};
const CAT_MATERIAL: Record<string, MaterialName> = {
  road: 'gold', rail: 'purple', sea: 'teal', air: 'green',
};

function ContractsTab() {
  const activeContracts      = useGameStore(s => s.activeContracts);
  const completedIds         = useGameStore(s => s.completedContractIds);
  const money                = useGameStore(s => s.money);
  const totalEarned          = useGameStore(s => s.totalEarned);
  const totalTransportEarned = useGameStore(s => s.totalTransportEarned ?? 0);
  const ips                  = useGameStore(s => s.incomePerSecond)();
  const fleetIPS             = useGameStore(s => s.transportIncomePerSec)();
  const nw                   = useGameStore(s => s.netWorth)();
  const sv                   = useGameStore(s => s.stockPortfolioValue)();
  const ownedProperties      = useGameStore(s => s.ownedProperties);
  const ownedFleets          = useGameStore(s => s.ownedFleets ?? {});
  const activeRoutes         = useGameStore(s => s.activeRoutes ?? []);
  const accept               = useGameStore(s => s.acceptContract);
  const abandon              = useGameStore(s => s.abandonContract);
  const now                  = useScreenNow();
  const toast                = useToast();
  const [diffFilter, setDiffFilter] = useState<DiffFilter>('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [abandonPending, setAbandonPending] = useState<string | null>(null);

  const propCount = Object.values(ownedProperties).reduce((sum, p) => sum + p.count, 0);
  const totalFleetUnits = Object.values(ownedFleets).reduce((sum: number, e: any) => sum + (e?.count ?? 0), 0);

  const allAvailable = getAvailableContracts(completedIds, activeContracts.map(c => c.contractId));
  const available = allAvailable
    .filter(c => diffFilter === 'all' || c.difficulty === diffFilter)
    .filter(c => typeFilter === 'all' || c.contractType === typeFilter)
    .slice(0, 12);

  const getCurrentValue = (def: typeof CONTRACT_CATALOG[0]) => {
    switch (def.requirementType) {
      case 'totalEarned':     return totalEarned;
      case 'transportEarned': return totalTransportEarned;
      case 'ips':             return ips;
      case 'propertyCount':   return propCount;
      case 'netWorth':        return nw;
      case 'stockValue':      return sv;
      case 'fleetIncome':     return fleetIPS;
      case 'activeRoutes':    return activeRoutes.length;
      case 'fleetCount':      return totalFleetUnits;
      default: return 0;
    }
  };

  const getRequirementLabel = (def: typeof CONTRACT_CATALOG[0]) => {
    const v = def.requirementValue;
    switch (def.requirementType) {
      case 'totalEarned':     return `Earn ${fmt(v)} total`;
      case 'transportEarned': return `Earn ${fmt(v)} from transport`;
      case 'ips':             return `Reach ${fmt(v)}/s income`;
      case 'fleetIncome':     return `Reach ${fmt(v)}/s fleet income`;
      case 'propertyCount':   return `Own ${v} properties`;
      case 'netWorth':        return `Reach ${fmt(v)} net worth`;
      case 'stockValue':      return `Hold ${fmt(v)} in stocks`;
      case 'activeRoutes':    return `Activate ${v} routes`;
      case 'fleetCount':      return def.requiresCategory ? `Own ${v} ${def.requiresCategory} fleet units` : `Own ${v} total fleet units`;
      default: return def.description;
    }
  };

  const slotsLeft = 3 - activeContracts.length;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <View style={s.tileRow}>
        <Cell value={`${activeContracts.length}/3`} label="Active" ink={activeContracts.length >= 3 ? 'bad' : 'primary'} />
        <Cell value={String(completedIds.length)} label="Completed" ink="good" />
        <Cell value={String(allAvailable.length)} label="Available" />
        <Cell value={String(slotsLeft)} label="Slots Free" ink={slotsLeft > 0 ? 'warn' : 'muted'} />
      </View>

      <SectionTitle title="Active Contracts" />

      {activeContracts.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D size={54} material="dim" icon={<Icons.book size={26} color="#FFFFFF" />} />
            <Value size={14} align="center">No Active Contracts</Value>
            <Caption size={11} align="center">Accept contracts below to earn bonus rewards and income boosts</Caption>
          </View>
        </Panel>
      ) : activeContracts.map(ac => {
        const def = CONTRACT_CATALOG.find(c => c.id === ac.contractId);
        if (!def) return null;
        const elapsed   = now - ac.acceptedAt;
        const remaining = Math.max(0, def.durationMs - elapsed);
        const mm = Math.floor(remaining / 60_000);
        const ss = Math.floor((remaining % 60_000) / 1000);
        const timeStr = remaining > 60_000 ? `${mm}m ${ss}s` : `${Math.ceil(remaining / 1000)}s`;
        const cur      = getCurrentValue(def);
        const progress = getContractProgress(def, cur, ac.startValue);
        const pct      = Math.min(progress / def.requirementValue, 1);
        const material = DIFF_MATERIAL[def.difficulty] ?? 'slate';
        const urgent   = remaining < 60_000;
        const warn     = !urgent && remaining < 180_000;
        const timerInk: InkRole = urgent ? 'bad' : warn ? 'warn' : 'soft';

        return (
          <Panel key={ac.contractId} padding={12} headerTone={material}>
            <View style={s.row}>
              <Slot3D size={42} material={material} icon={<EmojiIcon emoji={def.clientEmoji} size={20} color="#FFFFFF" fallback="user" />} />
              <View style={s.shrink}>
                <Value size={14} numberOfLines={1}>{def.clientName}</Value>
                <Caption size={11} numberOfLines={1}>{def.name}</Caption>
              </View>
              <Chip label={CONTRACT_TYPE_LABEL[def.contractType]} material={material} />
            </View>

            {!!def.activeIncomeMult && (
              <ValueSm size={11} ink="money" style={s.mt8}>
                +{Math.round((def.activeIncomeMult - 1) * 100)}% {def.activeIncomeCategory === 'all' || !def.activeIncomeCategory ? 'all income' : `${def.activeIncomeCategory} fleet income`} while active
              </ValueSm>
            )}

            <View style={s.titleRow}>
              <Caption size={11}>{getRequirementLabel(def)}</Caption>
              {!!def.requiresCategory && <Chip label={def.requiresCategory} material={CAT_MATERIAL[def.requiresCategory] ?? 'slate'} />}
            </View>

            <Bar3D value={pct} material={pct >= 1 ? 'green' : material} height={16} style={s.mt8}
              label={pct >= 1 ? '✅ Complete — claiming…' : `${fmt(progress)} / ${fmt(def.requirementValue)}`} />

            <View style={s.footerRow}>
              <Well radius={8} style={s.timerChip} contentStyle={s.timerChipInner}>
                <Icons.timer size={11} color={inkOnDark[timerInk === 'soft' ? 'soft' : timerInk]} />
                <T3D variant="label" size={9} ink={timerInk} stroke={0}>{timeStr}</T3D>
              </Well>
              <Chip label={`+${fmt(def.rewardCash)}`} material="gold" />
              <View style={s.spacer} />
              <Pressable
                onPress={() => {
                  if (abandonPending === ac.contractId) { abandon(ac.contractId); setAbandonPending(null); toast.show({ variant: 'info', title: 'Contract abandoned' }); }
                  else setAbandonPending(ac.contractId);
                }}
              >
                <ValueSm size={11} ink={abandonPending === ac.contractId ? 'warn' : 'bad'}>
                  {abandonPending === ac.contractId ? 'Confirm?' : 'Abandon'}
                </ValueSm>
              </Pressable>
            </View>
          </Panel>
        );
      })}

      <SectionTitle title={`Available · ${allAvailable.length}`} action={`${completedIds.length} done`} />

      <Tabs3D
        tabs={(['all', 'bronze', 'silver', 'gold', 'platinum'] as DiffFilter[]).map(d => ({
          key: d, label: d === 'all' ? 'All Tiers' : d.charAt(0).toUpperCase() + d.slice(1),
        }))}
        active={diffFilter}
        onChange={k => setDiffFilter(k as DiffFilter)}
        material="blue"
        scrollable
      />
      <Tabs3D
        tabs={(['all', 'supply', 'transport', 'government', 'exclusive', 'milestone'] as TypeFilter[]).map(t => ({
          key: t, label: t === 'all' ? 'All Types' : CONTRACT_TYPE_LABEL[t as keyof typeof CONTRACT_TYPE_LABEL] ?? t,
        }))}
        active={typeFilter}
        onChange={k => setTypeFilter(k as TypeFilter)}
        material="purple"
        scrollable
        style={s.mt8}
      />

      {available.length === 0 && (
        <Caption size={12} align="center" style={s.mt10}>No contracts match this filter</Caption>
      )}

      {available.map(def => {
        const material    = DIFF_MATERIAL[def.difficulty] ?? 'slate';
        const canAccept    = activeContracts.length < 3;
        const needsUpfront = (def.upfrontCost ?? 0) > 0;
        const canAfford    = !needsUpfront || (typeof money === 'number' ? money >= (def.upfrontCost ?? 0) : (money as any).gte?.(def.upfrontCost ?? 0) ?? false);
        const hrs  = Math.round(def.durationMs / 3_600_000);
        const mins = Math.round(def.durationMs / 60_000);
        const timeStr = hrs >= 1 ? `${hrs}h` : `${mins}m`;

        return (
          <Panel key={def.id} padding={12}>
            <View style={s.row}>
              <Slot3D size={40} material={material} icon={<EmojiIcon emoji={def.clientEmoji} size={19} color="#FFFFFF" fallback="user" />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <ValueSm size={13} numberOfLines={1}>{def.clientName}</ValueSm>
                  <Chip label={def.difficulty} material={material} />
                </View>
                <Caption size={11} numberOfLines={1}>{def.name}</Caption>
              </View>
              <Chip label={CONTRACT_TYPE_LABEL[def.contractType]} material="slate" />
            </View>

            <Caption size={12} style={s.mt8}>{def.description}</Caption>

            <View style={s.titleRow}>
              <Chip label={getRequirementLabel(def)} material="slate" />
              {!!def.requiresCategory && <Chip label={def.requiresCategory} material={CAT_MATERIAL[def.requiresCategory] ?? 'slate'} />}
            </View>

            {!!def.activeIncomeMult && (
              <ValueSm size={11} ink="money" style={s.mt8}>
                While active: +{Math.round((def.activeIncomeMult - 1) * 100)}% {def.activeIncomeCategory === 'all' || !def.activeIncomeCategory ? 'all income' : `${def.activeIncomeCategory} fleet income`}
              </ValueSm>
            )}

            <View style={s.rewardFooter}>
              <View style={s.rewardChips}>
                <Chip label={timeStr} material="slate" />
                <Chip label={`+${fmt(def.rewardCash)}`} material="gold" />
                <Chip label={`+${def.rewardXP} XP`} material="blue" />
                {needsUpfront && <Chip label={`Upfront ${fmt(def.upfrontCost!)}`} material="red" />}
              </View>
              <Btn3D
                label={!canAccept ? 'Full' : !canAfford ? `Need ${fmt((def.upfrontCost ?? 0) - money)}` : 'Accept'}
                material={material}
                size="sm"
                muted={!canAccept || !canAfford}
                haptic="success"
                onPress={() => {
                  if (!canAccept || !canAfford) return;
                  const ok = accept(def.id);
                  if (ok) toast.show({ variant: 'success', title: 'Contract accepted', subtitle: def.name });
                  else    toast.show({ variant: 'error', title: 'Cannot accept', subtitle: activeContracts.length >= 3 ? 'All 3 slots used' : 'Not enough money' });
                }}
              />
            </View>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// VENTURES TAB
// ────────────────────────────────────────────────────────────────────────────
function VenturesTab() {
  const money              = useGameStore(s => s.money);
  const activeVentures     = useGameStore(s => s.activeVentures);
  const totalVentureProfit = useGameStore(s => s.totalVentureProfit);
  const completedCount     = useGameStore(s => s.completedVentureCount);
  const investInVenture    = useGameStore(s => s.investInVenture);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const now = useScreenNow();
  const slots = 3;
  const slotsUsed = activeVentures.length;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.tileRow}>
        <Cell value={`${totalVentureProfit >= 0 ? '+' : ''}${fmt(totalVentureProfit)}`} label="Total P&L" ink={totalVentureProfit >= 0 ? 'good' : 'bad'} />
        <Cell value={`${slotsUsed}/${slots}`} label="Slots" ink={slotsUsed >= slots ? 'bad' : 'primary'} />
        <Cell value={String(completedCount)} label="Completed" />
      </View>

      {activeVentures.length > 0 && (
        <>
          <SectionTitle title="Active Investments" />
          {activeVentures.map(av => {
            const def = VENTURE_CATALOG.find(v => v.id === av.ventureId);
            if (!def) return null;
            const doneAt    = av.investedAt + def.durationHours * 3_600_000;
            const remaining = Math.max(0, doneAt - now);
            const elapsed   = now - av.investedAt;
            const duration  = def.durationHours * 3_600_000;
            const pct       = Math.min(elapsed / duration, 1);
            const hrs  = Math.floor(remaining / 3_600_000);
            const mins = Math.floor((remaining % 3_600_000) / 60_000);
            const secs = Math.floor((remaining % 60_000) / 1000);
            const etaStr = remaining > 0 ? (hrs > 0 ? `${hrs}h ${mins}m` : mins > 0 ? `${mins}m ${secs}s` : `${secs}s`) : '✓ Resolving…';
            const maxPayout = Math.floor(av.amount * def.maxReturn);
            const material = materialForColor(def.color, 'blue');

            return (
              <Panel key={av.instanceId} padding={12}>
                <View style={s.row}>
                  <Slot3D size={42} material={material} icon={<EmojiIcon emoji={def.emoji} size={20} color="#FFFFFF" fallback="income" />} />
                  <View style={s.shrink}>
                    <Value size={14}>{def.name}</Value>
                    <Caption size={11}>{def.sector} · Invested {fmt(av.amount)}</Caption>
                  </View>
                  <View style={s.alignEnd}>
                    <Caption size={11}>up to {fmt(maxPayout)}</Caption>
                  </View>
                </View>
                <Bar3D value={pct} material={pct >= 1 ? 'green' : material} height={14} style={s.mt8} label={etaStr} />
              </Panel>
            );
          })}
        </>
      )}

      <SectionTitle title="Opportunities" />
      {VENTURE_CATALOG.map(def => {
        const isActive   = activeVentures.some(av => av.ventureId === def.id);
        const slotsAvail = slotsUsed < slots;
        const rawAmt     = amounts[def.id] ?? '';
        const parsedAmt  = parseFloat(rawAmt.replace(/,/g, '')) || def.minInvest;
        const clampedAmt = Math.max(def.minInvest, Math.min(def.maxInvest, parsedAmt));
        const canInvest  = !isActive && slotsAvail && (typeof money === 'number' ? money >= clampedAmt : (money as any).gte?.(clampedAmt) ?? false);
        const material   = materialForColor(def.color, 'blue');
        const riskMat: MaterialName = def.riskLevel === 'low' ? 'green' : def.riskLevel === 'medium' ? 'gold' : def.riskLevel === 'high' ? 'orange' : 'red';
        const durationStr = def.durationHours < 1 ? `${Math.round(def.durationHours * 60)}m` : `${def.durationHours}h`;

        return (
          <Panel key={def.id} padding={12} style={isActive ? s.dim : undefined}>
            <View style={s.row}>
              <Slot3D size={44} material={material} icon={<EmojiIcon emoji={def.emoji} size={21} color="#FFFFFF" fallback="income" />} />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                  <Chip label={def.riskLevel} material={riskMat} />
                </View>
                <Caption size={11}>{def.sector} · {durationStr} · {Math.round(def.successPct * 100)}% success</Caption>
                <Caption size={11}>{def.description}</Caption>
              </View>
            </View>

            <View style={s.mt8}>
              <Caption size={12}>
                Return: <ValueSm size={12} ink="good">{fmtMult(def.minReturn)}</ValueSm> – <ValueSm size={12} ink="money">{fmtMult(def.maxReturn)}</ValueSm> on success
              </Caption>
            </View>

            {!isActive && (
              <>
                <Well style={s.mt10} contentStyle={s.investRow}>
                  <T3D variant="value" size={14} ink="good">$</T3D>
                  <TextInput
                    style={s.input}
                    keyboardType="numeric"
                    placeholder={fmt(def.minInvest)}
                    placeholderTextColor={inkOnDark.muted}
                    value={rawAmt}
                    onChangeText={v => setAmounts(p => ({ ...p, [def.id]: v }))}
                  />
                  <Pressable onPress={() => setAmounts(p => ({ ...p, [def.id]: String(def.minInvest) }))} hitSlop={6}>
                    <ValueSm size={11} ink="money">MIN</ValueSm>
                  </Pressable>
                  <Pressable onPress={() => setAmounts(p => ({ ...p, [def.id]: String(Math.min(def.maxInvest, money)) }))} hitSlop={6}>
                    <ValueSm size={11} ink="money">MAX</ValueSm>
                  </Pressable>
                </Well>
                <Btn3D
                  label={slotsAvail ? 'Invest' : 'Full'}
                  material={material}
                  size="sm"
                  fullWidth
                  muted={!canInvest}
                  haptic="success"
                  style={s.mt10}
                  onPress={() => investInVenture(def.id, clampedAmt)}
                />
              </>
            )}
            <Caption size={11} style={s.mt8}>{fmt(def.minInvest)} – {fmt(def.maxInvest)}</Caption>
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// BLACK MARKET TAB
// ────────────────────────────────────────────────────────────────────────────
type BmSubTab = 'trading' | 'contacts' | 'territory' | 'deals';

function HeatBar({ heat }: { heat: number }) {
  const material: MaterialName = heat >= 90 ? 'red' : heat >= 70 ? 'gold' : heat >= 40 ? 'orange' : 'green';
  return (
    <View>
      <View style={s.rowBetween}>
        <Label>Heat</Label>
        <ValueSm size={13} ink={heat >= 70 ? (heat >= 90 ? 'bad' : 'warn') : 'good'}>{Math.round(heat)}%</ValueSm>
      </View>
      <Bar3D value={heat / 100} material={material} height={14} style={s.mt4} />
    </View>
  );
}

function BlackMarketTab() {
  const money                   = useGameStore(s => s.money);
  const dirtyMoney              = useGameStore(s => s.dirtyMoney);
  const heat                    = useGameStore(s => s.heat);
  const streetCred              = useGameStore(s => s.streetCred);
  const influence                = useGameStore(s => s.influence);
  const contrabandInventory     = useGameStore(s => s.contrabandInventory);
  const contrabandPrices        = useGameStore(s => s.contrabandPrices);
  const ownedTerritories         = useGameStore(s => s.ownedTerritories);
  const raidActive               = useGameStore(s => s.raidActive);
  const raidLossAmt               = useGameStore(s => s.raidLossAmt);
  const blackMarketDeals         = useGameStore(s => s.blackMarketDeals);
  const blackMarketRefreshAt     = useGameStore(s => s.blackMarketRefreshAt);
  const bribedOfficials           = useGameStore(s => s.bribedOfficials);
  const bribeOfficial             = useGameStore(s => s.bribeOfficial);
  const infamy                    = useGameStore(s => s.infamy);
  const buyContraband             = useGameStore(s => s.buyContraband);
  const sellContraband            = useGameStore(s => s.sellContraband);
  const buyTerritory               = useGameStore(s => s.buyTerritory);
  const dismissRaid                = useGameStore(s => s.dismissRaid);
  const buyBlackMarketDeal         = useGameStore(s => s.buyBlackMarketDeal);
  const refreshBlackMarket         = useGameStore(s => s.refreshBlackMarket);
  const rerollBlackMarket           = useGameStore(s => s.rerollBlackMarket);
  const bmRerollCount               = useGameStore(s => s.bmRerollCount);
  const incomePerSecond             = useGameStore(s => s.incomePerSecond);
  const checkBlackMarketRefresh     = useGameStore(s => s.checkBlackMarketRefresh);
  const now = useScreenNow();
  const toast = useToast();

  const [bmTab, setBmTab] = useState<BmSubTab>('trading');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  useEffect(() => { checkBlackMarketRefresh(); }, [now]);

  const getQty = (id: string) => quantities[id] ?? 1;
  const setQty = (id: string, n: number) => setQuantities(p => ({ ...p, [id]: Math.max(1, n) }));

  const accessibleGoods = CONTRABAND_CATALOG.filter(c => streetCred >= c.minCred);
  const lockedGoods     = CONTRABAND_CATALOG.filter(c => streetCred < c.minCred);

  const dealRefreshIn = Math.max(0, (blackMarketRefreshAt ?? 0) - now);
  const dealMins = Math.floor(dealRefreshIn / 60_000);
  const dealSecs = Math.floor((dealRefreshIn % 60_000) / 1000);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {raidActive && (
        <Panel padding={12} headerTone="red" title="Police Raid" titleIcon={<Icons.warning size={17} color="#FFFFFF" />}>
          <Caption size={12}>You lost {fmt(raidLossAmt)} and some inventory was seized.</Caption>
          <Btn3D label="Dismiss" material="slate" size="sm" style={s.mt10} onPress={dismissRaid} />
        </Panel>
      )}

      <Panel padding={12}><HeatBar heat={heat} /></Panel>

      <View style={s.tileRow}>
        <Cell value={streetCred.toFixed(1)} label="Street Cred" ink="money" />
        <Cell value={influence.toFixed(1)} label="Influence" />
        <Cell value={fmt(dirtyMoney)} label="Dirty $" ink="bad" />
      </View>

      {dirtyMoney > 0 && (
        <Panel padding={12} headerTone="gold" title={`${fmt(dirtyMoney)} dirty money`} titleIcon={<Icons.money size={17} color="#FFFFFF" />}>
          <Caption size={12}>Go to Crime tab → Overview to launder it.</Caption>
        </Panel>
      )}

      <Tabs3D
        tabs={[
          { key: 'trading', label: 'Trading' },
          { key: 'contacts', label: 'Contacts' },
          { key: 'territory', label: 'Territory' },
          { key: 'deals', label: 'Deals' },
        ]}
        active={bmTab}
        onChange={k => setBmTab(k as BmSubTab)}
        material="purple"
        scrollable
      />

      {/* ── TRADING ── */}
      {bmTab === 'trading' && (
        <>
          {heat >= 70 && (
            <Panel padding={10}>
              <Caption size={12} ink="warn">
                {heat >= 90 ? 'EXTREME RISK — Raid imminent! Sell or cool down.' : 'HIGH HEAT — Reduce heat by owning territories.'}
              </Caption>
            </Panel>
          )}

          <SectionTitle title="Contraband Market" />

          {accessibleGoods.map(def => {
            const sp      = contrabandPrices[def.id] ?? { price: def.basePrice, history: Array(12).fill(def.basePrice) };
            const held    = contrabandInventory[def.id] ?? 0;
            const qty     = getQty(def.id);
            const buyCost = Math.ceil(sp.price * qty);
            const sellRev = Math.ceil(sp.price * Math.min(qty, held));
            const canBuy  = typeof money === 'number' ? money >= buyCost : (money as any).gte?.(buyCost) ?? false;
            const canSell = held >= qty;
            const riskMat: MaterialName = def.riskLevel === 'low' ? 'green'
              : def.riskLevel === 'medium' ? 'gold'
              : def.riskLevel === 'high' ? 'orange' : 'red';
            const material = materialForColor(def.color, 'blue');
            const changePct = sp.history.length > 1 ? ((sp.price - sp.history[0]) / sp.history[0]) * 100 : 0;
            const up = changePct >= 0;

            return (
              <Panel key={def.id} padding={12}>
                <View style={s.row}>
                  <Slot3D size={42} material={material} icon={<EmojiIcon emoji={def.emoji} size={20} color="#FFFFFF" fallback="income" />} />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                      <Chip label={def.riskLevel} material={riskMat} />
                    </View>
                    <Caption size={11}>{def.description}</Caption>
                  </View>
                  <View style={s.alignEnd}>
                    <MiniChart history={sp.history} size={16} />
                    <ValueSm size={13}>{fmt(sp.price)}</ValueSm>
                    <ValueSm size={10} ink={up ? 'good' : 'bad'}>{up ? '▲' : '▼'} {Math.abs(changePct).toFixed(1)}%</ValueSm>
                  </View>
                </View>

                <View style={s.titleRow}>
                  {held > 0 && <Chip label={`Held: ${held} ${def.unit}`} material={material} />}
                  <Chip label={`+${def.heatPerUnit} heat/unit`} material="red" />
                  <Chip label={`+${def.credPerSale} cred/sale`} material="gold" />
                </View>

                <Tabs3D
                  tabs={[1, 5, 10, 25].map(q => ({ key: String(q), label: `×${q}` }))}
                  active={String(qty)}
                  onChange={k => setQty(def.id, Number(k))}
                  material={material}
                  style={s.mt10}
                  height={34}
                />

                <View style={s.actionRow}>
                  <Btn3D label={`Buy ×${qty}`} sublabel={fmt(buyCost)} material={material} size="sm" style={s.flex1}
                    muted={!canBuy} haptic="success" onPress={() => buyContraband(def.id, qty)} />
                  {held > 0 && (
                    <Btn3D label="Sell" sublabel={fmt(sellRev)} material="green" size="sm" style={s.flex1}
                      muted={!canSell} haptic="success" onPress={() => sellContraband(def.id, Math.min(qty, held))} />
                  )}
                  {held > qty && (
                    <Btn3D label="All" material="green" size="sm" haptic="success" onPress={() => sellContraband(def.id, held)} />
                  )}
                </View>
              </Panel>
            );
          })}

          {lockedGoods.length > 0 && (
            <>
              <SectionTitle title="Locked — Need More Street Cred" />
              {lockedGoods.map(def => (
                <Panel key={def.id} padding={12} style={s.dim}>
                  <View style={s.row}>
                    <Slot3D size={40} material="dim" locked icon={<EmojiIcon emoji={def.emoji} size={19} color="#FFFFFF" fallback="locked" />} />
                    <View style={s.shrink}>
                      <Value size={14}>{def.name}</Value>
                      <Caption size={11}>Requires {def.minCred} Street Cred</Caption>
                    </View>
                  </View>
                </Panel>
              ))}
            </>
          )}
        </>
      )}

      {/* ── CONTACTS ── */}
      {bmTab === 'contacts' && (
        <>
          <Panel padding={12} headerTone="purple" title="Corrupt Officials" titleIcon={<Icons.manager size={17} color="#FFFFFF" />}>
            <Caption size={12}>The right people on your payroll make problems disappear. One-time bribe — benefits apply permanently.</Caption>
          </Panel>

          <View style={s.tileRow}>
            <Cell value={String(infamy)} label="Infamy" ink="bad" />
            <Cell value={`${(bribedOfficials ?? []).length}/${CORRUPT_OFFICIALS.length}`} label="On Payroll" ink="good" />
          </View>

          {CORRUPT_OFFICIALS.map(off => {
            const bribed    = (bribedOfficials ?? []).includes(off.id);
            const locked    = infamy < off.minInfamy;
            const canAfford = typeof money === 'number' ? money >= off.bribeCost : (money as any).gte?.(off.bribeCost) ?? false;
            return (
              <Panel key={off.id} padding={12} style={locked && !bribed ? s.dim : undefined}>
                <View style={s.row}>
                  <Slot3D size={44} material={bribed ? 'green' : 'dim'} locked={locked} icon={<EmojiIcon emoji={off.emoji} size={21} color="#FFFFFF" fallback="user" />} />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{off.name}</Value>
                      {bribed && <Chip label="Active" material="green" />}
                    </View>
                    <Caption size={11}>{off.title}</Caption>
                    <ValueSm size={12} ink="good">{off.benefit}</ValueSm>
                    {locked && <Caption size={11} style={s.mt4}>Requires {off.minInfamy} infamy to approach</Caption>}
                  </View>
                </View>
                {!locked && !bribed && (
                  <Btn3D label="Bribe" sublabel={fmt(off.bribeCost)} material="blue" size="md" fullWidth
                    muted={!canAfford} haptic="success" style={s.mt10}
                    onPress={() => {
                      const ok = bribeOfficial(off.id);
                      if (ok) toast.show({ variant: 'success', title: `${off.name} Bribed`, subtitle: 'They will now look the other way' });
                      else    toast.show({ variant: 'error', title: 'Cannot Afford', subtitle: `Needs ${fmt(off.bribeCost)}` });
                    }}
                  />
                )}
              </Panel>
            );
          })}
        </>
      )}

      {/* ── TERRITORY ── */}
      {bmTab === 'territory' && (
        <>
          <Panel padding={12} headerTone="purple" title="Territory Control" titleIcon={<Icons.map size={17} color="#FFFFFF" />}>
            <Caption size={12}>
              Claim turf to decay heat faster, generate Influence, and earn passive income.
              Cost is paid in Influence — earn it from owned territories.
            </Caption>
          </Panel>

          {TERRITORY_CATALOG.map(def => {
            const owned      = ownedTerritories.includes(def.id);
            const canAfford  = influence >= def.cost;
            const hasMinCred = streetCred >= def.minStreetCred;
            const blocked    = !canAfford || !hasMinCred;
            const material   = materialForColor(def.color, 'blue');

            return (
              <Panel key={def.id} padding={12}>
                <View style={s.row}>
                  <Slot3D size={44} material={owned ? material : 'dim'} icon={<EmojiIcon emoji={def.emoji} size={21} color="#FFFFFF" fallback="bag" />} />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <Value size={14} ink={owned ? 'good' : 'primary'} numberOfLines={1} containerStyle={s.shrink}>{def.name}</Value>
                      {owned && <Chip label="Owned" material={material} />}
                    </View>
                    <Caption size={11}>{def.description}</Caption>
                    <View style={s.titleRow}>
                      <Chip label={`−${def.heatDecayBonus}/min heat`} material="green" />
                      <Chip label={`+${def.influencePerMin}/min influence`} material="blue" />
                      {def.passiveIncome > 0 && <Chip label={`+${fmtIPS(def.passiveIncome)}/s`} material="gold" />}
                    </View>
                  </View>
                </View>
                {!owned && (
                  <View style={s.rowBetween}>
                    <ValueSm size={12} ink={canAfford ? 'primary' : 'bad'}>{influence.toFixed(0)}/{def.cost} influence</ValueSm>
                    <Btn3D
                      label={!hasMinCred ? 'Need Cred' : canAfford ? 'Claim' : 'Not Enough'}
                      material={material}
                      size="sm"
                      muted={blocked}
                      haptic="success"
                      onPress={() => buyTerritory(def.id)}
                    />
                  </View>
                )}
                {!owned && !hasMinCred && (
                  <Caption size={11} ink="bad" style={s.mt4}>Requires {def.minStreetCred} street cred</Caption>
                )}
              </Panel>
            );
          })}
        </>
      )}

      {/* ── DEALS ── */}
      {bmTab === 'deals' && (() => {
        const rerollCost = Math.max(5_000, incomePerSecond() * 60) * Math.pow(2, bmRerollCount ?? 0);
        const heatBonus  = heat >= 60;

        return (
          <>
            <Panel padding={12} headerTone="purple" title="Underground Deals" titleIcon={<Icons.stealth size={17} color="#FFFFFF" />}
              titleRight={<Chip label={dealRefreshIn > 0 ? `${dealMins}m ${String(dealSecs).padStart(2, '0')}s` : 'Ready'} material="blue" />}>
              <Caption size={12}>
                Rotating offers, each buyable once.{heatBonus ? ' Your heat earned a 4th deal slot.' : ' Reach 60 heat for a 4th deal slot.'}
              </Caption>
              <Bar3D value={Math.max(0, 1 - dealRefreshIn / (DEAL_REFRESH_SEC * 1000))} material="purple" height={12} style={s.mt10} />
              <Btn3D
                label={bmRerollCount > 0 ? `Pay Off Fixer (re-roll ${bmRerollCount + 1})` : 'Pay Off Fixer — new deals now'}
                sublabel={fmt(rerollCost)}
                material="slate"
                size="md"
                fullWidth
                muted={typeof money === 'number' ? money < rerollCost : (money as any).lt?.(rerollCost) ?? false}
                style={s.mt10}
                onPress={() => {
                  const ok = rerollBlackMarket();
                  if (ok) toast.show({ variant: 'success', title: 'Fresh deals on the table', subtitle: 'The fixer found new sellers' });
                  else    toast.show({ variant: 'error', title: 'Cannot afford fixer', subtitle: `Needs ${fmt(rerollCost)}` });
                }}
              />
            </Panel>

            {blackMarketDeals.length === 0 && (
              <EmptyState icon="stealth" title="No active deals" caption="The fixer has nothing on offer right now."
                action={{ label: 'Contact Fixer', onPress: refreshBlackMarket }} />
            )}

            {blackMarketDeals.map(deal => {
              const canBuy = typeof money === 'number' ? money >= deal.cost : (money as any).gte?.(deal.cost) ?? false;
              const rarity = deal.rarity ?? 'common';
              const rarityMat: MaterialName = rarity === 'legendary' ? 'gold' : rarity === 'rare' ? 'purple' : 'blue';
              const DEAL_MATERIAL: Record<string, MaterialName> = {
                cash_drop: 'gold', stock_dump: 'green', rep_boost: 'blue',
                research_skip: 'purple', property_discount: 'orange', income_surge: 'red',
              };
              const material = DEAL_MATERIAL[deal.type] ?? 'blue';

              return (
                <Panel key={deal.id} padding={12} headerTone={material}>
                  <View style={s.row}>
                    <Slot3D size={48} material={material} icon={<EmojiIcon emoji={deal.emoji} size={24} color="#FFFFFF" fallback="gem" />} />
                    <View style={s.shrink}>
                      <View style={s.titleRow}>
                        <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{deal.name}</Value>
                        <Chip label={DEAL_RARITY_LABEL[rarity]} material={rarityMat} />
                      </View>
                      <Caption size={11}>{deal.description}</Caption>
                      {deal.repCost > 0 && <ValueSm size={11} ink="bad">−{deal.repCost} reputation</ValueSm>}
                    </View>
                  </View>
                  <Btn3D
                    label="Buy"
                    sublabel={fmt(deal.cost)}
                    material={material}
                    size="md"
                    fullWidth
                    muted={!canBuy}
                    haptic="success"
                    style={s.mt10}
                    onPress={() => {
                      const ok = buyBlackMarketDeal(deal.id);
                      if (ok) toast.show({ variant: 'success', title: `${deal.name} activated`, subtitle: deal.description });
                      else    toast.show({ variant: 'error', title: 'Cannot buy', subtitle: deal.type === 'research_skip' ? 'No active research or not enough cash' : 'Not enough cash' });
                    }}
                  />
                </Panel>
              );
            })}
          </>
        );
      })()}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// AUCTION TAB
// ────────────────────────────────────────────────────────────────────────────
const QUICK_BID_MULTS = [1.05, 1.10, 1.25, 1.50] as const;
const QUICK_BID_LABELS = ['+5%', '+10%', '+25%', '+50%'] as const;

function AuctionTab() {
  const money    = useGameStore(s => s.money);
  const auction  = useGameStore(s => s.activeAuction);
  const wonCount = useGameStore(s => s.auctionWonCount);
  const lastEnd  = useGameStore(s => s.lastAuctionEnd);
  const placeBid = useGameStore(s => s.placeBid);
  const tryStart = useGameStore(s => s.tryStartAuction);
  const [bidInput, setBidInput] = useState('');
  const now = useScreenNow();

  const nextAuctionIn = auction ? 0 : Math.max(0, Math.ceil((lastEnd + 10 * 60_000 - now) / 1000));
  const nextMins = Math.floor(nextAuctionIn / 60);
  const nextSecs = nextAuctionIn % 60;

  const handleBid = (amt?: number) => {
    const value = amt ?? parseFloat(bidInput.replace(/,/g, ''));
    if (isNaN(value) || value <= 0) return;
    placeBid(value);
    setBidInput('');
  };

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.tileRow}>
        <Cell value={String(wonCount)} label="Won" ink="money" />
        <Cell value={auction ? 'LIVE 🔴' : 'Waiting'} label="Status" ink={auction ? 'good' : 'muted'} />
        <Cell value={nextAuctionIn > 0 ? `${nextMins}m ${String(nextSecs).padStart(2, '0')}s` : auction ? '—' : 'NOW'} label="Next In" />
      </View>

      {!auction ? (
        <Panel padding={20} headerTone="gold">
          <View style={s.center}>
            <Slot3D size={72} material="gold" icon={<Icons.landmark size={34} color="#FFFFFF" />} />
            <T3D variant="title" size={17} align="center" style={s.mt10}>
              {nextAuctionIn > 0 ? `Next auction in ${nextMins}m ${String(nextSecs).padStart(2, '0')}s` : 'Auction House Ready'}
            </T3D>
            <Caption size={12} align="center" style={s.mt4}>
              Rare assets, income generators, and power items up for bid every 10 minutes.
            </Caption>
            {nextAuctionIn === 0 ? (
              <Btn3D label="Start Auction" material="gold" size="lg" fullWidth glow haptic="success" style={s.mt10} onPress={tryStart} />
            ) : (
              <Bar3D value={Math.min(1 - nextAuctionIn / 600, 1)} material="gold" height={14} style={s.mt10} />
            )}
          </View>
        </Panel>
      ) : (() => {
        const remaining  = Math.max(0, auction.endsAt - now);
        const elapsed    = AUCTION_DURATION_MS - remaining;
        const pct        = Math.min(elapsed / AUCTION_DURATION_MS, 1);
        const urgent     = remaining < 60_000;
        const warning    = !urgent && remaining < 180_000;
        const timerMat: MaterialName = urgent ? 'red' : warning ? 'gold' : 'green';
        const aMinutes   = Math.floor(remaining / 60_000);
        const aSeconds   = Math.floor((remaining % 60_000) / 1000);
        const minBid     = Math.ceil(auction.currentBid * 1.05);
        const customAmt  = parseFloat(bidInput.replace(/,/g, '')) || 0;
        const canBidCustom = customAmt >= minBid && (typeof money === 'number' ? money >= customAmt : (money as any).gte?.(customAmt) ?? false);
        const isLeading  = auction.bidLeader === 'player';
        const isAsset    = auction.type === 'income_asset';
        const assetIPS   = isAsset ? Math.floor(auction.payload / 1000) / 100 : 0;
        const assetHours = isAsset ? auction.payload % 1000 : 0;

        return (
          <>
            <Panel padding={10} headerTone={isLeading ? 'green' : auction.bidLeader === 'npc' ? 'red' : 'slate'}>
              <ValueSm size={13} ink={isLeading ? 'good' : auction.bidLeader === 'npc' ? 'bad' : 'soft'} align="center">
                {isLeading
                  ? `✓ You're winning — ${fmt(auction.currentBid)}`
                  : auction.bidLeader === 'npc'
                    ? `⚠ Outbid — ${NPC_BIDDER_NAMES[auction.bidLog.length % NPC_BIDDER_NAMES.length]} at ${fmt(auction.currentBid)}`
                    : '— No bids yet. Be first!'}
              </ValueSm>
            </Panel>

            <Panel padding={12} headerTone={isLeading ? 'green' : 'gold'}>
              <View style={s.row}>
                <Slot3D size={52} material="gold" icon={<EmojiIcon emoji={auction.emoji} size={26} color="#FFFFFF" fallback="trophy" />} />
                <View style={s.shrink}>
                  <Value size={15}>{auction.name}</Value>
                  <View style={s.titleRow}>
                    <Chip label={auction.type.replace('_', ' ')} material="gold" />
                    <Chip label={`Est. value ${fmt(auction.npcMaxBid * 1.3)}`} material="slate" />
                  </View>
                  <Caption size={12}>{auction.description}</Caption>
                  {isAsset && (
                    <Well contentStyle={s.assetHighlight} style={s.mt8}>
                      <ValueSm size={12} ink="good">+{fmt(assetIPS)}/s for {assetHours}h</ValueSm>
                      <ValueSm size={12} ink="money">Total: {fmt(assetIPS * 3600 * assetHours)}</ValueSm>
                    </Well>
                  )}
                </View>
              </View>

              <Bar3D value={1 - pct} material={timerMat} height={18} style={s.mt10}
                label={`${aMinutes}:${String(aSeconds).padStart(2, '0')}`} />
            </Panel>

            <Panel padding={12}>
              <View style={s.rowBetween}>
                <View>
                  <Label>Current Bid</Label>
                  <T3D variant="hero" size={22} ink={isLeading ? 'good' : 'primary'}>{fmt(auction.currentBid)}</T3D>
                </View>
                <View style={s.alignEnd}>
                  <Label size={9}>Min Raise</Label>
                  <ValueSm size={13}>{fmt(minBid)}</ValueSm>
                </View>
              </View>

              <Label style={s.mt10}>Quick Bid</Label>
              <View style={s.actionRow}>
                {QUICK_BID_MULTS.map((mult, idx) => {
                  const amt = Math.ceil(auction.currentBid * mult);
                  const canAfford = typeof money === 'number' ? money >= amt : (money as any).gte?.(amt) ?? false;
                  return (
                    <Btn3D key={mult} label={QUICK_BID_LABELS[idx]} sublabel={fmt(amt)} material="blue" size="sm"
                      style={s.flex1} muted={!canAfford} haptic="success" onPress={() => handleBid(amt)} />
                  );
                })}
              </View>

              <Well style={s.mt10} contentStyle={s.investRow}>
                <TextInput
                  style={s.input}
                  keyboardType="numeric"
                  placeholder={`Custom bid (min ${fmt(minBid)})`}
                  placeholderTextColor={inkOnDark.muted}
                  value={bidInput}
                  onChangeText={setBidInput}
                />
              </Well>
              <Btn3D label="Bid" material="gold" size="md" fullWidth muted={!canBidCustom} haptic="success" style={s.mt8} onPress={() => handleBid()} />
            </Panel>

            {auction.bidLog.length > 0 && (
              <Panel flush title="Live Bid Feed" titleIcon={<Icons.book size={16} color="#FFFFFF" />}>
                {[...auction.bidLog].reverse().slice(0, 5).map((entry: any, i: number) => {
                  const isPlayer = entry.who === 'player';
                  const npcName  = NPC_BIDDER_NAMES[(i + auction.bidLog.length) % NPC_BIDDER_NAMES.length];
                  return (
                    <Panel.Row key={i} first={i === 0}>
                      <View style={s.rowBetween}>
                        <ValueSm size={12} ink={isPlayer ? 'good' : 'soft'}>{isPlayer ? '👤 You' : `🤖 ${npcName}`}</ValueSm>
                        <ValueSm size={13} ink={isPlayer ? 'good' : 'primary'}>{fmt(entry.amount)}</ValueSm>
                      </View>
                    </Panel.Row>
                  );
                })}
              </Panel>
            )}
          </>
        );
      })()}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// HISTORY TAB
// ────────────────────────────────────────────────────────────────────────────
type TxMeta = { icon: keyof typeof Icons; material: MaterialName; label: string };

function getTxMeta(type: string, amount: number): TxMeta {
  const isIncome = amount >= 0;
  switch (type) {
    case 'buy_property':  return { icon: 'property',   material: 'red',    label: 'Property Purchase' };
    case 'sell_property': return { icon: 'property',   material: 'green',  label: 'Property Sale' };
    case 'upgrade':       return { icon: 'arrowUp',    material: 'blue',   label: 'Upgrade' };
    case 'stock_buy':     return { icon: 'income',     material: 'red',    label: 'Stock Purchase' };
    case 'stock_sell':    return { icon: 'incomeDown', material: 'green',  label: 'Stock Sale' };
    case 'goal':          return { icon: 'trophy',     material: 'gold',   label: 'Goal Reward' };
    case 'challenge':     return { icon: 'target',     material: 'blue',   label: 'Challenge Reward' };
    case 'daily_bonus':   return { icon: 'sparkles',   material: 'gold',   label: 'Daily Bonus' };
    case 'contract':      return { icon: 'briefcase',  material: 'green',  label: 'Contract Payout' };
    case 'venture':       return { icon: 'chart',      material: 'green',  label: 'Venture Return' };
    case 'offline':       return { icon: 'clock',      material: 'blue',   label: 'Offline Earnings' };
    case 'crime':         return { icon: 'danger',     material: 'orange', label: 'Crime Payout' };
    case 'launder':       return { icon: 'resilience', material: 'blue',   label: 'Laundered Funds' };
    case 'tax':           return { icon: 'locked',     material: 'red',    label: 'Tax Payment' };
    case 'loan':          return { icon: 'coins',      material: isIncome ? 'green' : 'red', label: isIncome ? 'Loan Received' : 'Loan Repayment' };
    case 'advisor':       return { icon: 'users',      material: 'red',    label: 'Advisor Salary' };
    case 'prestige':      return { icon: 'crown',      material: 'gold',   label: 'Prestige Bonus' };
    default:              return { icon: 'coins',      material: isIncome ? 'green' : 'red', label: 'Transaction' };
  }
}

function fmtTxTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 60_000)    return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600_000)  return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}h ago`;
  return `${Math.floor(diff / 86400_000)}d ago`;
}

function HistoryTab() {
  const transactions = useGameStore(s => s.transactions);
  const [filter, setFilter] = useState<'all' | 'income' | 'expense'>('all');

  const totalIn  = transactions.filter(t => t.amount > 0).reduce((sum, t) => sum + t.amount, 0);
  const totalOut = Math.abs(transactions.filter(t => t.amount < 0).reduce((sum, t) => sum + t.amount, 0));
  const netFlow  = totalIn - totalOut;

  const visible = transactions.filter(tx => {
    if (filter === 'income')  return tx.amount > 0;
    if (filter === 'expense') return tx.amount < 0;
    return true;
  });

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.tileRow}>
        <Cell value={fmt(totalIn)} label="Total In" ink="good" />
        <Cell value={fmt(totalOut)} label="Total Out" ink="bad" />
        <Cell value={`${netFlow >= 0 ? '+' : ''}${fmt(netFlow)}`} label="Net Flow" ink={netFlow >= 0 ? 'good' : 'bad'} />
      </View>

      <Tabs3D
        tabs={[
          { key: 'all', label: `All · ${transactions.length}` },
          { key: 'income', label: 'Income' },
          { key: 'expense', label: 'Expenses' },
        ]}
        active={filter}
        onChange={k => setFilter(k as any)}
        material="blue"
      />

      {visible.length === 0 ? (
        <Panel padding={22}>
          <View style={s.emptyBox}>
            <Slot3D size={56} material="dim" icon={<Icons.book size={26} color="#FFFFFF" />} />
            <Value size={15} align="center">No Transactions</Value>
            <Caption size={12} align="center">
              {filter === 'all' ? 'Activity will appear here as you play.' : `No ${filter} transactions recorded yet.`}
            </Caption>
          </View>
        </Panel>
      ) : (
        <Panel flush>
          {visible.map((tx, i) => {
            const meta = getTxMeta(tx.type, tx.amount);
            const IconComp = Icons[meta.icon] ?? Icons.coins;
            const isPos = tx.amount > 0;
            return (
              <Panel.Row key={tx.id} first={i === 0}>
                <View style={s.row}>
                  <Slot3D size={36} material={meta.material} icon={<IconComp size={16} color="#FFFFFF" />} />
                  <View style={s.shrink}>
                    <ValueSm size={13} numberOfLines={1}>{tx.label}</ValueSm>
                    <View style={s.titleRow}>
                      <Chip label={meta.label} material={meta.material} />
                      <Caption size={10}>{fmtTxTime(tx.t)}</Caption>
                    </View>
                  </View>
                  <ValueSm size={13} ink={isPos ? 'good' : 'bad'}>{isPos ? '+' : ''}{fmt(tx.amount)}</ValueSm>
                </View>
              </Panel.Row>
            );
          })}
        </Panel>
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// LOCKED FEATURE SCREEN
// ────────────────────────────────────────────────────────────────────────────
function LockedFeature({ requiredLevel, featureName, teaser, emoji }: {
  requiredLevel: number; featureName: string; teaser: string; emoji: string;
}) {
  const xp = useGameStore(st => st.xp);
  const currentLevel = getPlayerLevel(xp);
  const xpNeeded = (requiredLevel - 1) * 500;
  const pct = Math.min(xp / xpNeeded, 1);
  const xpLeft = Math.max(0, xpNeeded - xp);

  return (
    <View style={s.lockedRoot}>
      <Panel padding={24} elevation="lg">
        <View style={s.center}>
          <Slot3D size={80} material="purple" locked icon={<T3D variant="title" size={32} stroke={0}>{emoji}</T3D>} />
          <T3D variant="title" size={20} align="center" style={s.mt10}>{featureName}</T3D>
          <ValueSm size={13} ink="money" align="center">Unlocks at Level {requiredLevel}</ValueSm>
          <Caption size={13} align="center" style={s.mt8}>{teaser}</Caption>

          <Well style={s.mt10} contentStyle={s.lockedProgress}>
            <View style={s.rowBetween}>
              <Label size={9}>Your Level</Label>
              <ValueSm size={12} ink="money">Lv {currentLevel} → {requiredLevel}</ValueSm>
            </View>
            <Bar3D value={pct} material="purple" height={14} style={s.mt8} />
            <Caption size={11} style={s.mt8}>{xpLeft > 0 ? `${xpLeft} XP needed` : 'Enough XP — level up!'}</Caption>
          </Well>
        </View>
      </Panel>
    </View>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// CONTENT EXPORTS (consumed by EmpireScreen)
// ────────────────────────────────────────────────────────────────────────────
export function BlackMarketContent() {
  const xp = useGameStore(s => s.xp);
  const level = getPlayerLevel(xp);
  if (level < 35) return (
    <LockedFeature requiredLevel={35} featureName="Black Market" emoji="🕶️"
      teaser="Trade contraband, bribe officials, and move through underground networks. High risk. Extreme reward." />
  );
  return <BlackMarketTab />;
}
export function StocksContent()    { return <StocksTab />; }
export function ContractsContent() { return <ContractsTab />; }
export function VenturesContent() {
  const xp = useGameStore(s => s.xp);
  const level = getPlayerLevel(xp);
  if (level < 20) return (
    <LockedFeature requiredLevel={20} featureName="Ventures" emoji="🚀"
      teaser="High-return investment opportunities with fixed timelines. Put your capital to work in cutting-edge deals." />
  );
  return <VenturesTab />;
}
export function MergersContent() { return <MergersTab />; }
export function AuctionContent() {
  const xp = useGameStore(s => s.xp);
  const level = getPlayerLevel(xp);
  if (level < 50) return (
    <LockedFeature requiredLevel={50} featureName="Auction House" emoji="🏛️"
      teaser="Bid on rare income assets, power surges, and exclusive items. Compete against live rivals in timed auctions." />
  );
  return <AuctionTab />;
}
export function HistoryContent() { return <HistoryTab />; }

// ────────────────────────────────────────────────────────────────────────────
// STYLES
// ────────────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },

  flex1:   { flex: 1 },
  shrink:  { flex: 1, minWidth: 0 },
  spacer:  { flex: 1 },
  alignEnd:{ alignItems: 'flex-end', gap: 1 },
  center:  { alignItems: 'center' },
  dim:     { opacity: 0.5 },

  cell:    { alignItems: 'center', paddingVertical: 9, paddingHorizontal: 4, gap: 2 },
  tileRow: { flexDirection: 'row', gap: 8 },

  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow:   { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 },

  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginLeft: 4 },

  chip: { paddingHorizontal: 7, paddingVertical: 2 },

  mt4:  { marginTop: 4 },
  mt8:  { marginTop: 8 },
  mt10: { marginTop: 10 },

  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  spacerFooter: { flex: 1 },

  timerChip: { alignSelf: 'flex-start' },
  timerChipInner: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4 },

  rewardFooter: { gap: 8, marginTop: 10 },
  rewardChips:  { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },

  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 6 },

  // Stocks
  pulseRow:  { flexDirection: 'row', gap: 8 },
  pulseCell: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 },
  allocBar:  { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 8, marginBottom: 8 },
  allocLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  allocLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  allocDot: { width: 6, height: 6, borderRadius: 3 },
  sparkline: { flexDirection: 'row', alignItems: 'flex-end', gap: 1.5 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  rangeTrack: { flex: 1, height: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', justifyContent: 'center' },
  rangeDot: { position: 'absolute', width: 9, height: 9, borderRadius: 5, marginLeft: -5, borderWidth: 2, borderColor: '#0F1A2E' },
  positionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap', paddingHorizontal: 10, paddingVertical: 8, marginTop: 8 },
  pctRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },

  // Ventures / auction inputs
  investRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },
  input: { flex: 1, color: '#FFFFFF', fontFamily: 'Fredoka_500Medium', fontSize: 14, padding: 0 },

  calloutRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10 },

  assetHighlight: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 8 },

  lockedRoot: { flex: 1, padding: 12, justifyContent: 'center' },
  lockedProgress: { padding: 12 },

  bottomPad: { height: 24 },
});
