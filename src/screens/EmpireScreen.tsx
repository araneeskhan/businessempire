import React, { useState, useCallback, useEffect } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { DistrictScreen, DistrictStats } from '../components/town/DistrictScreen';
import { useFocusEffect } from '@react-navigation/native';
import { semantic, gold, accent, fmt } from '../theme/tokens';
import { haptics } from '../theme/haptics';
import { Icons } from '../theme/icons';
import { useGameStore } from '../store/gameStore';
import { CONTRACT_SLOTS } from '../data/contracts';
import { STOCK_CATALOG } from '../data/stocks';
import { getPropertyBaseNetPerSecond, PROPERTY_CATALOG } from '../data/properties';
import { MEGA_PROJECTS_LIST } from '../data/megaProjects';
import { COLLECTIBLES_LIST } from '../data/collectibles';
import { requestFocus, useFocusSection } from '../lib/navFocus';
import { isDirectTownEntry } from '../navigation/townNavigation';
import { useFacilityBack } from '../hooks/useFacilityBack';
import { useSkinTheme } from '../theme/skinTheme';
import {
  Panel, Well, Btn3D, Slot3D, IconBtn3D, Surface3D, Divider3D, resolveMaterial,
  T3D, Value, ValueSm, Caption, Label, Icon3D,
  inkOnDark, type MaterialName, type InkRole, type GlyphName,
} from '../components/ui3d';
import { PropertiesContent }     from './PropertiesScreen';
import { TransportationContent } from './TransportationScreen';
import { IndustryContent }       from './IndustryScreen';
import { LivingCityContent } from './LivingCityScreen';
import { MegaProjectsContent }   from './MegaProjectsScreen';
import { CollectiblesContent }   from './CollectiblesScreen';
import {
  BlackMarketContent,
  StocksContent,
  ContractsContent,
  VenturesContent,
  MergersContent,
  AuctionContent,
  HistoryContent,
} from './FinanceScreen';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { useGuidedView } from '../hooks/useGuidedView';
import { GuideViewSwitch } from '../components/GuideViewSwitch';
import { AdvancedOptions } from '../components/AdvancedOptions';
import { NextStepCard } from '../components/NextStepCard';
import { EmpireCapital } from '../components/empire/EmpireCapital';
import type { EmpireDestination } from '../data/empireCapital';
import { INDUSTRY_FACILITIES } from '../data/industry';
import { facilityStatus } from '../data/industryPlanning';


// ─── Types ────────────────────────────────────────────────────────────────────
type EmpireSection = EmpireDestination;

