import React, { memo, useCallback } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import {
  CAMPAIGN_DONATION_TIERS,
  LEGISLATIVE_BILLS,
  PAC_WAIVERS,
  type CandidateDef,
  type PoliticalFaction,
} from '../data/politics';
import { fmt, fmtTime } from '../theme/tokens';
import { useToast } from './ui';
import {
  Panel, Well, Btn3D, Slot3D, Bar3D, Icon3D, Surface3D,
  T3D, Value, ValueSm, Caption, Label,
  type MaterialName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../i18n/LocalizedText";



function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D localize variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

const ElectionCountdown = memo(function ElectionCountdown({ endsAt }: { endsAt: number }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, endsAt - now);
  return (
    <ValueSm size={13} ink={remaining < 60_000 ? 'bad' : 'primary'}>
      {fmtTime(remaining)}
    </ValueSm>
  );
});

const BillCountdown = memo(function BillCountdown({ expiresAt }: { expiresAt: number }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, expiresAt - now);
  return (
    <Caption localize size={11} ink={remaining < 300_000 ? 'warn' : 'good'}><GameLocalizedMessage2 message={"Expires in {{v1}}"} values={{v1: (fmtTime(remaining))}} /></Caption>
  );
});

interface CandidateCardProps {
  candidate: CandidateDef;
  donations: number;
  pollingPct: number;
  onDonate: (candidateId: string, amount: number) => void;
  canAffordTier: (amount: number) => boolean;
}

const CandidateCard = memo(function CandidateCard({
  candidate,
  donations,
  pollingPct,
  onDonate,
  canAffordTier,
}: CandidateCardProps) {
  const bill = LEGISLATIVE_BILLS[candidate.promisedBillId];

  return (
    <Panel padding={12} headerTone={candidate.material}>
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D
            size={46}
            material={candidate.material}
            icon={<Icon3D name={candidate.glyph} size={24} material={candidate.material} />}
          />
          <View style={s.shrink}>
            <View style={s.row}>
              <ValueSm localize size={15}>{candidate.name}</ValueSm>
              <Chip label={candidate.title} material={candidate.material} />
            </View>
            <Caption localize size={11}>{candidate.party}</Caption>
          </View>
        </View>
        <View style={s.alignEnd}>
          <Value size={17} ink={pollingPct >= 50 ? 'good' : 'primary'}>{pollingPct.toFixed(0)}%</Value>
          <Label localize size={8}>POLLING</Label>
        </View>
      </View>

      <Caption localize size={11} style={s.mt6} numberOfLines={2}>
        {candidate.platform}
      </Caption>

      {/* Promised Bill */}
      {bill && (
        <Well style={s.mt8} contentStyle={s.billWellContent}>
          <View style={s.row}>
            <Slot3D size={26} material={bill.material} icon={<Icon3D name={bill.glyph} size={14} material={bill.material} flat />} />
            <View style={s.shrink}>
              <ValueSm localize size={12}>{bill.title}</ValueSm>
              <Caption localize size={10}>{bill.desc}</Caption>
            </View>
          </View>
        </Well>
      )}

      {/* Player Contributions */}
      <View style={[s.rowBetween, s.mt8]}>
        <Caption localize size={11}>Your PAC Funding:</Caption>
        <ValueSm size={12} ink="money">{fmt(donations)}</ValueSm>
      </View>

      {/* Donation Tiers */}
      <View style={s.donationRow}>
        {CAMPAIGN_DONATION_TIERS.map(tier => {
          const afford = canAffordTier(tier.amount);
          return (
            <Btn3D
              key={tier.tier}
              label={tier.label}
              sublabel={`+${tier.pollingBonus}% bias`}
              material={candidate.material}
              size="sm"
              style={s.flex1}
              muted={!afford}
              disabled={!afford}
              haptic="tap"
              onPress={() => onDonate(candidate.id, tier.amount)}
            />
          );
        })}
      </View>
    </Panel>
  );
});

