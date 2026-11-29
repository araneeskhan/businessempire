import { useState } from 'react';
import { View, ScrollView } from 'react-native';
import { useGameStore } from '../../store/gameStore';
import { useToast } from '../ui';
import { Tabs3D, Panel, Well, Btn3D, Bar3D, Slot3D, ValueSm, Caption, Label } from '../ui3d';
import { fmt } from '../../theme/tokens';
import { TROOP_BY_ID, COMBAT_CLASSES } from '../../data/troops';
import { hospitalAt, nextHospital, survivalChance, maxTreatable, TREAT_GATE_LABEL, MAX_HOSPITAL_LEVEL } from '../../data/facilities';
import { researchTargetTotal } from '../../data/militaryResearch';
import { healingCost, healingDurationSec } from '../../store/slices/armySlice';
import { toNumberSafe } from '../../lib/num';
import { t } from '../../i18n';
import { LocalizedMessage as GameLocalizedMessage } from '../../i18n/LocalizedText';
import { BatchProgress, Chip, CompositionRow, Countdown, DeltaChip, FacilityCard, SectionTitle, Stepper, TroopIcon3D, actionMaterial, fmtDuration } from './armyShared';
import { s } from './armyStyles';

export function HospitalSection() {
  const [tab, setTab] = useState<'treat' | 'upgrade'>('treat');
  const hospital = useGameStore(st => st.hospital);
  const wounded  = COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0);

  return (
    <View style={s.flex1}>
      <View style={s.tabsWrap}>
        <Tabs3D
          tabs={[
            { key: 'treat', label: 'Treat Wounded', badge: wounded > 0 ? 1 : 0 },
            { key: 'upgrade', label: 'Upgrade Hospital' },
          ]}
          active={tab}
          onChange={k => setTab(k as 'treat' | 'upgrade')}
          material="green"
        />
      </View>
      {tab === 'treat' ? <TreatWoundedTab /> : <HospitalUpgradeTab />}
    </View>
  );
}

