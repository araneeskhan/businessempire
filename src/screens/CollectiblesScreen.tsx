import React, { memo, useState, useCallback, useMemo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import {
  COLLECTIBLES_LIST,
  COLLECTIBLES_CATALOG,
  BROKERAGE_BUY_PREMIUM,
  LIQUIDATION_DISCOUNT,
  type CollectibleDef,
  type CollectibleCategory,
  type VipAuctionLot,
} from '../data/collectibles';
import { fmt, fmtTime } from '../theme/tokens';
import { useToast } from '../components/ui';
import {
  Panel, Well, Btn3D, Slot3D, Bar3D, Icon3D, Surface3D, Tabs3D, Header3D,
  T3D, Value, ValueSm, Caption, Label,
  type MaterialName,
} from '../components/ui3d';

function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

const VipAuctionCountdown = memo(function VipAuctionCountdown({ endsAt }: { endsAt: number }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, endsAt - now);
  return (
    <ValueSm size={13} ink={remaining < 30_000 ? 'bad' : 'primary'}>
      {fmtTime(remaining)}
    </ValueSm>
  );
});

interface CollectibleCardProps {
  def: CollectibleDef;
  ownedData?: {
    acquiredAt: number;
    purchasePrice: number;
    currentAppraisal: number;
    condition: number;
  };
  isActiveAuctionLot: boolean;
  canAffordBrokerage: boolean;
  onBuyDirect: (id: string) => void;
  onLiquidate: (id: string) => void;
  onJumpToAuction: () => void;
}

const CollectibleCard = memo(function CollectibleCard({
  def,
  ownedData,
  isActiveAuctionLot,
  canAffordBrokerage,
  onBuyDirect,
  onLiquidate,
  onJumpToAuction,
}: CollectibleCardProps) {
  const isOwned = !!ownedData;
  const brokeragePrice = Math.floor(def.baseCost * BROKERAGE_BUY_PREMIUM);
  const liquidationPayout = ownedData ? Math.floor(ownedData.currentAppraisal * LIQUIDATION_DISCOUNT) : 0;
  const gainLoss = ownedData ? ownedData.currentAppraisal - ownedData.purchasePrice : 0;

  return (
    <Panel padding={12} headerTone={def.material} elevation="md">
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D
            size={48}
            material={def.material}
            icon={<Icon3D name={def.glyph} size={24} material={def.material} />}
          />
          <View style={s.shrink}>
            <View style={s.row}>
              <ValueSm size={14}>{def.name}</ValueSm>
              <Chip
                label={isOwned ? 'OWNED' : def.flagOrYear}
                material={isOwned ? 'green' : def.material}
              />
            </View>
            <Caption size={11}>{def.categoryLabel} · Provenance Certified</Caption>
          </View>
        </View>
      </View>

      <Caption size={11} style={s.mt6} numberOfLines={2}>
        {def.desc}
      </Caption>

      {/* Provenance Banner */}
      <Well style={s.mt8} contentStyle={s.provenanceWellContent}>
        <View style={s.row}>
          <Slot3D size={24} material="gold" icon={<Icon3D name="sparkle" size={12} material="gold" flat />} />
          <Caption size={10} numberOfLines={2} containerStyle={s.shrink}>
            {def.provenance}
          </Caption>
        </View>
      </Well>

      {/* Financial KPIs */}
      <View style={s.mt8}>
        <View style={s.rowBetween}>
          <Caption size={11}>Appraised Value:</Caption>
          <ValueSm size={12} ink="good">
            {fmt(isOwned ? ownedData.currentAppraisal : def.baseCost)}
            {isOwned && gainLoss !== 0 && (
              <Caption size={10} ink={gainLoss > 0 ? 'good' : 'bad'}>
                {' '}({gainLoss > 0 ? '+' : ''}{fmt(gainLoss)})
              </Caption>
            )}
          </ValueSm>
        </View>
        <View style={[s.rowBetween, s.mt2]}>
          <Caption size={11}>Security & Vault Upkeep:</Caption>
          <ValueSm size={12} ink="bad">-{fmt(def.hourlyUpkeep)}/hr</ValueSm>
        </View>
        <View style={[s.rowBetween, s.mt2]}>
          <Caption size={11}>Prestige Clout Granted:</Caption>
          <ValueSm size={12} ink="money">+{def.clout} Clout</ValueSm>
        </View>
      </View>

      {/* Actions */}
      <View style={s.mt10}>
        {isOwned ? (
          <Btn3D
            label="Liquidate to Private Brokerage"
            sublabel={`Payout: ${fmt(liquidationPayout)}`}
            material="slate"
            size="sm"
            fullWidth
            haptic="tap"
            onPress={() => onLiquidate(def.id)}
          />
        ) : isActiveAuctionLot ? (
          <Btn3D
            label="Active VIP Auction Lot"
            sublabel="Compete with NPC Oligarchs"
            material="gold"
            size="md"
            fullWidth
            glow
            haptic="success"
            onPress={onJumpToAuction}
          />
        ) : (
          <Btn3D
            label="Acquire via Private Brokerage"
            sublabel={canAffordBrokerage ? fmt(brokeragePrice) : `Need ${fmt(brokeragePrice)}`}
            material={def.material}
            size="md"
            fullWidth
            muted={!canAffordBrokerage}
            disabled={!canAffordBrokerage}
            haptic="success"
            onPress={() => onBuyDirect(def.id)}
          />
        )}
      </View>
    </Panel>
  );
});