const WaiverSection = memo(function WaiverSection() {
  const politicalCapital = useGameStore(s => s.politicalCapital || 0);
  const exposure = useGameStore(s => s.exposure || 0);
  const activeWaivers = useGameStore(s => s.activeWaivers || []);
  const ownedWaivers = useGameStore(s => s.ownedWaivers || []);
  const scandalCooldownEnd = useGameStore(s => s.scandalCooldownEnd);
  const politicalFaction = useGameStore(s => s.politicalFaction);
  
  const unlockWaiver = useGameStore(s => s.unlockWaiver);
  const toggleWaiver = useGameStore(s => s.toggleWaiver);
  const setPoliticalFaction = useGameStore(s => s.setPoliticalFaction);
  
  const toast = useToast();
  
  const now = useScreenNow(1000);
  const inScandal = scandalCooldownEnd && scandalCooldownEnd > now;

  return (
    <Panel padding={14} elevation="lg" headerTone="purple" style={{ marginBottom: 16 }}>
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D size={38} material="purple" icon={<Icon3D name="key" size={20} material="purple" />} />
          <View style={s.shrink}>
            <T3D localize variant="heading" size={15}>Regulatory Waivers</T3D>
            <Caption localize size={11}>PAC lobbying & institutional leverage</Caption>
          </View>
        </View>
        <View style={s.alignEnd}>
          <Value size={15} ink="money">{Math.floor(politicalCapital).toLocaleString()}</Value>
          <Label localize size={8}>POLITICAL CAP</Label>
        </View>
      </View>

      {inScandal ? (
        <View style={[s.mt10, { alignItems: 'center', padding: 8, backgroundColor: 'rgba(239,68,68,0.1)', borderRadius: 8 }]}>
          <Label localize ink="bad">SCANDAL EXPOSÉ ACTIVE</Label>
          <ValueSm ink="bad">{fmtTime(scandalCooldownEnd - now)}</ValueSm>
        </View>
      ) : (
        <View style={s.mt10}>
          <View style={s.rowBetween}>
            <Label localize size={9}>EXPOSURE METER</Label>
            <ValueSm size={11} ink={exposure > 80 ? 'bad' : exposure > 40 ? 'warn' : 'good'}>{exposure.toFixed(1)} / 100</ValueSm>
          </View>
          <Bar3D value={exposure / 100} height={10} style={s.mt4} material={exposure > 80 ? 'red' : exposure > 40 ? 'gold' : 'green'} />
        </View>
      )}

      <View style={[s.row, s.mt10]}>
        <Btn3D
          label="Reform Bloc" sublabel="Ally" material="green" fullWidth size="sm" style={s.flex1}
          muted={politicalFaction === 'establishment'} glow={politicalFaction === 'reform'}
          onPress={() => setPoliticalFaction('reform')}
        />
        <View style={{ width: 8 }} />
        <Btn3D
          label="Establishment" sublabel="Ally" material="slate" fullWidth size="sm" style={s.flex1}
          muted={politicalFaction === 'reform'} glow={politicalFaction === 'establishment'}
          onPress={() => setPoliticalFaction('establishment')}
        />
      </View>

      <View style={s.mt10}>
        {PAC_WAIVERS.map(w => {
          const isOwned = ownedWaivers.includes(w.id);
          const isActive = activeWaivers.includes(w.id);
          const wrongFaction = w.faction !== 'neutral' && politicalFaction !== null && politicalFaction !== w.faction;
          return (
            <Well key={w.id} style={s.mt8} contentStyle={{ padding: 10 }}>
              <View style={s.rowBetween}>
                <View style={s.shrink}>
                  <ValueSm localize size={13}>{w.title}</ValueSm>
                  <Caption localize size={10}>{w.desc}</Caption>
                  <Label localize size={8} ink={w.faction === 'reform' ? 'good' : w.faction === 'establishment' ? 'primary' : 'muted'}><GameLocalizedMessage2 message={"{{v1}} BLOC"} values={{v1: (w.faction.toUpperCase())}} /></Label>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Caption localize size={10} ink="bad"><GameLocalizedMessage2 message={"-{{v1}}/hr Cap"} values={{v1: (w.upkeepCap)}} /></Caption>
                  {!isOwned ? (
                    <Btn3D label={`Buy ${fmt(w.unlockCost)}`} material="gold" size="sm" disabled={wrongFaction} muted={wrongFaction} onPress={() => {
                      const ok = unlockWaiver(w.id);
                      if (ok) toast.show({ variant: 'success', title: 'Waiver Purchased', subtitle: `${w.title} unlocked` });
                      else toast.show({ variant: 'error', title: 'Cannot Buy', subtitle: 'Not enough cash or wrong faction' });
                    }} />
                  ) : (
                    <Btn3D label={isActive ? 'Active' : 'Enable'} material={isActive ? 'blue' : 'slate'} size="sm" disabled={inScandal || wrongFaction || (!isActive && politicalCapital <= 0)} muted={wrongFaction} glow={isActive} onPress={() => toggleWaiver(w.id)} />
                  )}
                </View>
              </View>
            </Well>
          );
        })}
      </View>
    </Panel>
  );
});