// ─── Logical grouping ─────────────────────────────────────────────────────────
const SECTOR_GROUPS: { label: string; sub: string; ids: EmpireSection[] }[] = [
  {
    label: 'Core Business',
    sub: 'Real assets that generate passive income',
    ids: ['city', 'properties', 'transport', 'industry', 'megaprojects'],
  },
  {
    label: 'Prestige & Luxury',
    sub: 'Ultra-wealth alternative asset vaults & VIP auctions',
    ids: ['collectibles'],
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
  { id: 'city', icon: 'empire', title: 'Living City', badge: 'Districts', desc: 'Shape districts, meet contacts and connect your supply.', material: 'teal' },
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
    id: 'industry', icon: 'gear', title: 'Heavy Industry', badge: 'Production',
    desc: 'Foundries, labs & supply chains. Process materials.',
    material: 'orange',
  },
  {
    id: 'megaprojects', icon: 'empire', title: 'Mega-Projects', badge: 'Concessions',
    desc: 'Build ports, maglevs & fusion grids. Permanent perks.',
    material: 'gold',
  },
  {
    id: 'collectibles', icon: 'trophy', title: 'Trophy Room', badge: 'Ultra-Wealth',
    desc: 'Superyachts, classic cars, fine art & private islands.',
    material: 'purple',
  },
  {
    id: 'stocks', icon: 'trending', title: 'Stock Market', badge: 'Trading',
    desc: `Trade ${STOCK_CATALOG.length} companies and collect dividends.`,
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
    desc: 'Merge 10 properties into a 2× Enterprise.',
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
  city: 'Living City',
  properties:   'Real Estate',
  transport:    'Transportation',
  industry:     'Heavy Industry',
  megaprojects: 'Mega-Projects',
  collectibles: 'Trophy Room',
  blackmarket:  'Black Market',
  stocks:       'Stocks',
  contracts:    'Contracts',
  ventures:     'Ventures',
  mergers:      'Mergers',
  auction:      'Auction House',
  history:      'History',
};

type Stat = { val: string; ink: InkRole; lbl: string };

/** Which `NotifFocus` values name a sector on THIS screen. See useFocusSection. */
const EMPIRE_FOCUS = new Set<string>([
  'city',
  'properties', 'transport', 'industry', 'megaprojects', 'collectibles', 'blackmarket', 'stocks',
  'contracts', 'ventures', 'mergers', 'auction',
]);

// ─── Main screen ─────────────────────────────────────────────────────────────
const EmpireHubView = React.memo(function EmpireHubView({
  onSelectSector,capital,onList,onCapital,onHome,
}: {
  onSelectSector: (sector: EmpireSection) => void;
  capital:boolean;onList:()=>void;onCapital:()=>void;onHome:()=>void;
}) {
  const { guided } = useGuidedView();
  const cash=useGameStore(s=>s.money.toNumber());
  const capacity=useGameStore(s=>s.getWarehouseCapacity());
  // ── Store selectors ──
  const incomePerSecond       = useGameStore(s => s.incomePerSecond);
  const transportIncomePerSec = useGameStore(s => s.transportIncomePerSec);
  const ownedProperties       = useGameStore(s => s.ownedProperties);
  const cityLife              = useGameStore(s => s.cityLife);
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
  const facilities            = useGameStore(s => s.facilities) ?? {};
  const warehouseStock        = useGameStore(s => s.warehouseStock) ?? {};
  const megaProjects          = useGameStore(s => s.megaProjects) ?? {};
  const ownedCollectibles     = useGameStore(s => s.ownedCollectibles) ?? {};
  const getCloutPerks         = useGameStore(s => s.getCloutPerks);

  const totalIPS     = incomePerSecond().toNumber();
  const transIPS     = transportIncomePerSec();
  const propIPS = React.useMemo(() => Object.values(ownedProperties ?? {}).reduce((sum, owned) => {
    const def = PROPERTY_CATALOG.find(p => p.id === owned.id);
    if (!def) return sum;
    return sum + getPropertyBaseNetPerSecond(def, owned, enterprises.includes(owned.id));
  }, 0), [ownedProperties, enterprises]);
  const totalProps   = Object.values(ownedProperties ?? {}).reduce((s, p) => s + p.count, 0);
  const totalFleets  = Object.values(ownedFleets ?? {}).reduce((s: number, e: any) => s + (e?.count ?? 0), 0);
  const portfolioVal = stockPortfolioValue();
  const totalShares  = Object.values(stockHoldings ?? {}).reduce((a: number, b: any) => a + b, 0);
  const heatInk: InkRole = heat >= 70 ? 'bad' : heat >= 40 ? 'warn' : 'good';

  const activeFacCount = Object.values(facilities ?? {}).filter((f: any) => f?.active).length;
  const totalFacCount = Object.values(facilities ?? {}).length;
  const whUsed = Object.values(warehouseStock ?? {}).reduce((a: number, b: any) => a + (Number(b) || 0), 0);
  const whCap = capacity;
  const completedProjectsCount = Object.values(megaProjects ?? {}).filter(p => p?.status === 'completed').length;
  const constructingProjectsCount = Object.values(megaProjects ?? {}).filter(p => p?.status === 'constructing').length;

  const clout = getCloutPerks ? getCloutPerks().totalClout : 0;
  const collectiblesVal = Object.values(ownedCollectibles ?? {}).reduce((sum, c: any) => sum + (c?.currentAppraisal || 0), 0);
  const collectiblesCount = Object.keys(ownedCollectibles ?? {}).length;

  // ── Per-sector live stats ──
  const sectionStats: Record<EmpireSection, Stat[]> = {
    city: [
      { val: String(Object.values(cityLife.districts).filter(d => d?.plan).length), ink: 'good', lbl: 'Masterplans' },
      { val: `${cityLife.campaign.chapter}/9`, ink: 'primary', lbl: 'Chronicle' },
    ],
    properties: [
      { val: `${fmt(propIPS)}/s`, ink: 'good',    lbl: 'Base net' },
      { val: String(totalProps),  ink: 'primary', lbl: 'Props'  },
    ],
    transport: [
      { val: `${fmt(transIPS)}/s`, ink: 'good',    lbl: 'Income' },
      { val: String(totalFleets),  ink: 'primary', lbl: 'Fleet'  },
    ],
    industry: [
      { val: `${activeFacCount}/${totalFacCount}`, ink: activeFacCount > 0 ? 'good' : 'primary', lbl: 'Active' },
      { val: `${whUsed}/${whCap}`, ink: whUsed >= whCap ? 'warn' : 'primary', lbl: 'Storage' },
    ],
    megaprojects: [
      { val: `${completedProjectsCount}/${MEGA_PROJECTS_LIST.length}`, ink: completedProjectsCount > 0 ? 'good' : 'primary', lbl: 'Secured' },
      { val: String(constructingProjectsCount), ink: constructingProjectsCount > 0 ? 'money' : 'muted', lbl: 'Underway' },
    ],
    collectibles: [
      { val: fmt(collectiblesVal), ink: 'good', lbl: 'Vault' },
      { val: `${collectiblesCount}/${COLLECTIBLES_LIST.length}`, ink: 'primary', lbl: 'Owned' },
      { val: `${clout} Clout`, ink: 'money', lbl: 'Prestige' },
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

  if(capital)return <EmpireCapital destinations={SECTORS} stats={sectionStats} income={totalIPS} cash={cash} propertyCount={totalProps} projectCount={constructingProjectsCount+activeContracts.length+activeVentures.length} onEnter={onSelectSector} onList={onList} onHome={onHome}
    working={{industry:INDUSTRY_FACILITIES.some(def=>facilityStatus(def,facilities[def.id],warehouseStock,whCap,whUsed)==='running'),transport:totalFleets>0,megaprojects:constructingProjectsCount>0}}/>;
  // ── Landing ────────────────────────────────────────────────────────────────
  return (
    <DistrictScreen district="Empire" eyebrow="Business Empire" title="Your Empire">

      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <Btn3D label="Empire Capital" material="teal" onPress={onCapital}/>
        <GuideViewSwitch />
        {guided && <NextStepCard onExplore={() => onSelectSector('contracts')} />}

        {/* ══ HERO — total income ══════════════════════════════════════════ */}
        <View style={{paddingHorizontal:6,paddingVertical:8}}>
          <View style={s.heroLabelRow}>
            <Slot3D size={30} material="gold" icon={<Icons.money size={15} color="#FFFFFF" />} />
            <Label localize>Total Empire Income</Label>
          </View>

          <View style={s.heroValueRow}>
            <T3D variant="hero" size={32} ink="money" numberOfLines={1} adjustsFontSizeToFit>
              {fmt(totalIPS)}
            </T3D>
            <T3D localize variant="value" size={15} ink="money">/sec</T3D>
          </View>

          <DistrictStats items={[{value:`${fmt(propIPS)}/s`,label:'Property base net'},{value:`${fmt(transIPS)}/s`,label:'Transport'}]} />
        </View>

        {/* ══ Grouped sectors ══════════════════════════════════════════════ */}
        {guided && <View style={s.sectorList}>
          {SECTORS.filter(def => ['properties', ...(totalProps > 0 ? ['contracts', 'city'] : []), 'history'].includes(def.id)).map(def => (
            <SectorCard key={def.id} def={def} stats={sectionStats[def.id]} onPress={() => onSelectSector(def.id)} />
          ))}
        </View>}
        <AdvancedOptions key={guided ? 'guided' : 'full'} title="Explore more businesses" summary="Transport, factories, investments and more" initiallyOpen={!guided}>
        {SECTOR_GROUPS.map(group => (
          <View key={group.label} style={s.group}>
            <View style={s.groupHead}>
              <T3D localize variant="heading" size={15}>{group.label}</T3D>
              <Caption localize size={12}>{group.sub}</Caption>
            </View>

            <View style={s.sectorList}>
              {SECTORS.filter(def => group.ids.includes(def.id) && (!guided || !['properties', ...(totalProps > 0 ? ['contracts', 'city'] : []), 'history'].includes(def.id))).map(def => (
                <SectorCard
                  key={def.id}
                  def={def}
                  stats={sectionStats[def.id] ?? []}
                  onPress={() => onSelectSector(def.id)}
                />
              ))}
            </View>
          </View>
        ))}
        </AdvancedOptions>

        <View style={s.bottomPad} />
      </ScrollView>
    </DistrictScreen>
  );
});

export default function EmpireScreen({ navigation, route }: { navigation?: { setParams: (params: object) => void; navigate: (name: string, params?: object) => void }; route?: { params?: { townEntry?: string; challengeEntry?: string; challengeFromTown?: boolean } } } = {}) {
  const [active, setActive] = useState<EmpireSection | null>(null);
  const [cityEntry,setCityEntry]=useState<'people'|undefined>(undefined);
  const [capital,setCapital]=useState(true);
  const tutorialStep = useGameStore(s => s.tutorialStep);
  const immersiveProperties = active === 'properties';
  const immersiveTransport = active === 'transport';
  const immersiveIndustry = active === 'industry';
  const immersiveCity = active === 'city';
  const immersive = immersiveProperties || immersiveTransport || immersiveIndustry || immersiveCity;
  const immersiveCapital=active===null&&capital;
  const goBack = () => {
    if (active && route?.params?.challengeEntry === active) {
      requestFocus({ tab: 'Portfolio', focus: 'challenges' });
      navigation?.navigate('Portfolio', { townEntry: route.params.challengeFromTown ? 'challenges' : undefined });
      return;
    }
    if (active !== null && isDirectTownEntry(active, route?.params?.townEntry)) navigation?.navigate('Dashboard', {view:'town'});
    else setActive(null);
  };
  // Living City manages its own nested Android Back stack.
  useFacilityBack(active !== null && active !== 'city', goBack);
  useEffect(()=>{if(active!=='city')setCityEntry(undefined);},[active]);
  useEffect(() => { navigation?.setParams({ immersiveProperties, immersiveTransport, immersiveIndustry,immersiveCapital,immersiveCity }); }, [immersiveProperties, immersiveTransport, immersiveIndustry,immersiveCapital,immersiveCity, navigation]);
  useEffect(() => { if (tutorialStep === 2) setActive('properties'); }, [tutorialStep]);

  useFocusEffect(useCallback(() => {
    return () => { setActive(null); navigation?.setParams({townEntry:undefined,challengeEntry:undefined,challengeFromTown:undefined}); };
  }, [navigation]));

  // A notification that says "3 contracts at risk" now lands ON Contracts
  // rather than on the sector grid. `EMPIRE_FOCUS` is a runtime guard because
  // `NotifFocus` spans every tab: the values that are not sectors here belong
  // to Portfolio or Legal and must be ignored, not cast.
  useFocusSection('Empire', f => {
    if(f==='city_people'){setCityEntry('people');setActive('city');}
    else if (EMPIRE_FOCUS.has(f)){setCityEntry(undefined);setActive(f as EmpireSection);}
  }, () => {setActive(null);setCapital(true);});

  // ── Drill-down view ────────────────────────────────────────────────────────
  if (active !== null) {
    return (
      <DistrictScreen district="Empire" compact hideHeader={immersive} fullBleed={immersive} title={SECTION_LABELS[active]} onBack={goBack}>
        <View style={s.flex1}>
          {active === 'city' && <LivingCityContent onOpen={setActive} initialTab={cityEntry} onDirectBack={route?.params?.townEntry==='city_people'?()=>navigation?.navigate('Dashboard',{view:'town'}):undefined}/>}
          {active === 'properties'   && <PropertiesContent onBack={immersiveProperties ? goBack : undefined} onHome={() => navigation?.navigate('Dashboard', { view: 'town' })} />}
          {active === 'transport'    && <TransportationContent onBack={goBack} onHome={()=>navigation?.navigate('Dashboard',{view:'town'})}/>}
          {active === 'industry'     && <IndustryContent onBack={goBack} onHome={()=>navigation?.navigate('Dashboard',{view:'town'})}/>}
          {active === 'megaprojects' && <MegaProjectsContent onOpenIndustry={() => setActive('industry')} />}
          {active === 'collectibles' && <CollectiblesContent />}
          {active === 'blackmarket'  && <BlackMarketContent />}
          {active === 'stocks'      && <StocksContent />}
          {active === 'contracts'   && <ContractsContent />}
          {active === 'ventures'    && <VenturesContent />}
          {active === 'mergers'     && <MergersContent />}
          {active === 'auction'     && <AuctionContent />}
          {active === 'history'     && <HistoryContent />}
        </View>
      </DistrictScreen>
    );
  }

  const hub=<EmpireHubView onSelectSector={section=>{navigation?.setParams({townEntry:undefined});setActive(section);}} capital={capital} onList={()=>setCapital(false)} onCapital={()=>setCapital(true)} onHome={()=>navigation?.navigate('Dashboard',{view:'town'})}/>;
  return hub;
}

// ─── Sector card ──────────────────────────────────────────────────────────────

const SectorCard = React.memo(function SectorCard({ def, stats, onPress }: { def: SectorDef; stats: Stat[]; onPress: () => void }) {
  const theme = useSkinTheme();
  return (
    // `block` turns Btn3D into a pressable card — same press physics, arbitrary
    // content, no separate hover/scale wrapper needed.
    <Btn3D material={theme.panel} size="md" block fullWidth onPress={onPress} contentStyle={s.cardContent}>
      <View style={s.cardTop}>
        <Slot3D
          size={50}
          material={def.material}
          icon={<Icon3D name={def.icon} size={28} material={resolveMaterial(def.material).tone === 'light' ? 'steel' : 'paper'} flat />}
        />

        <View style={s.cardBody}>
          <View style={s.cardTitleRow}>
            <Value localize size={16} numberOfLines={2} containerStyle={s.shrink}>{def.title}</Value>
            <Badge material={def.material} label={def.badge} />
          </View>
          <Caption localize size={12} ink="primary" numberOfLines={2}>{def.desc}</Caption>
        </View>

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
              {i > 0 && <Divider3D height={22} />}
              <View style={s.stat}>
                <ValueSm size={14} ink={st.ink} numberOfLines={1} adjustsFontSizeToFit>{st.val}</ValueSm>
                <Label localize size={9} align="center" numberOfLines={1}>{st.lbl}</Label>
              </View>
            </React.Fragment>
          ))}
        </Well>
      )}
    </Btn3D>
  );
});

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
      <T3D localize variant="label" size={8} stroke={0} numberOfLines={1}>{label}</T3D>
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

  badgeContent: { paddingHorizontal: 4, paddingVertical: 2 },

  bottomPad: { height: 24 },
});
