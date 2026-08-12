import React, { useState, useRef } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useScreenNow } from '../context/ClockContext';
import { CommandTab } from '../components/CommandTab';
import { useRegisterCoachmark } from '../context/CoachmarkContext';
import {
  useGameStore, ADVISOR_CATALOG, RESEARCH_CATALOG, ECONOMIC_PHASES,
  PRESTIGE_UPGRADES, GLOBAL_UPGRADES,
} from '../store/gameStore';
import { ResearchDef } from '../data/research';
import { PrestigeUpgradeDef } from '../data/prestigeUpgrades';
import { useToast, EmojiIcon } from '../components/ui';
import {
  Header3D, Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D, Surface3D,
  T3D, Value, ValueSm, Caption, Label,
  materialForColor, inkOnDark, type MaterialName, type InkRole,
} from '../components/ui3d';
import { Icons, type IconName } from '../theme/icons';
import { fmt, fmtMult } from '../theme/tokens';

type Tab = 'command' | 'economy' | 'advisors' | 'research' | 'upgrades' | 'legacy';

/** Boost durations by research tier (ms) — must match researchSlice.ts's BOOST_MS. */
const BOOST_DURATION_MS: Record<number, number> = {
  1: 3 * 3_600_000,
  2: 5 * 3_600_000,
  3: 8 * 3_600_000,
};

const TIER_MATERIAL: Record<number, MaterialName> = { 1: 'blue', 2: 'purple', 3: 'gold' };
const TIER_LABEL: Record<number, string> = {
  1: 'Tier 1 — Foundations',
  2: 'Tier 2 — Advanced Systems',
  3: 'Tier 3 — Breakthroughs',
};

const PRESTIGE_TIER_MATERIAL: Record<number, MaterialName> = { 1: 'blue', 2: 'purple', 3: 'orange', 4: 'gold' };
const PRESTIGE_TIER_LABEL: Record<number, string> = {
  1: 'Tier 1 — Foundations',
  2: 'Tier 2 — Specializations',
  3: 'Tier 3 — Convergence',
  4: 'Tier 4 — Pinnacle',
};

// ── Helpers ───────────────────────────────────────────────────────────────────
function useCountdown(targetMs: number) {
  const now = useScreenNow();
  return Math.max(0, targetMs - now);
}