export const PoliticsTab = memo(function PoliticsTab() {
  const activeElection = useGameStore(s => s.activeElection);
  const enactedBills = useGameStore(s => s.enactedBills || []);
  const lastElectionResult = useGameStore(s => s.lastElectionResult);
  const donateToCandidate = useGameStore(s => s.donateToCandidate);
  const money = useGameStore(s => s.money);
  
  const politicalCapital = useGameStore(s => s.politicalCapital || 0);
  const exposure = useGameStore(s => s.exposure || 0);
  const activeWaivers = useGameStore(s => s.activeWaivers || []);
  const ownedWaivers = useGameStore(s => s.ownedWaivers || []);
  const scandalCooldownEnd = useGameStore(s => s.scandalCooldownEnd);
  const politicalFaction = useGameStore(s => s.politicalFaction);
  
  const unlockWaiver = useGameStore(s => s.unlockWaiver);
  const toggleWaiver = useGameStore(s => s.toggleWaiver);
  const setPoliticalFaction = useGameStore(s => s.setPoliticalFaction);
  
  const toast = useToast();

  const getCloutPerks = useGameStore(s => s.getCloutPerks);
  const cloutPerks = getCloutPerks ? getCloutPerks() : { pacDonationDiscountPct: 0, takeoverDiscountPct: 0 };

  const handleDonate = useCallback((candidateId: string, amount: number) => {
    const discount = cloutPerks.pacDonationDiscountPct || 0;
    const actualCost = Math.max(1, Math.floor(amount * (1 - discount)));
    const ok = donateToCandidate(candidateId, amount);
    if (ok) {
      toast.show({
        variant: 'success',
        title: 'Campaign Contribution Sent',
        subtitle: discount > 0
          ? `Transferred ${fmt(actualCost)} (${(discount * 100).toFixed(0)}% Clout Discount) · Credited ${fmt(amount)}`
          : `Transferred ${fmt(amount)} to campaign committee`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Contribution Failed',
        subtitle: 'Insufficient corporate cash reserves',
      });
    }
  }, [donateToCandidate, cloutPerks.pacDonationDiscountPct, toast]);

  const canAffordTier = useCallback((amount: number) => {
    const cost = Math.max(1, Math.floor(amount * (1 - (cloutPerks.pacDonationDiscountPct || 0))));
    return money.gte(cost);
  }, [money, cloutPerks.pacDonationDiscountPct]);

  if (!activeElection) {
    return null;
  }

  const donA = activeElection.playerDonationsA || 0;
  const donB = activeElection.playerDonationsB || 0;
  let probA = 0.5;
  if (donA > 0 || donB > 0) {
    const total = donA + donB;
    probA = 0.5 + (donA / total - 0.5) * 0.7;
  }
  const pollPctA = Math.max(15, Math.min(85, probA * 100));
  const pollPctB = 100 - pollPctA;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <WaiverSection />
      {/* 🏛️ Active Election Header 🏛️ */}
      <Panel padding={14} elevation="lg" headerTone="blue">
        <View style={s.rowBetween}>
          <View style={s.row}>
            <Slot3D size={38} material="blue" icon={<Icon3D name="shield" size={20} material="blue" />} />
            <View style={s.shrink}>
              <T3D localize variant="heading" size={15}>General Election Cycle</T3D>
              <Caption localize size={11}>Campaign bankrolling & legislative lobbying</Caption>
            </View>
          </View>
          <View style={s.alignEnd}>
            <ElectionCountdown endsAt={activeElection.endsAt} />
            <Label localize size={8}>VOTE DEADLINE</Label>
          </View>
        </View>

        {/* Polling Distribution Bar */}
        <View style={s.mt10}>
          <View style={s.rowBetween}>
            <ValueSm size={11} ink="primary">{activeElection.candidateA.name} ({pollPctA.toFixed(0)}%)</ValueSm>
            <ValueSm size={11} ink="primary">{activeElection.candidateB.name} ({pollPctB.toFixed(0)}%)</ValueSm>
          </View>
          <View style={s.pollingBarTrack}>
            <View style={[s.pollingBarSegmentA, { flex: pollPctA }]} />
            <View style={[s.pollingBarSegmentB, { flex: pollPctB }]} />
          </View>
        </View>
      </Panel>

      {/* ── Last Election Result ── */}
      {lastElectionResult && (
        <Well contentStyle={s.lastResultContent}>
          <View style={s.row}>
            <Slot3D
              size={32}
              material={lastElectionResult.backedByPlayer ? 'green' : 'slate'}
              icon={<Icon3D name="crown" size={16} material={lastElectionResult.backedByPlayer ? 'green' : 'slate'} flat />}
            />
            <View style={s.shrink}>
              <ValueSm localize size={13}><GameLocalizedMessage2 message={"{{v1}} Won Last Election"} values={{v1: (lastElectionResult.winnerName)}} /></ValueSm>
              <Caption localize size={11}>
                {lastElectionResult.backedByPlayer
                  ? <GameLocalizedMessage message={"Your PAC backed the winner. Enacted: \"{{v1}}\". (+5 Trust)"} values={{v1: (lastElectionResult.billTitle)}} />
                  : <GameLocalizedMessage message={"Enacted: \"{{v1}}\"."} values={{v1: (lastElectionResult.billTitle)}} />}
              </Caption>
            </View>
          </View>
        </Well>
      )}

      {/* ── Candidate Cards ── */}
      <View style={s.sectionHeader}>
        <T3D localize variant="heading" size={14}>Candidates on the Ballot</T3D>
        <Caption localize size={11}>Donate to boost polling numbers before the cycle ends</Caption>
      </View>

      <CandidateCard
        candidate={activeElection.candidateA}
        donations={donA}
        pollingPct={pollPctA}
        onDonate={handleDonate}
        canAffordTier={canAffordTier}
      />

      <CandidateCard
        candidate={activeElection.candidateB}
        donations={donB}
        pollingPct={pollPctB}
        onDonate={handleDonate}
        canAffordTier={canAffordTier}
      />

      {/* ── Active Legislation / Enacted Bills ── */}
      <View style={s.sectionHeader}>
        <T3D localize variant="heading" size={14}><GameLocalizedMessage2 message={"Active Federal Legislation ({{v1}})"} values={{v1: (enactedBills.length)}} /></T3D>
        <Caption localize size={11}>Statutory economic and operational executive buffs</Caption>
      </View>

      {enactedBills.length === 0 ? (
        <Panel padding={16}>
          <View style={s.emptyBox}>
            <Slot3D size={44} material="slate" icon={<Icon3D name="contract" size={22} material="slate" />} />
            <T3D localize variant="title" size={15}>No Active Legislation</T3D>
            <Caption localize size={12} align="center">
              Bankroll winning candidates during election cycles to pass executive economic legislation.
            </Caption>
          </View>
        </Panel>
      ) : (
        enactedBills.map(bill => {
          const def = LEGISLATIVE_BILLS[bill.billId];
          if (!def) return null;
          return (
            <Panel key={bill.billId} padding={12} headerTone={def.material}>
              <View style={s.rowBetween}>
                <View style={s.row}>
                  <Slot3D size={40} material={def.material} icon={<Icon3D name={def.glyph} size={20} material={def.material} />} />
                  <View style={s.shrink}>
                    <ValueSm localize size={14}>{def.title}</ValueSm>
                    <Caption localize size={11}>{def.desc}</Caption>
                  </View>
                </View>
              </View>
              <View style={[s.rowBetween, s.mt6]}>
                <Chip label="ENACTED INTO LAW" material={def.material} />
                <BillCountdown expiresAt={bill.expiresAt} />
              </View>
            </Panel>
          );
        })
      )}

      <View style={s.bottomPad} />
    </ScrollView>
  );
});

const s = StyleSheet.create({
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
  billWellContent: { padding: 8 },
  donationRow: { flexDirection: 'row', gap: 6, marginTop: 10 },
  pollingBarTrack: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  pollingBarSegmentA: {
    backgroundColor: '#3B82F6',
  },
  pollingBarSegmentB: {
    backgroundColor: '#EF4444',
  },
  lastResultContent: { padding: 10 },
  sectionHeader: { marginTop: 6, marginLeft: 4, gap: 2 },
  emptyBox: { alignItems: 'center', gap: 8, paddingVertical: 8 },
  bottomPad: { height: 28 },
});