export const CollectiblesContent = memo(function CollectiblesContent() {
  const ownedCollectibles = useGameStore(s => s.ownedCollectibles || {});
  const activeVipAuction = useGameStore(s => s.activeVipAuction);
  const money = useGameStore(s => s.money);
  const buyCollectibleDirect = useGameStore(s => s.buyCollectibleDirect);
  const sellCollectible = useGameStore(s => s.sellCollectible);
  const startVipAuction = useGameStore(s => s.startVipAuction);
  const placeVipBid = useGameStore(s => s.placeVipBid);
  const getCloutPerks = useGameStore(s => s.getCloutPerks);

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const toast = useToast();

  const cloutInfo = useMemo(() => {
    return getCloutPerks ? getCloutPerks() : {
      totalClout: 0,
      tier: { minClout: 0, label: 'High Net Worth', pacDonationDiscountPct: 0, takeoverDiscountPct: 0, badgeMaterial: 'slate' as MaterialName },
      pacDonationDiscountPct: 0,
      takeoverDiscountPct: 0,
    };
  }, [getCloutPerks, ownedCollectibles]);

  // Aggregate stats
  const { totalAppraisal, totalUpkeep, ownedCount } = useMemo(() => {
    let appraisal = 0;
    let upkeep = 0;
    let count = 0;

    for (const [id, item] of Object.entries(ownedCollectibles)) {
      const def = COLLECTIBLES_CATALOG[id];
      if (def) {
        appraisal += item.currentAppraisal;
        upkeep += def.hourlyUpkeep;
        count++;
      }
    }

    return {
      totalAppraisal: appraisal,
      totalUpkeep: upkeep,
      ownedCount: count,
    };
  }, [ownedCollectibles]);

  // Handle direct buy
  const handleBuyDirect = useCallback((id: string) => {
    const res = buyCollectibleDirect(id);
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'Trophy Acquired',
        subtitle: `${COLLECTIBLES_CATALOG[id]?.name} added to your private vault.`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Acquisition Failed',
        subtitle: res.reason,
      });
    }
  }, [buyCollectibleDirect, toast]);

  // Handle liquidation
  const handleLiquidate = useCallback((id: string) => {
    const res = sellCollectible(id);
    if (res.success) {
      toast.show({
        variant: 'info',
        title: 'Asset Liquidated',
        subtitle: `Received ${fmt(res.payout)} in proceeds.`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Liquidation Failed',
        subtitle: res.reason,
      });
    }
  }, [sellCollectible, toast]);

  // Handle VIP bidding
  const handleBid = useCallback((multiplier: number) => {
    if (!activeVipAuction) return;
    const bidAmt = Math.floor(activeVipAuction.currentBid * multiplier);
    const res = placeVipBid(bidAmt);
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'VIP Bid Placed',
        subtitle: `Offered ${fmt(bidAmt)} · You are currently the lead bidder!`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Bid Rejected',
        subtitle: res.reason,
      });
    }
  }, [activeVipAuction, placeVipBid, toast]);

  // Filtered items
  const filteredList = useMemo(() => {
    if (categoryFilter === 'all') return COLLECTIBLES_LIST;
    return COLLECTIBLES_LIST.filter(c => c.category === categoryFilter);
  }, [categoryFilter]);

  const activeAuctionDef = activeVipAuction ? COLLECTIBLES_CATALOG[activeVipAuction.collectibleId] : null;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {/* ── Trophy Room Hero Overview ── */}
      <Panel padding={14} elevation="lg" headerTone="purple">
        <View style={s.rowBetween}>
          <View style={s.row}>
            <Slot3D size={42} material="purple" icon={<Icon3D name="trophy" size={22} material="purple" />} />
            <View style={s.shrink}>
              <T3D variant="heading" size={15}>Alternative Asset Vaults</T3D>
              <Caption size={11}>Trophy collectibles & sovereign prestige reserves</Caption>
            </View>
          </View>
          <Chip label={cloutInfo.tier.label} material={cloutInfo.tier.badgeMaterial} />
        </View>

        {/* Financial KPI Tiles */}
        <View style={s.tileRow}>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={15} ink="good" numberOfLines={1} adjustsFontSizeToFit>{fmt(totalAppraisal)}</Value>
            <Label size={9} align="center">Appraised Vault</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={15} ink="bad" numberOfLines={1} adjustsFontSizeToFit>-{fmt(totalUpkeep)}/hr</Value>
            <Label size={9} align="center">Hourly Upkeep</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit>{cloutInfo.totalClout}</Value>
            <Label size={9} align="center">Prestige Clout</Label>
          </Well>
        </View>

        {/* Clout Operational Perks Well */}
        <Well style={s.mt10} contentStyle={s.cloutWellContent}>
          <View style={s.rowBetween}>
            <View style={s.row}>
              <Slot3D size={28} material="gold" icon={<Icon3D name="crown" size={16} material="gold" flat />} />
              <View style={s.shrink}>
                <ValueSm size={12}>Clout Perks ({cloutInfo.tier.label})</ValueSm>
                <Caption size={10}>
                  {cloutInfo.pacDonationDiscountPct > 0
                    ? `-${(cloutInfo.pacDonationDiscountPct * 100).toFixed(0)}% PAC campaign donations · -${(cloutInfo.takeoverDiscountPct * 100).toFixed(0)}% Boardroom takeover float`
                    : 'Acquire trophies to unlock discounts on PAC donations and board takeovers.'}
                </Caption>
              </View>
            </View>
          </View>
        </Well>
      </Panel>

      {/* ── Active VIP Private Auction Banner ── */}
      {activeVipAuction && activeAuctionDef && (
        <Panel padding={14} elevation="lg" headerTone="gold">
          <View style={s.rowBetween}>
            <View style={s.row}>
              <Slot3D size={40} material="gold" icon={<Icon3D name="trophy" size={20} material="gold" />} />
              <View style={s.shrink}>
                <View style={s.row}>
                  <T3D variant="heading" size={14}>VIP Private Auction Live</T3D>
                  <Chip label="HIGH STAKES" material="red" />
                </View>
                <Caption size={11}>{activeAuctionDef.name}</Caption>
              </View>
            </View>
            <View style={s.alignEnd}>
              <VipAuctionCountdown endsAt={activeVipAuction.endsAt} />
              <Label size={8}>AUCTION CLOCK</Label>
            </View>
          </View>

          {/* Current Leading Bid */}
          <Well style={s.mt8} contentStyle={s.leaderWellContent}>
            <View style={s.rowBetween}>
              <View style={s.shrink}>
                <Label size={9}>CURRENT HIGH BID</Label>
                <Value size={18} ink={activeVipAuction.bidLeader === 'player' ? 'good' : 'money'}>
                  {fmt(activeVipAuction.currentBid)}
                </Value>
              </View>
              <View style={s.alignEnd}>
                <Chip
                  label={activeVipAuction.bidLeader === 'player' ? 'YOU ARE LEADING' : 'OUTBID'}
                  material={activeVipAuction.bidLeader === 'player' ? 'green' : 'red'}
                />
                <Caption size={10} style={s.mt2}>Leader: {activeVipAuction.leadBidderName}</Caption>
              </View>
            </View>
          </Well>

          {/* Quick Bid Actions */}
          <View style={s.bidRow}>
            <Btn3D
              label="+5%"
              sublabel={fmt(Math.floor(activeVipAuction.currentBid * 1.05))}
              material="gold"
              size="sm"
              style={s.flex1}
              haptic="tap"
              disabled={money.lt(activeVipAuction.currentBid * 1.05)}
              onPress={() => handleBid(1.05)}
            />
            <Btn3D
              label="+10%"
              sublabel={fmt(Math.floor(activeVipAuction.currentBid * 1.10))}
              material="gold"
              size="sm"
              style={s.flex1}
              haptic="tap"
              disabled={money.lt(activeVipAuction.currentBid * 1.10)}
              onPress={() => handleBid(1.10)}
            />
            <Btn3D
              label="+25%"
              sublabel={fmt(Math.floor(activeVipAuction.currentBid * 1.25))}
              material="gold"
              size="sm"
              style={s.flex1}
              haptic="heavy"
              disabled={money.lt(activeVipAuction.currentBid * 1.25)}
              onPress={() => handleBid(1.25)}
            />
          </View>
        </Panel>
      )}

      {/* ── Category Filters ── */}
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'all', label: 'All', glyph: 'trophy' as const },
            { key: 'superyacht', label: 'Yachts', glyph: 'ship' as const },
            { key: 'classic_car', label: 'Cars', glyph: 'car' as const },
            { key: 'fine_art', label: 'Art', glyph: 'sparkle' as const },
            { key: 'estate', label: 'Estates', glyph: 'property' as const },
            { key: 'island', label: 'Islands', glyph: 'globe' as const },
          ]}
          active={categoryFilter}
          onChange={setCategoryFilter}
          material="purple"
          scrollable
        />
      </View>

      {/* ── Collectibles Roster ── */}
      <View style={s.sectionHeader}>
        <T3D variant="heading" size={14}>
          {categoryFilter === 'all' ? 'All Legendary Collectibles' : `Luxury ${categoryFilter.toUpperCase()}`} ({filteredList.length})
        </T3D>
        <Caption size={11}>
          Acquire rare assets via private brokerages or VIP auctions to anchor ultra-wealth
        </Caption>
      </View>

      {filteredList.map(def => {
        const owned = ownedCollectibles[def.id];
        const canAfford = money.gte(Math.floor(def.baseCost * BROKERAGE_BUY_PREMIUM));
        const isAuctionLot = activeVipAuction?.collectibleId === def.id;

        return (
          <CollectibleCard
            key={def.id}
            def={def}
            ownedData={owned}
            isActiveAuctionLot={isAuctionLot}
            canAffordBrokerage={canAfford}
            onBuyDirect={handleBuyDirect}
            onLiquidate={handleLiquidate}
            onJumpToAuction={() => {}}
          />
        );
      })}

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

export const CollectiblesScreen = memo(function CollectiblesScreen({ onBack }: { onBack?: () => void }) {
  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D title="Trophy Room" onBack={onBack} />
      <CollectiblesContent />
    </SafeAreaView>
  );
});

const s = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },
  flex1: { flex: 1 },
  shrink: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  alignEnd: { alignItems: 'flex-end', gap: 1 },
  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt10: { marginTop: 10 },
  tileRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  cell: { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, gap: 2 },
  provenanceWellContent: { padding: 8, gap: 6 },
  cloutWellContent: { padding: 8 },
  leaderWellContent: { padding: 10 },
  bidRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  tabsWrap: { marginTop: 4 },
  sectionHeader: { marginTop: 6, marginLeft: 4, gap: 2 },
  bottomPad: { height: 28 },
});