function fmtDuration(ms: number) {
  const s = Math.ceil(ms / 1000);
  if (s <= 0)   return '0s';
  if (s < 60)   return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

// ── Shared presentation ───────────────────────────────────────────────────────

/** A recessed KPI cell. */
function Cell({ value, label, ink = 'primary' }: { value: string; label: string; ink?: InkRole }) {
  return (
    <Well style={s.flex1} contentStyle={s.cell}>
      <Value size={15} ink={ink} numberOfLines={1} adjustsFontSizeToFit>{value}</Value>
      <Label size={9} align="center" numberOfLines={1}>{label}</Label>
    </Well>
  );
}

/** Small material-tinted status chip. */
function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

/** Icon + copy notice, used for the various inline states. */
function Notice({
  icon, material, title, subtitle,
}: { icon: IconName; material: MaterialName; title: string; subtitle?: string }) {
  const Ic = Icons[icon];
  return (
    <Panel padding={12}>
      <View style={s.row}>
        <Slot3D size={38} material={material} icon={<Ic size={18} color="#FFFFFF" />} />
        <View style={s.shrink}>
          <ValueSm size={13} numberOfLines={2}>{title}</ValueSm>
          {!!subtitle && <Caption size={11} numberOfLines={2}>{subtitle}</Caption>}
        </View>
      </View>
    </Panel>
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

// ── Hero ──────────────────────────────────────────────────────────────────────
function HQHero() {
  const economicPhase   = useGameStore(st => st.economicPhase);
  const incomePerSecond = useGameStore(st => st.incomePerSecond);
  const reputation      = useGameStore(st => st.reputation);
  const prestigeTokens  = useGameStore(st => st.prestigeTokens);

  const phaseDef = ECONOMIC_PHASES[economicPhase];
  const ips = incomePerSecond().toNumber();
  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';
  const phaseMult = phaseDef.incomeMult >= 1
    ? `+${Math.round((phaseDef.incomeMult - 1) * 100)}%`
    : `${Math.round((phaseDef.incomeMult - 1) * 100)}%`;

  return (
    <View style={s.heroWrap}>
      <Panel padding={10}>
        <View style={s.heroRow}>
          <Cell value={phaseDef.label.split(' ')[0]}   label={phaseMult} />
          <Cell value={`${fmt(ips)}/s`}                label="Income"     ink="good" />
          <Cell value={String(Math.round(reputation))} label="Reputation" ink={repInk} />
          <Cell value={String(prestigeTokens)}         label="Tokens"     ink="money" />
        </View>
      </Panel>
    </View>
  );
}

// ── ADVISORS ──────────────────────────────────────────────────────────────────
function AdvisorsTab() {
  const money         = useGameStore(st => st.money);
  const hiredAdvisors = useGameStore(st => st.hiredAdvisors);
  const hireAdvisor   = useGameStore(st => st.hireAdvisor);

  const totalSalary = ADVISOR_CATALOG
    .filter(a => hiredAdvisors.includes(a.id))
    .reduce((sum, a) => sum + a.monthlySalary, 0);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.tileRow}>
        <Cell value={`${hiredAdvisors.length}/${ADVISOR_CATALOG.length}`} label="Hired" />
        <Cell
          value={totalSalary > 0 ? `-${fmt(totalSalary)}/min` : 'None'}
          label="Salaries"
          ink={totalSalary > 0 ? 'bad' : 'muted'}
        />
      </View>

      {ADVISOR_CATALOG.map(advisor => {
        const hired = hiredAdvisors.includes(advisor.id);
        const canAfford = typeof money === 'number'
          ? money >= advisor.cost
          : (money as any).gte?.(advisor.cost) ?? false;

        return (
          <Panel key={advisor.id} padding={12}>
            <View style={s.row}>
              <Slot3D
                size={46}
                material={hired ? 'purple' : 'dim'}
                icon={<EmojiIcon emoji={advisor.emoji} size={22} color="#FFFFFF" fallback="user" />}
              />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{advisor.name}</Value>
                  {hired && <Chip label="Hired" material="purple" />}
                </View>
                <Caption size={11}>{advisor.title}</Caption>
                <ValueSm size={12} ink="good">{advisor.bonus}</ValueSm>
                <Caption size={11} ink="bad">Salary {fmt(advisor.monthlySalary)}/min</Caption>
              </View>
            </View>

            {!hired && (
              <Btn3D
                label="Hire"
                sublabel={fmt(advisor.cost)}
                material="blue"
                size="sm"
                fullWidth
                muted={!canAfford}
                haptic="success"
                onPress={() => hireAdvisor(advisor.id)}
                style={s.mt10}
              />
            )}
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ── RESEARCH ──────────────────────────────────────────────────────────────────
function ResearchTab() {
  const money             = useGameStore(st => st.money);
  const completedResearch = useGameStore(st => st.completedResearch);
  const activeBoosts      = useGameStore(st => st.activeBoosts);
  const activeResearch    = useGameStore(st => st.activeResearch);
  const hiredAdvisors     = useGameStore(st => st.hiredAdvisors);
  const startResearch     = useGameStore(st => st.startResearch);
  const cancelResearch    = useGameStore(st => st.cancelResearch);
  const now   = useScreenNow();
  const toast = useToast();

  const researchRemaining = Math.max(0, (activeResearch?.completesAt ?? 0) - now);
  const isComplete = activeResearch !== null && researchRemaining <= 0;

  const advisorDiscount = hiredAdvisors.reduce((acc: number, id: string) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return acc + (a?.researchDiscount ?? 0);
  }, 0);
  const researchDiscount = completedResearch.reduce((acc: number, id: string) => {
    if ((activeBoosts[id] ?? 0) <= now) return acc;
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return acc + (r?.costDiscount ?? 0);
  }, 0);
  const totalDiscount = Math.min(advisorDiscount + researchDiscount, 0.8);
  const effectiveCost = (r: ResearchDef) => Math.floor(r.cost * (1 - totalDiscount));

  const boostedIds = completedResearch.filter(id => (activeBoosts[id] ?? 0) > now);
  const expiredIds = completedResearch.filter(id => (activeBoosts[id] ?? 0) <= now);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* ── In progress ── */}
      {activeResearch && (() => {
        const def = RESEARCH_CATALOG.find(r => r.id === activeResearch.id);
        if (!def) return null;
        const total   = def.durationSec * 1000;
        const elapsed = Math.max(0, total - researchRemaining);
        const pct     = Math.min(1, elapsed / total);
        const material: MaterialName = isComplete ? 'green' : 'blue';

        return (
          <Panel
            title={isComplete ? 'Research Complete' : 'Researching'}
            titleIcon={<Icons.research size={18} color="#FFFFFF" />}
            headerTone={material}
            padding={12}
          >
            <View style={s.row}>
              <Slot3D
                size={44}
                material={material}
                icon={<EmojiIcon emoji={def.emoji} size={21} color="#FFFFFF" fallback="research" />}
              />
              <View style={s.shrink}>
                <Value size={15} numberOfLines={1}>{def.name}</Value>
                <Caption size={11} numberOfLines={2}>{def.description}</Caption>
              </View>
              {!isComplete && <ValueSm size={13} ink="money">{fmtDuration(researchRemaining)}</ValueSm>}
            </View>

            <Bar3D value={pct} material={material} height={18} style={s.mt10} />

            {isComplete ? (
              <Caption size={11} align="center" ink="good" style={s.mt8}>
                Applying on next tick — boost lasts {fmtDuration(BOOST_DURATION_MS[def.tier] ?? 0)}
              </Caption>
            ) : (
              <Btn3D
                label="Cancel"
                sublabel="No refund"
                material="red"
                size="sm"
                fullWidth
                style={s.mt10}
                onPress={() => {
                  cancelResearch();
                  toast.show({ variant: 'warning', title: 'Research cancelled', subtitle: `${def.name} — cost forfeited` });
                }}
              />
            )}
          </Panel>
        );
      })()}

      {/* ── Active boosts ── */}
      {boostedIds.length > 0 && (
        <>
          <SectionTitle title="Active Boosts" action={`${boostedIds.length} running`} />
          {boostedIds.map(id => {
            const def = RESEARCH_CATALOG.find(r => r.id === id);
            if (!def) return null;
            const remaining = Math.max(0, (activeBoosts[id] ?? 0) - now);
            const totalMs   = BOOST_DURATION_MS[def.tier] ?? 2 * 3_600_000;
            const pct       = Math.max(0, remaining / totalMs);
            const barMat: MaterialName =
              remaining < totalMs * 0.25 ? 'red' : remaining < totalMs * 0.5 ? 'gold' : 'green';

            return (
              <Panel key={id} padding={12}>
                <View style={s.row}>
                  <Slot3D
                    size={40}
                    material="green"
                    icon={<EmojiIcon emoji={def.emoji} size={19} color="#FFFFFF" fallback="research" />}
                  />
                  <View style={s.shrink}>
                    <View style={s.titleRow}>
                      <ValueSm size={14} ink="good" numberOfLines={1} containerStyle={s.shrink}>{def.name}</ValueSm>
                      <Chip label={`T${def.tier}`} material={TIER_MATERIAL[def.tier]} />
                    </View>
                    <Caption size={11} numberOfLines={2}>{def.description}</Caption>
                  </View>
                  <ValueSm size={13} ink="money">{fmtDuration(remaining)}</ValueSm>
                </View>
                <Bar3D value={pct} material={barMat} height={14} style={s.mt8} />
              </Panel>
            );
          })}
        </>
      )}

      {expiredIds.length > 0 && (
        <Notice
          icon="warning"
          material="gold"
          title={`${expiredIds.length} boost${expiredIds.length > 1 ? 's' : ''} expired — re-research to reactivate`}
          subtitle={expiredIds.map(id => RESEARCH_CATALOG.find(r => r.id === id)?.name).filter(Boolean).join(', ')}
        />
      )}

      {activeResearch && !isComplete && (
        <Notice
          icon="info"
          material="blue"
          title="Lab occupied — one research at a time"
          subtitle="Cancel the current project to start another (cost is forfeited)"
        />
      )}

      {totalDiscount > 0 && (
        <Notice
          icon="success"
          material="green"
          title={`${Math.round(totalDiscount * 100)}% research cost discount active`}
          subtitle={`Advisors −${Math.round(advisorDiscount * 100)}% · Research −${Math.round(researchDiscount * 100)}%`}
        />
      )}

      {/* ── Tiers ── */}
      {([1, 2, 3] as const).map(tier => {
        const tierNodes   = RESEARCH_CATALOG.filter(r => r.tier === tier);
        const activeCount = tierNodes.filter(r => boostedIds.includes(r.id)).length;
        const unlocked    = tierNodes.filter(r => completedResearch.includes(r.id)).length;

        return (
          <View key={tier} style={s.tierBlock}>
            <SectionTitle
              title={TIER_LABEL[tier]}
              action={activeCount > 0 ? `${activeCount} active` : `${unlocked}/${tierNodes.length} unlocked`}
            />

            {tierNodes.map(node => {
              const boosted    = boostedIds.includes(node.id);
              const expired    = expiredIds.includes(node.id);
              const isRunning  = activeResearch?.id === node.id;
              const prereqsMet = node.requires.every(req => completedResearch.includes(req));
              const cost       = effectiveCost(node);
              const locked     = !prereqsMet;
              const slotBusy   = !!activeResearch && !isRunning;
              const canStart   = !activeResearch && prereqsMet
                && (typeof money === 'number' ? money >= cost : (money as any).gte?.(cost) ?? false);

              const remaining = Math.max(0, (activeBoosts[node.id] ?? 0) - now);
              const totalMs   = BOOST_DURATION_MS[node.tier];
              const boostPct  = boosted ? remaining / totalMs : 0;

              const material: MaterialName = locked ? 'dim'
                : boosted ? 'green'
                : expired ? 'red'
                : TIER_MATERIAL[node.tier];

              let btnLabel = 'Start';
              if (locked)         btnLabel = 'Locked';
              else if (slotBusy)  btnLabel = 'Lab busy';
              else if (!canStart) btnLabel = 'No funds';
              else if (boosted)   btnLabel = 'Refresh';
              else if (expired)   btnLabel = 'Restart';

              return (
                <Panel key={node.id} padding={12} style={locked ? s.dim : undefined}>
                  <View style={s.row}>
                    <Slot3D
                      size={42}
                      material={material}
                      locked={locked}
                      icon={<EmojiIcon emoji={node.emoji} size={20} color="#FFFFFF" fallback="research" />}
                    />
                    <View style={s.shrink}>
                      <View style={s.titleRow}>
                        <Value size={14} numberOfLines={1} containerStyle={s.shrink}>{node.name}</Value>
                        {boosted   && <Chip label="Active"  material="green" />}
                        {expired   && <Chip label="Expired" material="red" />}
                        {isRunning && <Chip label="In lab"  material="blue" />}
                      </View>
                      <Caption size={11} numberOfLines={2}>{node.description}</Caption>

                      {!boosted && !expired && !isRunning && node.requires.length > 0 && (
                        <Caption size={11} numberOfLines={2}>
                          Requires:{node.requires.map(req => {
                            const r = RESEARCH_CATALOG.find(x => x.id === req);
                            return ` ${completedResearch.includes(req) ? '✓' : '○'} ${r?.name ?? req}`;
                          }).join('')}
                        </Caption>
                      )}

                      {!locked && !isRunning && (
                        <Caption size={11}>
                          {fmt(cost)} · {fmtDuration(node.durationSec * 1000)} · boost {fmtDuration(BOOST_DURATION_MS[node.tier])}
                        </Caption>
                      )}
                    </View>
                  </View>

                  {boosted && (
                    <>
                      <Bar3D value={boostPct} material="green" height={14} style={s.mt8} />
                      <Caption size={11} ink="good" style={s.mt4}>Expires in {fmtDuration(remaining)}</Caption>
                    </>
                  )}

                  {!isRunning && (
                    <Btn3D
                      label={btnLabel}
                      sublabel={canStart ? fmt(cost) : undefined}
                      material={boosted ? 'green' : expired ? 'gold' : TIER_MATERIAL[node.tier]}
                      size="sm"
                      fullWidth
                      muted={!canStart}
                      disabled={locked || slotBusy}
                      haptic="success"
                      style={s.mt10}
                      onPress={() => {
                        if (!canStart) return;
                        const ok = startResearch(node.id);
                        if (ok) {
                          toast.show({
                            variant: 'success',
                            title: `Researching: ${node.name}`,
                            subtitle: `Completes in ${fmtDuration(node.durationSec * 1000)} · boost lasts ${fmtDuration(BOOST_DURATION_MS[node.tier])}`,
                          });
                        }
                      }}
                    />
                  )}
                </Panel>
              );
            })}
          </View>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ── ECONOMY ───────────────────────────────────────────────────────────────────
function ReputationPanel() {
  const money            = useGameStore(st => st.money).toNumber();
  const reputation       = useGameStore(st => st.reputation);
  const lastDonationAt   = useGameStore(st => st.lastDonationAt);
  const lastPRCampaignAt = useGameStore(st => st.lastPRCampaignAt);
  const donateToCharity  = useGameStore(st => st.donateToCharity);
  const runPRCampaign    = useGameStore(st => st.runPRCampaign);
  const toast            = useToast();
  const now              = useScreenNow();

  const repInk: InkRole = reputation >= 70 ? 'good' : reputation >= 40 ? 'warn' : 'bad';
  const repLabel = reputation >= 80 ? 'Excellent' : reputation >= 60 ? 'Good' : reputation >= 40 ? 'Fair' : reputation >= 20 ? 'Poor' : 'Critical';
  const repMaterial: MaterialName = reputation >= 70 ? 'green' : reputation >= 40 ? 'gold' : 'red';

  // Preview the diminishing-returns gain donateToCharity would actually apply
  // right now, so the button label never lies about what you're about to get.
  const diminish = Math.max(0.1, 1 - reputation / 100);
  const donateGain = Math.round(Math.min(20, Math.floor(50_000 / 5_000)) * diminish * 10) / 10;
  const donateCooldownMs = Math.max(0, 300_000 - (now - lastDonationAt));
  const prCooldownMs = Math.max(0, 900_000 - (now - lastPRCampaignAt));

  return (
    <Panel padding={12} headerTone={repMaterial}>
      <View style={s.row}>
        <Slot3D size={48} material={repMaterial} icon={
          reputation >= 70 ? <Icons.trophy size={22} color="#FFFFFF" /> : reputation >= 40 ? <Icons.star size={22} color="#FFFFFF" /> : <Icons.warning size={22} color="#FFFFFF" />
        } />
        <View style={s.shrink}>
          <Label>Corporate Reputation</Label>
          <T3D variant="hero" size={22} ink={repInk}>{Math.round(reputation)}<T3D variant="caption" size={13} stroke={0}> /100</T3D></T3D>
          <Caption size={12} ink={repInk}>{repLabel} · {fmtMult(0.5 + reputation / 100)} income mult</Caption>
        </View>
      </View>
      <Bar3D value={reputation / 100} material={repMaterial} height={16} style={s.mt10} />
      <View style={s.actionRow}>
        <Btn3D
          label={donateCooldownMs > 0 ? fmtDuration(donateCooldownMs) : 'Donate $50K'}
          sublabel={donateCooldownMs > 0 ? 'Recharging' : `+${donateGain} rep`}
          material="blue"
          size="sm"
          style={s.flex1}
          muted={money < 50_000 || donateCooldownMs > 0}
          onPress={() => {
            const ok = donateToCharity(50_000);
            if (ok) toast.show({ variant: 'success', title: `+${donateGain} Reputation`, subtitle: 'Donation complete' });
          }}
        />
        <Btn3D
          label={prCooldownMs > 0 ? fmtDuration(prCooldownMs) : 'PR Campaign'}
          sublabel={prCooldownMs > 0 ? 'Recharging' : '$600K · +20 rep'}
          material="blue"
          size="sm"
          style={s.flex1}
          muted={money < 600_000 || prCooldownMs > 0}
          onPress={() => {
            const ok = runPRCampaign();
            if (ok) toast.show({ variant: 'success', title: '+20 Reputation', subtitle: 'PR campaign launched' });
            else    toast.show({ variant: 'error', title: 'Cannot launch', subtitle: 'Need $600,000' });
          }}
        />
      </View>
    </Panel>
  );
}

function EconomyTab() {
  const economicPhase       = useGameStore(st => st.economicPhase);
  const economicPhaseEndsAt = useGameStore(st => st.economicPhaseEndsAt);
  const incomePerSecond     = useGameStore(st => st.incomePerSecond);
  const hiredAdvisors       = useGameStore(st => st.hiredAdvisors);
  const completedResearch   = useGameStore(st => st.completedResearch);
  const activeBoosts        = useGameStore(st => st.activeBoosts);

  const now            = useScreenNow();
  const phaseRemaining = useCountdown(economicPhaseEndsAt);
  const phaseDef       = ECONOMIC_PHASES[economicPhase];
  const nextPhaseDef   = ECONOMIC_PHASES[phaseDef.next];
  const ips = incomePerSecond().toNumber();

  const CYCLE = [
    ECONOMIC_PHASES.expansion, ECONOMIC_PHASES.peak,
    ECONOMIC_PHASES.contraction, ECONOMIC_PHASES.trough, ECONOMIC_PHASES.recovery,
  ];
  const currentIdx = CYCLE.findIndex(p => p.id === economicPhase);

  const advisorIncomeMult = hiredAdvisors.reduce((acc: number, id: string) => {
    const a = ADVISOR_CATALOG.find(x => x.id === id);
    return acc * (a?.incomeMult ?? 1);
  }, 1);
  const activeBoostCount = completedResearch.filter(id => (activeBoosts[id] ?? 0) > now).length;
  const researchIncomeMult = completedResearch.reduce((acc: number, id: string) => {
    if ((activeBoosts[id] ?? 0) <= now) return acc;
    const r = RESEARCH_CATALOG.find(x => x.id === id);
    return acc * (r?.incomeMult ?? 1);
  }, 1);

  const phaseMaterial = materialForColor(phaseDef.color, 'blue');
  const phasePct = Math.max(0, phaseDef.durationSec * 1000 - phaseRemaining) / (phaseDef.durationSec * 1000);

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      {/* Reputation */}
      <ReputationPanel />

      {/* Phase */}
      <Panel
        title={phaseDef.label}
        titleIcon={<EmojiIcon emoji={phaseDef.emoji} size={20} color="#FFFFFF" fallback="income" />}
        headerTone={phaseMaterial}
        padding={12}
      >
        <View style={s.row}>
          <View style={s.shrink}>
            <Label size={9}>Current phase</Label>
            <Caption size={12} numberOfLines={2}>{phaseDef.description}</Caption>
          </View>
          <View style={s.alignEnd}>
            <Label size={9}>Mult</Label>
            <Value size={18} ink={phaseDef.incomeMult >= 1 ? 'good' : 'bad'}>
              {phaseDef.incomeMult >= 1 ? '+' : ''}{Math.round((phaseDef.incomeMult - 1) * 100)}%
            </Value>
          </View>
        </View>

        <Bar3D
          value={phasePct}
          material={phaseMaterial}
          height={18}
          label={fmtDuration(phaseRemaining)}
          style={s.mt10}
        />

        <View style={s.nextRow}>
          <Caption size={11}>Next:</Caption>
          <EmojiIcon emoji={nextPhaseDef.emoji} size={13} color={inkOnDark.soft} fallback="income" />
          <Caption size={11}>{nextPhaseDef.label}</Caption>
        </View>
      </Panel>

      {/* Business cycle */}
      <SectionTitle title="Business Cycle" />
      <Panel padding={12}>
        <View style={s.cycleRow}>
          {CYCLE.map((phase, i) => {
            const isCurrent = phase.id === economicPhase;
            const isPast    = i < currentIdx;
            return (
              <View key={phase.id} style={s.cycleCell}>
                <Slot3D
                  size={isCurrent ? 40 : 32}
                  material={isCurrent || isPast ? materialForColor(phase.color, 'blue') : 'dim'}
                  selected={isCurrent}
                  icon={<EmojiIcon emoji={phase.emoji} size={isCurrent ? 18 : 14} color="#FFFFFF" fallback="income" />}
                />
                <Label size={8} align="center" ink={isCurrent ? 'primary' : 'muted'} numberOfLines={1}>
                  {phase.label.split(' ')[0]}
                </Label>
                <ValueSm size={11} ink={phase.incomeMult >= 1 ? 'good' : 'bad'}>
                  {phase.incomeMult >= 1 ? '+' : ''}{Math.round((phase.incomeMult - 1) * 100)}%
                </ValueSm>
              </View>
            );
          })}
        </View>
      </Panel>

      {/* Tips */}
      <SectionTitle title={`Strategy for ${phaseDef.label}`} />
      <Panel flush>
        {getTips(economicPhase).map((tip, i) => (
          <Panel.Row key={tip.text} first={i === 0}>
            <View style={s.tipRow}>
              <EmojiIcon emoji={tip.emoji} size={17} color={inkOnDark.soft} fallback="info" />
              <Caption size={12} containerStyle={s.shrink} style={s.shrink}>{tip.text}</Caption>
            </View>
          </Panel.Row>
        ))}
      </Panel>

      {/* Multipliers */}
      <SectionTitle title="Active Multipliers" />
      <Panel flush>
        <MultRow first label="Economic Cycle"                             value={fmtMult(phaseDef.incomeMult)} active />
        <MultRow       label={`Advisors (${hiredAdvisors.length} hired)`} value={fmtMult(advisorIncomeMult)}   active={advisorIncomeMult > 1} />
        <MultRow       label={`Research (${activeBoostCount} active)`}    value={fmtMult(researchIncomeMult)}  active={researchIncomeMult > 1} />
        <Panel.Row>
          <View style={s.rowBetween}>
            <Label>Income / sec</Label>
            <Value size={18} ink="money">{fmt(ips)}</Value>
          </View>
        </Panel.Row>
      </Panel>

      <View style={s.bottomPad} />
    </ScrollView>
  );
}

function MultRow({ label, value, active = true, first }: {
  label: string; value: string; active?: boolean; first?: boolean;
}) {
  return (
    <Panel.Row first={first}>
      <View style={s.rowBetween}>
        <View style={s.multLabel}>
          <View style={[s.multDot, { backgroundColor: active ? inkOnDark.good : 'rgba(255,255,255,0.18)' }]} />
          <Caption size={12} ink={active ? 'soft' : 'muted'}>{label}</Caption>
        </View>
        <ValueSm size={14} ink={active ? 'good' : 'muted'}>{value}</ValueSm>
      </View>
    </Panel.Row>
  );
}

function getTips(phase: string) {
  const tips: Record<string, { emoji: string; text: string }[]> = {
    expansion: [
      { emoji: '🏢', text: 'Growth is steady — invest in properties now to maximise milestone bonuses.' },
      { emoji: '📈', text: 'Buy stocks aggressively; rising markets amplify gains.' },
      { emoji: '🔬', text: 'Good time to start long research projects before the peak.' },
    ],
    peak: [
      { emoji: '💰', text: 'Income is at maximum. Prioritise expensive upgrades and research right now.' },
      { emoji: '⚠️', text: 'Peak is brief — contraction is next. Sell overvalued stocks soon.' },
      { emoji: '🛡️', text: 'Consider hiring the Chief Risk Officer before the downturn hits.' },
    ],
    contraction: [
      { emoji: '⚠️', text: 'Slow down property purchases — prices stay fixed but income is shrinking.' },
      { emoji: '🔬', text: "Use this time to complete research so you're ready for recovery." },
      { emoji: '📉', text: 'Sell stocks or hold — avoid buying into a falling market.' },
    ],
    trough: [
      { emoji: '🛒', text: 'Recession = best time to buy properties cheaply and prepare for the boom.' },
      { emoji: '🎯', text: 'Focus on milestone goals — even small income matters at low multipliers.' },
      { emoji: '💡', text: 'Hire advisors now — their bonuses will amplify the upcoming recovery.' },
    ],
    recovery: [
      { emoji: '🌱', text: 'Markets stabilising — begin buying properties to maximise expansion gains.' },
      { emoji: '📊', text: 'Good entry point for stocks before expansion lifts prices.' },
      { emoji: '🔬', text: 'Start Tier-2 research now — results will land during the next expansion.' },
    ],
  };
  return tips[phase] ?? [];
}

// ── UPGRADES ──────────────────────────────────────────────────────────────────
function UpgradesTab() {
  const money     = useGameStore(st => st.money);
  const purchased = useGameStore(st => st.purchasedUpgrades);
  const buy       = useGameStore(st => st.buyGlobalUpgrade);
  const toast     = useToast();
  const totalDone = purchased.length;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

      <Panel padding={12}>
        <View style={s.rowBetween}>
          <View style={s.shrink}>
            <Value size={15}>Global Upgrades</Value>
            <Caption size={11}>Each multiplies ALL income permanently</Caption>
          </View>
          <Chip label={`${totalDone}/${GLOBAL_UPGRADES.length}`} material="blue" />
        </View>
        <Bar3D value={totalDone / GLOBAL_UPGRADES.length} material="blue" height={18} style={s.mt10} />
      </Panel>

      {GLOBAL_UPGRADES.map((u: typeof GLOBAL_UPGRADES[0], i: number) => {
        const done   = purchased.includes(u.id);
        const isNext = !done && GLOBAL_UPGRADES.slice(0, i).every(
          (g: typeof GLOBAL_UPGRADES[0]) => purchased.includes(g.id),
        );
        const canBuy = isNext && (typeof money === 'number' ? money >= u.cost : (money as any).gte?.(u.cost) ?? false);
        const material: MaterialName = done ? 'green' : isNext ? 'blue' : 'dim';
        const StatusIcon = done ? Icons.success : isNext ? Icons.research : Icons.locked;

        return (
          <Panel key={u.id} padding={12} style={!isNext && !done ? s.dim : undefined}>
            <View style={s.row}>
              <Slot3D
                size={44}
                material={material}
                locked={!done && !isNext}
                icon={<StatusIcon size={20} color="#FFFFFF" />}
              />
              <View style={s.shrink}>
                <View style={s.titleRow}>
                  <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{u.name}</Value>
                  {done && <Chip label="Owned" material="green" />}
                </View>
                <Caption size={11} numberOfLines={2}>{u.description}</Caption>
                <ValueSm size={12} ink="money" style={s.mt4}>{fmtMult(u.multiplier)} all income</ValueSm>
              </View>
            </View>

            {!done && (
              <Btn3D
                label={isNext ? 'Buy' : 'Locked'}
                sublabel={isNext ? fmt(u.cost) : undefined}
                material="blue"
                size="sm"
                fullWidth
                muted={!canBuy}
                disabled={!isNext}
                haptic="success"
                style={s.mt10}
                onPress={() => {
                  if (!canBuy) return;
                  const ok = buy(u.id);
                  if (ok) toast.show({ variant: 'success', title: `${u.name} purchased`, subtitle: `${fmtMult(u.multiplier)} to all income, permanently` });
                  else    toast.show({ variant: 'error', title: 'Cannot buy', subtitle: 'Not enough money' });
                }}
              />
            )}
          </Panel>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ── LEGACY ────────────────────────────────────────────────────────────────────
function LegacyTab() {
  const prestigeTokens = useGameStore(st => st.prestigeTokens);
  const purchased      = useGameStore(st => st.purchasedPrestigeUpgrades);
  const buy            = useGameStore(st => st.buyPrestigeUpgrade);
  const prestigeCount  = useGameStore(st => st.prestigeCount);
  const toast          = useToast();

  const uniqueOwned = new Set(purchased).size;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <View style={s.tileRow}>
        <Cell value={String(prestigeTokens)} label="Tokens" ink="money" />
        <Cell value={`${uniqueOwned}/${PRESTIGE_UPGRADES.length}`} label="Owned" />
        <Cell value={`${prestigeCount}×`} label="Prestiges" />
      </View>

      {prestigeCount === 0 ? (
        <Notice
          icon="info"
          material="gold"
          title="Prestige once to earn tokens"
          subtitle="Legacy upgrades unlock after your first reset."
        />
      ) : (
        <Notice
          icon="success"
          material="green"
          title={`Next prestige grants ${prestigeCount + 3} tokens`}
        />
      )}

      {/* ── Tiers ── */}
      {([1, 2, 3, 4] as const).map(tier => {
        const tierNodes = PRESTIGE_UPGRADES.filter(u => u.tier === tier);
        const unlocked  = tierNodes.filter(u => purchased.includes(u.id)).length;

        return (
          <View key={tier} style={s.tierBlock}>
            <SectionTitle title={PRESTIGE_TIER_LABEL[tier]} action={`${unlocked}/${tierNodes.length} unlocked`} />

            {tierNodes.map((node: PrestigeUpgradeDef) => {
              const level      = purchased.filter(id => id === node.id).length;
              const owned      = level > 0;
              const prereqsMet = node.requires.every(req => purchased.includes(req));
              const locked     = !prereqsMet;
              const cost       = node.repeatable
                ? Math.floor(node.tokenCost * Math.pow(node.costGrowth ?? 1, level))
                : node.tokenCost;
              const canAfford  = !locked && prestigeTokens >= cost && (node.repeatable || !owned);

              const material: MaterialName = locked ? 'dim'
                : owned ? 'gold'
                : PRESTIGE_TIER_MATERIAL[node.tier];

              return (
                <Panel key={node.id} padding={12} style={locked ? s.dim : undefined}>
                  <View style={s.row}>
                    <Slot3D
                      size={44}
                      material={material}
                      locked={locked}
                      icon={<EmojiIcon emoji={node.emoji} size={21} color="#FFFFFF" fallback="star" />}
                    />
                    <View style={s.shrink}>
                      <View style={s.titleRow}>
                        <Value size={15} numberOfLines={1} containerStyle={s.shrink}>{node.name}</Value>
                        {node.repeatable
                          ? (level > 0 && <Chip label={`Lv ${level}`} material="gold" />)
                          : (owned && <Chip label="Owned" material="gold" />)}
                      </View>
                      <Caption size={11} numberOfLines={2}>{node.description}</Caption>

                      {locked && node.requires.length > 0 && (
                        <Caption size={11} numberOfLines={2}>
                          Requires:{node.requires.map(req => {
                            const r = PRESTIGE_UPGRADES.find(x => x.id === req);
                            return ` ${purchased.includes(req) ? '✓' : '○'} ${r?.name ?? req}`;
                          }).join('')}
                        </Caption>
                      )}

                      {!locked && (!owned || node.repeatable) && (
                        <ValueSm size={12} ink="money" style={s.mt4}>
                          {cost} token{cost !== 1 ? 's' : ''}
                        </ValueSm>
                      )}
                    </View>
                  </View>

                  {!locked && (!owned || node.repeatable) && (
                    <Btn3D
                      label={node.repeatable && level > 0 ? 'Upgrade' : 'Buy'}
                      sublabel={`${cost} token${cost !== 1 ? 's' : ''}`}
                      material="gold"
                      size="sm"
                      fullWidth
                      muted={!canAfford}
                      haptic="success"
                      style={s.mt10}
                      onPress={() => {
                        if (!canAfford) return;
                        const ok = buy(node.id);
                        if (ok) toast.show({ variant: 'success', title: `${node.name} acquired`, subtitle: node.description });
                      }}
                    />
                  )}
                </Panel>
              );
            })}
          </View>
        );
      })}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function HQScreen() {
  const [activeTab, setActiveTab] = useState<Tab>('economy');

  const activeResearch = useGameStore(st => st.activeResearch);
  const now = useScreenNow();
  const researchBadge = (activeResearch && activeResearch.completesAt <= now) ? 1 : 0;

  // PRIMITIVES only — the full board is a fresh array per call and cannot be
  // selected directly (see the note at the top of CommandTab). These are the
  // three states urgent enough to earn a badge on the tab itself.
  const auditActive = useGameStore(st => st.auditActive);
  const taxBill     = useGameStore(st => st.taxBillAmount);
  const taxDueAt    = useGameStore(st => st.taxDueAt);
  const noResearch  = !activeResearch;
  const commandBadge =
    (auditActive ? 1 : 0)
    + (taxBill > 0 && taxDueAt <= now ? 1 : 0)
    + (noResearch ? 1 : 0);

  // New-player tour step 8 — spotlights this whole sub-tab row.
  const tabsRef = useRef<View>(null);
  useRegisterCoachmark('hq-highlight', tabsRef);

  const tabs = [
    { key: 'command',  label: 'Command',  glyph: 'bolt'     as const, badge: commandBadge },
    { key: 'economy',  label: 'Economy',  glyph: 'money'    as const },
    { key: 'advisors', label: 'C-Suite',  glyph: 'user'     as const },
    { key: 'research', label: 'R&D',      glyph: 'research' as const, badge: researchBadge },
    { key: 'upgrades', label: 'Upgrades', glyph: 'upgrade'  as const },
    { key: 'legacy',   label: 'Legacy',   glyph: 'gem'      as const },
  ];

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <Header3D eyebrow="Headquarters" title="Empire HQ" />
      <HQHero />

      <View style={s.tabsWrap} ref={tabsRef}>
        <Tabs3D
          tabs={tabs}
          active={activeTab}
          onChange={k => setActiveTab(k as Tab)}
          material="blue"
          scrollable
        />
      </View>

      {activeTab === 'command'  && <CommandTab />}
      {activeTab === 'economy'  && <EconomyTab />}
      {activeTab === 'advisors' && <AdvisorsTab />}
      {activeTab === 'research' && <ResearchTab />}
      {activeTab === 'upgrades' && <UpgradesTab />}
      {activeTab === 'legacy'   && <LegacyTab />}
    </SafeAreaView>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  safe:    { flex: 1 },
  content: { paddingHorizontal: 12, paddingTop: 10, gap: 10 },

  flex1:    { flex: 1 },
  shrink:   { flex: 1, minWidth: 0 },
  alignEnd: { alignItems: 'flex-end', gap: 1 },

  heroWrap: { paddingHorizontal: 12, paddingBottom: 8 },
  heroRow:  { flexDirection: 'row', gap: 6 },
  tabsWrap: { paddingHorizontal: 12, paddingBottom: 4 },

  cell:    { alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, gap: 2 },
  tileRow: { flexDirection: 'row', gap: 8 },

  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actionRow:  { flexDirection: 'row', gap: 8, marginTop: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleRow:   { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },

  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6, marginLeft: 4 },
  tierBlock:  { gap: 10 },

  chip: { paddingHorizontal: 7, paddingVertical: 2 },
  dim:  { opacity: 0.5 },

  mt4:  { marginTop: 4 },
  mt8:  { marginTop: 8 },
  mt10: { marginTop: 10 },

  nextRow:   { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 8 },
  cycleRow:  { flexDirection: 'row', alignItems: 'flex-start' },
  cycleCell: { flex: 1, alignItems: 'center', gap: 4 },

  tipRow:    { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  multLabel: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  multDot:   { width: 8, height: 8, borderRadius: 4 },

  bottomPad: { height: 24 },
});
