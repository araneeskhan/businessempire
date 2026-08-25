import React, { useState, useCallback } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { semantic, gold, accent, fmt } from '../theme/tokens';
import { haptics } from '../theme/haptics';
import { Icons } from '../theme/icons';
import { useGameStore } from '../store/gameStore';
import { CONTRACT_SLOTS } from '../data/contracts';
import { useFocusSection } from '../lib/navFocus';
import {
  Header3D, Panel, Well, Btn3D, Slot3D, IconBtn3D, Surface3D, resolveMaterial,
  T3D, Value, ValueSm, Caption, Label, Icon3D,
  inkOnDark, type MaterialName, type InkRole, type GlyphName,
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
  /** An Icon3D glyph, never an emoji — these nine sit in a grid and get
   *  compared, so optical weight must be authored, not inherited from the
   *  device's emoji font. See the Icon3D note in CLAUDE.md. */
  icon: GlyphName;
  title: string;
  badge: string;
  desc: string;
  material: MaterialName;
}

/**
 * ⚠️ A `desc` has a HARD BUDGET of ~60 characters.
 *
 * Tighter than ArmyScreen's 95, because this card carries `numberOfLines={2}`
 * (not 3) and an `IconBtn3D` chevron that is wider than Army's bare glyph.
 * Every string here ran 64–85, so all nine descriptions ended in an ellipsis
 * — "Hire managers for …", "Activate routes and run …" — which is the worst
 * possible place to cut, since the clause that survived is the one the sector
 * TITLE already told you and the clause that vanished is the reason to tap.
 * A third line is not the fix: nine cards in one scroll means every extra
 * line costs a whole card of visible hub.
 */
