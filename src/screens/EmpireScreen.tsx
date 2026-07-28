import React, { useState, useCallback } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { semantic, gold, accent, fmt } from '../theme/tokens';
import { haptics } from '../theme/haptics';
import { Icons } from '../theme/icons';
import { useGameStore } from '../store/gameStore';
import { EmojiIcon } from '../components/ui';
import {
  Header3D, Panel, Well, Btn3D, Slot3D, IconBtn3D, Surface3D, resolveMaterial,
  T3D, Value, ValueSm, Caption, Label,
  inkOnDark, type MaterialName, type InkRole,
} from '../components/ui3d';
import { PropertiesContent }     from './PropertiesScreen';
import { TransportationContent } from './TransportationScreen';
import {
  BlackMarketContent,
  StocksContent,
  ContractsContent,
  VenturesContent,
  MergersContent,
  AuctionContent,
  HistoryContent,
} from './FinanceScreen';

// ─── Types ────────────────────────────────────────────────────────────────────
type EmpireSection =
  | 'properties'
  | 'transport'
  | 'blackmarket'
  | 'stocks'
  | 'contracts'
  | 'ventures'
  | 'mergers'
  | 'auction'
  | 'history';

// ─── Logical grouping ─────────────────────────────────────────────────────────
const SECTOR_GROUPS: { label: string; sub: string; ids: EmpireSection[] }[] = [
  {
    label: 'Core Business',
    sub: 'Real assets that generate passive income',
    ids: ['properties', 'transport'],
  },
  {
    label: 'Capital Markets',
    sub: 'Trade, invest, and grow your financial empire',
    ids: ['stocks', 'contracts', 'ventures', 'mergers'],
  },
  {
    label: 'Underground',
    sub: 'High-risk illicit operations',
    ids: ['blackmarket'],
  },
  {
    label: 'Events & Records',
    sub: 'Live auctions and transaction ledger',
    ids: ['auction', 'history'],
  },
];

// ─── Sector catalog ───────────────────────────────────────────────────────────
// Identity is carried by a MATERIAL now, not by six hand-tuned rgba strings —
// the icon medallion, the badge and the chevron all derive from this one key.
interface SectorDef {
  id: EmpireSection;
  emoji: string;
  title: string;
  badge: string;
  desc: string;
  material: MaterialName;
}

const SECTORS: SectorDef[] = [
  {
    id: 'properties', emoji: '🏢', title: 'Real Estate', badge: 'Properties',
    desc: 'Buy apartments, offices, malls & skyscrapers. Hire managers for passive income.',
    material: 'indigo',
  },
  {
    id: 'transport', emoji: '✈️', title: 'Transportation', badge: 'Logistics',
    desc: 'Build road, rail, sea & air fleets. Activate routes and run smuggling operations.',
    material: 'teal',
  },
  {
    id: 'stocks', emoji: '📈', title: 'Stock Market', badge: 'Trading',
    desc: 'Buy and sell stocks across 8 companies. Collect dividends and build your portfolio.',
    material: 'green',
  },
  {
    id: 'contracts', emoji: '📋', title: 'Contracts', badge: 'Missions',
    desc: 'Accept timed contracts for bonus cash and XP. Up to 3 active at once.',
    material: 'blue',
  },
  {
    id: 'ventures', emoji: '🚀', title: 'Ventures', badge: 'Investment',
    desc: 'High-risk investments with massive returns. Up to 3 active slots.',
    material: 'pink',
  },
  {
    id: 'mergers', emoji: '👑', title: 'Mergers', badge: 'Enterprise',
    desc: 'Consolidate 10 properties into a mega-Enterprise for 25× income boost.',
    material: 'gold',
  },
  {
    id: 'blackmarket', emoji: '🕵️', title: 'Black Market', badge: 'Underground',
    desc: 'Trade contraband, control territories and launder dirty money. High risk, high reward.',
    material: 'red',
  },
  {
    id: 'auction', emoji: '⚡', title: 'Auction House', badge: 'Live Bids',
    desc: 'Bid on rare items every 10 minutes. Outbid NPCs for exclusive bonuses.',
    material: 'orange',
  },
  {
    id: 'history', emoji: '📊', title: 'History', badge: 'Ledger',
    desc: 'Full transaction log — every purchase, sale, and payout recorded.',
    material: 'slate',
  },
];

const SECTION_LABELS: Record<EmpireSection, string> = {
  properties:  'Real Estate',
  transport:   'Transportation',
  blackmarket: 'Black Market',
  stocks:      'Stocks',
  contracts:   'Contracts',
  ventures:    'Ventures',
  mergers:     'Mergers',
  auction:     'Auction House',
  history:     'History',
};