export function TreatWoundedTab() {
  const toast = useToast();
  const hospital         = useGameStore(st => st.hospital);
  const activeHealing    = useGameStore(st => st.activeHealing);
  const money            = useGameStore(st => st.money);
  const supplies         = useGameStore(st => st.supplies);
  const healTroops       = useGameStore(st => st.healTroops);
  const healAllWounded   = useGameStore(st => st.healAllWounded);
  const hospitalLevel    = useGameStore(st => st.hospitalLevel);
  const hospitalCapacity = useGameStore(st => st.hospitalCapacity);
  const healSpeedMult    = useGameStore(st => st.healSpeedMult);
  const researchLevels   = useGameStore(st => st.militaryResearchLevels);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const cap = hospitalCapacity();
  const wounded = COMBAT_CLASSES.reduce((sum, id) => sum + (hospital[id] ?? 0), 0);
  const inTreatment = activeHealing.reduce((sum, batch) => sum + batch.count, 0);
  const speed = healSpeedMult();
  const triageBonus = researchTargetTotal(researchLevels, 'survival');

  const totalCost = COMBAT_CLASSES.reduce((acc, id) => {
    const have = hospital[id] ?? 0;
    if (have === 0) return acc;
    const c = healingCost(id, have);
    return { money: acc.money + c.money, supplies: acc.supplies + c.supplies };
  }, { money: 0, supplies: 0 });
  const canTreatAll = wounded > 0 && !money.lt(totalCost.money) && supplies >= totalCost.supplies;
  const treatAllBlocker =
    wounded === 0 ? null
    : money.lt(totalCost.money) ? `Short ${fmt(totalCost.money - toNumberSafe(money))}`
    : supplies < totalCost.supplies ? `Short ${Math.ceil(totalCost.supplies - supplies).toLocaleString()} supplies`
    : null;

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Panel padding={12} title="Ward status">
        <Bar3D
          value={cap > 0 ? Math.min(1, (wounded + inTreatment) / cap) : 0}
          material={wounded + inTreatment >= cap ? 'red' : 'green'}
          label={`${(wounded + inTreatment).toLocaleString()} / ${cap.toLocaleString()} beds occupied`}
          height={22}
        />
        {wounded > 0 && (
          <Well contentStyle={s.wellPad} style={s.mt8}>
            <Label localize size={9}>By class</Label>
            <CompositionRow army={hospital} />
          </Well>
        )}
        <Caption localize size={11} style={s.mt8}>
          A full ward doesn't cost you anything sitting there — but the next battle's casualties
          have nowhere to go: anyone who can't find a bed bleeds out instead of being admitted.
        </Caption>
        {wounded > 0 && (
          <>
            <Btn3D
              label={canTreatAll ? `Treat All — ${fmt(totalCost.money)}` : 'Treat All'}
              material={actionMaterial(canTreatAll, 'green')}
              muted={!canTreatAll} disabled={!canTreatAll} glow={canTreatAll} fullWidth style={s.mt8}
              accessibilityLabel={`Treat all ${wounded} wounded`}
              onPress={() => {
                if (healAllWounded()) {
                  toast.show({ variant: 'success', title: 'Treating everyone', subtitle: `${wounded.toLocaleString()} wounded` });
                  setCounts({});
                } else toast.show({ variant: 'error', title: 'Treatment unavailable', subtitle: 'Check cash and medical supplies' });
              }}
            />
            {!!treatAllBlocker && (
              <Caption localize size={11} ink="warn" align="center" style={s.mt4}>{treatAllBlocker}</Caption>
            )}
          </>
        )}
      </Panel>

      {activeHealing.length > 0 && (
        <>
          <SectionTitle title="In treatment" />
          {activeHealing.map((batch, i) => {
            const def = TROOP_BY_ID[batch.classId];
            const totalMs = batch.startedAt !== undefined ? batch.readyAt - batch.startedAt
              : healingDurationSec(batch.classId, batch.count, speed) * 1000;
            return (
              <Panel key={`${batch.classId}-${batch.readyAt}-${i}`} padding={12}>
                <View style={s.row}>
                  <Slot3D size={38} material="green"
                    icon={<TroopIcon3D id={batch.classId} size={19} material="green" />} />
                  <View style={s.shrink}>
                    <ValueSm size={13}>{batch.count.toLocaleString()}× {def.name}</ValueSm>
                    <Countdown target={batch.readyAt} prefix="Back on duty in " />
                  </View>
                </View>
                <BatchProgress completesAt={batch.readyAt} totalMs={totalMs} material="green" />
              </Panel>
            );
          })}
        </>
      )}

      <SectionTitle title="Wounded" action={wounded === 0 ? 'none' : `${wounded.toLocaleString()} awaiting care`} />
      {wounded === 0 ? (
        <Panel padding={16}>
          <Caption localize size={11} align="center">No casualties. Keep it that way.</Caption>
        </Panel>
      ) : (
        COMBAT_CLASSES.filter(id => (hospital[id] ?? 0) > 0).map(id => {
          const def = TROOP_BY_ID[id];
          const have = hospital[id] ?? 0;
          const n = Math.min(have, counts[id] ?? 0);
          const cost = healingCost(id, n);
          const canHeal = n > 0 && !money.lt(cost.money) && supplies >= cost.supplies;
          const survivalPct = Math.round(survivalChance(id, hospitalLevel, triageBonus) * 100);

          const { max: maxN, gate } = maxTreatable(id, have, toNumberSafe(money), supplies);
          const blocker =
            n === 0 ? (maxN > 0 ? `You can afford up to ${maxN.toLocaleString()}` : TREAT_GATE_LABEL[gate])
            : money.lt(cost.money)     ? `Short ${fmt(cost.money - toNumberSafe(money))}`
            : supplies < cost.supplies ? `Short ${Math.ceil(cost.supplies - supplies).toLocaleString()} supplies`
            : null;

          return (
            <Panel key={id} padding={12}>
              <View style={s.row}>
                <Slot3D size={40} material={def.material}
                  icon={<TroopIcon3D id={id} size={19} material={def.material} />} />
                <View style={s.shrink}>
                  <View style={s.titleRow}>
                    <ValueSm localize size={13} numberOfLines={1} containerStyle={s.shrink}>{def.name}</ValueSm>
                    <Chip label={`${survivalPct}% survival`} material={survivalPct >= 50 ? 'green' : 'orange'} />
                  </View>
                  <Caption localize size={11}><GameLocalizedMessage message={"{{v1}} wounded"} values={{v1: (have.toLocaleString())}} /></Caption>
                </View>
              </View>
              <View style={s.mt8}>
                <Stepper value={n} max={maxN} step={Math.max(1, Math.floor(have / 5) || 1)}
                  onChange={v => setCounts(c => ({ ...c, [id]: v }))} />
              </View>
              {n > 0 && (
                <Caption size={11} style={s.mt4}>
                  <Caption size={11} ink={money.lt(cost.money) ? 'bad' : 'soft'}>{fmt(cost.money)}</Caption>
                  {' + '}
                  <Caption localize size={11} ink={supplies < cost.supplies ? 'bad' : 'soft'}><GameLocalizedMessage message={"{{v1}} kit"} values={{v1: (cost.supplies.toLocaleString())}} /></Caption>
                  {` · ${fmtDuration(healingDurationSec(id, n, speed) * 1000)}`}
                </Caption>
              )}
              <Btn3D
                label={canHeal ? `Treat ${n.toLocaleString()}` : 'Treat'}
                material={actionMaterial(canHeal, 'green')}
                muted={!canHeal} disabled={!canHeal} glow={canHeal} fullWidth style={s.mt8}
                accessibilityLabel={`Treat ${n} ${def.name}`}
                onPress={() => {
                  if (healTroops(id, n)) {
                    toast.show({ variant: 'success', title: 'Treatment started', subtitle: `${n.toLocaleString()}× ${def.name}` });
                    setCounts(c => ({ ...c, [id]: 0 }));
                  }
                }}
              />
              {!!blocker && (
                <Caption localize size={11} ink="warn" align="center" style={s.mt4}>{blocker}</Caption>
              )}
            </Panel>
          );
        })
      )}
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

export function HospitalUpgradeTab() {
  const toast = useToast();
  const money           = useGameStore(st => st.money);
  const hospitalLevel   = useGameStore(st => st.hospitalLevel);
  const activeUpgrade   = useGameStore(st => st.activeHospitalUpgrade);
  const upgradeHospital = useGameStore(st => st.upgradeHospital);
  const cancelUpgrade   = useGameStore(st => st.cancelHospitalUpgrade);

  const cur  = hospitalAt(hospitalLevel);
  const next = nextHospital(hospitalLevel);
  const atMax = !next;
  const canAfford = !!next && !money.lt(next.upgradeCost);

  const rowsFor = (d: typeof cur) => [
    { label: 'Bed capacity',   value: d.bedCapacity.toLocaleString() },
    { label: 'Recovery time',  value: `${Math.round(d.recoverTimeMult * 100)}%` },
    { label: 'Survival rate',  value: `${Math.round(d.survivalPct * 100)}%` },
  ];

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <FacilityCard
        icon={cur.icon}
        tierName={cur.name}
        level={hospitalLevel}
        maxLevel={MAX_HOSPITAL_LEVEL}
        blurb={cur.blurb}
        rows={rowsFor(cur)}
        nextRows={next ? rowsFor(next) : null}
        upgradeCost={next?.upgradeCost ?? null}
        upgradeSec={next?.upgradeSec ?? null}
        canAfford={canAfford}
        atMax={atMax}
        material="green"
        activeUpgrade={activeUpgrade}
        onUpgrade={() => {
          if (upgradeHospital()) {
            toast.show({ variant: 'success', title: 'Hospital upgrade started', subtitle: next?.name });
          }
        }}
        onCancelUpgrade={() => {
          cancelUpgrade();
          toast.show({ variant: 'warning', title: 'Upgrade aborted', subtitle: 'No refund' });
        }}
      />

      {next && (
        <Panel padding={12} title={`Next: ${next.name}`} headerTone="green">
          <View style={s.deltaWrap}>
            <DeltaChip from={cur.bedCapacity} to={next.bedCapacity}
              fmtVal={n => `${n.toLocaleString()} beds`} />
            <DeltaChip from={cur.recoverTimeMult} to={next.recoverTimeMult} lowerIsBetter
              fmtVal={n => `${Math.round(n * 100)}% recovery time`} />
            <DeltaChip from={cur.survivalPct} to={next.survivalPct}
              fmtVal={n => `${Math.round(n * 100)}pp survival`} />
          </View>
        </Panel>
      )}

      <Panel padding={12}>
        <Caption localize size={11}>
          Survival decides how many of the fallen reach a bed at ALL — the rest die outright.
          Bed capacity decides how many of those survivors your ward can actually hold; anyone
          who survives but finds no free bed bleeds out instead. Raising survival is the single
          best defence against a bad raid; raising capacity is what stops a GOOD raid from
          costing you troops it didn't have to.
        </Caption>
      </Panel>
      <View style={s.bottomPad} />
    </ScrollView>
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// SECTION 3 — WAR
// ═════════════════════════════════════════════════════════════════════════════