const SECTORS: SectorDef[] = [
  {
    id: 'properties', icon: 'property', title: 'Real Estate', badge: 'Properties',
    desc: 'Buy apartments, offices and malls. Hire managers.',
    material: 'indigo',
  },
  {
    id: 'transport', icon: 'plane', title: 'Transportation', badge: 'Logistics',
    desc: 'Road, rail, sea & air fleets. Routes and smuggling.',
    material: 'teal',
  },
  {
    id: 'stocks', icon: 'trending', title: 'Stock Market', badge: 'Trading',
    desc: 'Trade 8 companies and collect dividends.',
    material: 'green',
  },
  {
    id: 'contracts', icon: 'contract', title: 'Contracts', badge: 'Missions',
    desc: 'Timed jobs for bonus cash and XP. Up to 3 at once.',
    material: 'blue',
  },
  {
    id: 'ventures', icon: 'rocket', title: 'Ventures', badge: 'Investment',
    desc: 'High-risk investments, massive returns. 3 slots.',
    material: 'pink',
  },
  {
    id: 'mergers', icon: 'crown', title: 'Mergers', badge: 'Enterprise',
    desc: 'Merge 10 properties into a 25× Enterprise.',
    material: 'gold',
  },
  {
    id: 'blackmarket', icon: 'spy', title: 'Black Market', badge: 'Underground',
    desc: 'Bid on contraband lots, then resell from your stash.',
    material: 'red',
  },
  {
    id: 'auction', icon: 'bolt', title: 'Auction House', badge: 'Live Bids',
    desc: 'Bid on rare items every 10 minutes. Outbid the NPCs.',
    material: 'orange',
  },
  {
    id: 'history', icon: 'ledger', title: 'History', badge: 'Ledger',
    desc: 'Every purchase, sale and payout, logged.',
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

/** Which `NotifFocus` values name a sector on THIS screen. See useFocusSection. */
const EMPIRE_FOCUS = new Set<string>([
  'properties', 'transport', 'blackmarket', 'stocks',
  'contracts', 'ventures', 'mergers', 'auction',
]);

// ─── Main screen ─────────────────────────────────────────────────────────────
export default function EmpireScreen() {
  const [active, setActive] = useState<EmpireSection | null>(null);

  useFocusEffect(useCallback(() => {
    return () => setActive(null);
  }, []));

  // A notification that says "3 contracts at risk" now lands ON Contracts
  // rather than on the sector grid. `EMPIRE_FOCUS` is a runtime guard because
  // `NotifFocus` spans every tab: the values that are not sectors here belong
  // to Portfolio or Legal and must be ignored, not cast.
  useFocusSection('Empire', f => {
    if (EMPIRE_FOCUS.has(f)) setActive(f as EmpireSection);
  });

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
  const contractsCompleted    = useGameStore(s => s.contractsCompleted);
  const contractStreak        = useGameStore(s => s.contractStreak);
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
      { val: `${activeContracts.length}/${CONTRACT_SLOTS}`, ink: 'primary', lbl: 'Active' },
      { val: String(contractsCompleted),                    ink: 'good',    lbl: 'Done'   },
      { val: `×${contractStreak}`, ink: contractStreak > 0 ? 'money' : 'muted', lbl: 'Streak' },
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
        <Panel padding={14} elevation="lg">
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
          icon={<Icon3D name={def.icon} size={28} material={def.material} flat />}
        />

        <View style={s.cardBody}>
          <View style={s.cardTitleRow}>
            <Value size={16} numberOfLines={1} containerStyle={s.shrink}>{def.title}</Value>
            {/* The tag is deliberately smaller than the title. Both used to sit
                at the same weight in a ~188px row and the tag is `grow={false}`
                (flexShrink 0), so the SECTION NAME — the most important text on
                the card — was the only thing that could give, and "Black
                Market" clipped to 89px of the 95 it needs while "Underground"
                kept all 91. Dropping the tag a point and tightening its padding
                buys the title ~14px and reads as correct hierarchy: the
                category is secondary to the name. */}
            <Badge material={def.material} label={def.badge} />
          </View>
          {/* ⚠️ `ink="primary"`, not Caption's default `muted`.
              `steel`'s face gradient (#557EBE → #33507F) is the LIGHTEST
              material anything sits directly on, and `inkOnDark.muted`
              (#8AA3C4) against it measures 1.6:1 at the top of the sweep and
              3.1:1 at the very bottom — the description on every sector card
              was effectively unreadable. No ink fixes that: pure white on the
              top of the gradient is only 4.1:1, so the surface, not the
              colour, is the constraint. At the y this caption actually renders
              (~40% down) white measures 5.3:1 and clears AA.
              The card stays `steel` on purpose — it is a BUTTON, and the kit's
              rule is that buttons keep their own material in both themes while
              only panels/wells follow the theme. Hierarchy is carried by size
              and weight instead: the title is 16px Fredoka with a stroke ring
              and a drop shadow, this is 12px regular with neither. */}
          <Caption size={12} ink="primary" numberOfLines={2}>{def.desc}</Caption>
        </View>

        {/* Decorative affordance only — the whole card is already the press
            target. Passing `onPress` here made it a real nested <button>
            (invalid HTML on web) that duplicated the card's own action and
            its screen-reader announcement. With no handler, IconBtn3D renders
            as a plain medallion and the tap falls through to the card. */}
        <IconBtn3D
          icon={<Icons.chevronRight size={16} color="#FFFFFF" />}
          material={def.material}
          size={30}
          depth={3}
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
      grow={false}
      contentStyle={s.badgeContent}
    >
      <T3D variant="label" size={8} stroke={0} numberOfLines={1}>{label}</T3D>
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
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },

  // Stats strip
  statsWell:   { alignSelf: 'stretch' },
  statsRow:    { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 6 },
  stat:        { flex: 1, alignItems: 'center', gap: 2 },
  statDivider: { width: 1.5, height: 22, backgroundColor: 'rgba(255,255,255,0.12)' },

  badgeContent: { paddingHorizontal: 4, paddingVertical: 2 },

  bottomPad: { height: 24 },
});