type Stat = { val: string; ink: InkRole; lbl: string };

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function EmpireScreen() {
  const [active, setActive] = useState<EmpireSection | null>(null);

  useFocusEffect(useCallback(() => {
    return () => setActive(null);
  }, []));

  // ── Store selectors (unchanged) ──
  const incomePerSecond       = useGameStore(s => s.incomePerSecond);
  const transportIncomePerSec = useGameStore(s => s.transportIncomePerSec);
  const ownedProperties       = useGameStore(s => s.ownedProperties);
  const ownedFleets           = useGameStore(s => s.ownedFleets) ?? {};
  const heat                  = useGameStore(s => s.heat);
  const totalContrabandProfit = useGameStore(s => s.totalContrabandProfit);
  const ownedTerritories      = useGameStore(s => s.ownedTerritories) ?? [];
  const stockHoldings         = useGameStore(s => s.stockHoldings);
  const stockPortfolioValue   = useGameStore(s => s.stockPortfolioValue);
  const totalStockProfit      = useGameStore(s => s.totalStockProfit);
  const activeContracts       = useGameStore(s => s.activeContracts);
  const completedContractIds  = useGameStore(s => s.completedContractIds);
  const activeVentures        = useGameStore(s => s.activeVentures);
  const totalVentureProfit    = useGameStore(s => s.totalVentureProfit);
  const enterprises           = useGameStore(s => s.enterprises);
  const activeAuction         = useGameStore(s => s.activeAuction);
  const auctionWonCount       = useGameStore(s => s.auctionWonCount);
  const transactions          = useGameStore(s => s.transactions);

  const propIPS      = incomePerSecond().toNumber();
  const transIPS     = transportIncomePerSec();
  const totalProps   = Object.values(ownedProperties).reduce((s, p) => s + p.count, 0);
  const totalFleets  = Object.values(ownedFleets).reduce((s: number, e: any) => s + (e?.count ?? 0), 0);
  const portfolioVal = stockPortfolioValue();
  const totalShares  = Object.values(stockHoldings).reduce((a: number, b: any) => a + b, 0);
  const heatInk: InkRole = heat >= 70 ? 'bad' : heat >= 40 ? 'warn' : 'good';

  // ── Per-sector live stats ──
  const sectionStats: Partial<Record<EmpireSection, Stat[]>> = {
    properties: [
      { val: `${fmt(propIPS)}/s`, ink: 'good',    lbl: 'Income' },
      { val: String(totalProps),  ink: 'primary', lbl: 'Props'  },
    ],
    transport: [
      { val: `${fmt(transIPS)}/s`, ink: 'good',    lbl: 'Income' },
      { val: String(totalFleets),  ink: 'primary', lbl: 'Fleet'  },
    ],
    blackmarket: [
      { val: `${Math.round(heat)}%`,           ink: heatInk,   lbl: 'Heat'   },
      { val: fmt(totalContrabandProfit),       ink: 'good',    lbl: 'Profit' },
      { val: String(ownedTerritories.length),  ink: 'primary', lbl: 'Turf'   },
    ],
    stocks: [
      { val: fmt(portfolioVal),   ink: 'money',   lbl: 'Portfolio' },
      { val: String(totalShares), ink: 'primary', lbl: 'Shares'    },
      {
        val: `${totalStockProfit >= 0 ? '+' : ''}${fmt(totalStockProfit)}`,
        ink: totalStockProfit >= 0 ? 'good' : 'bad',
        lbl: 'P&L',
      },
    ],
    contracts: [
      { val: String(activeContracts.length),      ink: 'primary', lbl: 'Active' },
      { val: String(completedContractIds.length), ink: 'good',    lbl: 'Done'   },
    ],
    ventures: [
      { val: String(activeVentures.length), ink: 'primary', lbl: 'Active' },
      {
        val: `${totalVentureProfit >= 0 ? '+' : ''}${fmt(totalVentureProfit)}`,
        ink: totalVentureProfit >= 0 ? 'good' : 'bad',
        lbl: 'P&L',
      },
    ],
    mergers: [
      { val: String(enterprises.length), ink: 'money',   lbl: 'Enterprises' },
      { val: String(totalProps),         ink: 'primary', lbl: 'Total Props' },
    ],
    auction: [
      { val: activeAuction ? 'LIVE' : 'IDLE', ink: activeAuction ? 'good' : 'muted', lbl: 'Status' },
      { val: String(auctionWonCount),         ink: 'money', lbl: 'Won' },
    ],
    history: [
      { val: String(transactions.length), ink: 'primary', lbl: 'Logged' },
    ],
  };

  // ── Drill-down view ────────────────────────────────────────────────────────
  if (active !== null) {
    return (
      <SafeAreaView style={s.safe} edges={['top']}>
        <Header3D title={SECTION_LABELS[active]} onBack={() => setActive(null)} />
        <View style={s.flex1}>
          {active === 'properties'  && <PropertiesContent />}
          {active === 'transport'   && <TransportationContent />}
          {active === 'blackmarket' && <BlackMarketContent />}
          {active === 'stocks'      && <StocksContent />}
          {active === 'contracts'   && <ContractsContent />}
          {active === 'ventures'    && <VenturesContent />}
          {active === 'mergers'     && <MergersContent />}
          {active === 'auction'     && <AuctionContent />}
          {active === 'history'     && <HistoryContent />}
        </View>
      </SafeAreaView>
    );
  }

  // ── Landing ────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow="Business Empire" title="Your Empire" />

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>

        {/* ══ HERO — total income ══════════════════════════════════════════ */}
        <Panel tone="steel" padding={14} elevation="lg">
          <View style={s.heroLabelRow}>
            <Slot3D size={30} material="gold" icon={<Icons.money size={15} color="#FFFFFF" />} />
            <Label>Total Empire Income</Label>
          </View>

          <View style={s.heroValueRow}>
            <T3D variant="hero" size={32} ink="money" numberOfLines={1} adjustsFontSizeToFit>
              {fmt(propIPS + transIPS)}
            </T3D>
            <T3D variant="value" size={15} ink="money">/sec</T3D>
          </View>

          <View style={s.heroSplit}>
            <Well style={s.flex1} contentStyle={s.heroCell}>
              <Value size={15} ink="primary" numberOfLines={1} adjustsFontSizeToFit>{fmt(propIPS)}/s</Value>
              <Label size={9}>Properties</Label>
            </Well>
            <Well style={s.flex1} contentStyle={s.heroCell}>
              <Value size={15} ink="primary" numberOfLines={1} adjustsFontSizeToFit>{fmt(transIPS)}/s</Value>
              <Label size={9}>Transport</Label>
            </Well>
          </View>
        </Panel>

        {/* ══ Grouped sectors ══════════════════════════════════════════════ */}
        {SECTOR_GROUPS.map(group => (
          <View key={group.label} style={s.group}>
            <View style={s.groupHead}>
              <T3D variant="heading" size={15}>{group.label}</T3D>
              <Caption size={12}>{group.sub}</Caption>
            </View>

            <View style={s.sectorList}>
              {SECTORS.filter(def => group.ids.includes(def.id)).map(def => (
                <SectorCard
                  key={def.id}
                  def={def}
                  stats={sectionStats[def.id] ?? []}
                  onPress={() => setActive(def.id)}
                />
              ))}
            </View>
          </View>
        ))}

        <View style={s.bottomPad} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sector card ──────────────────────────────────────────────────────────────

function SectorCard({ def, stats, onPress }: { def: SectorDef; stats: Stat[]; onPress: () => void }) {
  return (
    // `block` turns Btn3D into a pressable card — same press physics, arbitrary
    // content, no separate hover/scale wrapper needed.
    <Btn3D material="steel" size="md" block fullWidth onPress={onPress} contentStyle={s.cardContent}>
      <View style={s.cardTop}>
        <Slot3D
          size={50}
          material={def.material}
          icon={<EmojiIcon emoji={def.emoji} size={26} color="#FFFFFF" fallback="empire" />}
        />

        <View style={s.cardBody}>
          <View style={s.cardTitleRow}>
            <Value size={16} numberOfLines={1} containerStyle={s.shrink}>{def.title}</Value>
            <Badge material={def.material} label={def.badge} />
          </View>
          <Caption size={12} numberOfLines={2}>{def.desc}</Caption>
        </View>

        <IconBtn3D
          icon={<Icons.chevronRight size={16} color="#FFFFFF" />}
          material={def.material}
          size={30}
          depth={3}
          onPress={onPress}
          accessibilityLabel={`Open ${def.title}`}
        />
      </View>

      {stats.length > 0 && (
        <Well style={s.statsWell} contentStyle={s.statsRow}>
          {stats.map((st, i) => (
            <React.Fragment key={st.lbl}>
              {i > 0 && <View style={s.statDivider} />}
              <View style={s.stat}>
                <ValueSm size={14} ink={st.ink} numberOfLines={1} adjustsFontSizeToFit>{st.val}</ValueSm>
                <Label size={9} align="center" numberOfLines={1}>{st.lbl}</Label>
              </View>
            </React.Fragment>
          ))}
        </Well>
      )}
    </Btn3D>
  );
}

/** Small material-tinted category chip — "PROPERTIES", "TRADING", "LEDGER". */
function Badge({ material, label }: { material: MaterialName; label: string }) {
  const m = resolveMaterial(material);
  return (
    <Surface3D
      material={m}
      radius={8}
      depth={2}
      stroke={1.5}
      contentStyle={s.badgeContent}
    >
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  safe:   { flex: 1 },
  flex1:  { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  scroll: { paddingHorizontal: 12, paddingBottom: 24, gap: 18, paddingTop: 4 },

  // Hero
  heroLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 6, marginBottom: 12 },
  heroSplit:    { flexDirection: 'row', gap: 8 },
  heroCell:     { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 8, gap: 3 },

  // Groups
  group:      { gap: 10 },
  groupHead:  { paddingHorizontal: 4, gap: 2 },
  sectorList: { gap: 10 },

  // Sector card
  cardContent:  { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  cardTop:      { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardBody:     { flex: 1, minWidth: 0, gap: 3 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },

  // Stats strip
  statsWell:   { alignSelf: 'stretch' },
  statsRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6 },
  stat:        { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1.5, height: 22, backgroundColor: 'rgba(255,255,255,0.12)' },

  badgeContent: { paddingHorizontal: 7, paddingVertical: 2 },

  bottomPad: { height: 24 },
});
