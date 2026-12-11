import React, { memo, useState, useCallback, useMemo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import {
  OFFSHORE_HAVENS_LIST,
  OFFSHORE_HAVENS_CATALOG,
  COUNSEL_RETAINER_COST,
  NOMINEE_DIRECTORS_COST,
  getHavenTreatyStatus,
  BASE_REPATRIATION_FEE_PCT,
  RECOVERY_PHASE_FEE_PCT,
  DISCRETION_BONUS_DISCOUNT_PCT,
  type HavenId,
  type OffshoreHavenDef,
} from '../data/offshoreHavens';
import { fmt, fmtTime } from '../theme/tokens';
import { useToast } from './ui';
import {
  Panel, Well, Btn3D, Slot3D, Bar3D, Icon3D, Surface3D, Input3D,
  T3D, Value, ValueSm, Caption, Label,
  type MaterialName,
} from './ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";
import { toNumberSafe } from '../lib/num';


function Chip({ label, material = 'slate' }: { label: string; material?: MaterialName }) {
  return (
    <Surface3D material={material} radius={8} depth={2} stroke={1.5} grow={false} contentStyle={s.chip}>
      <T3D localize variant="label" size={9} stroke={0}>{label}</T3D>
    </Surface3D>
  );
}

const InterpolCountdown = memo(function InterpolCountdown({ endsAt }: { endsAt: number }) {
  const now = useScreenNow(1000);
  const remaining = Math.max(0, endsAt - now);
  return (
    <ValueSm size={13} ink="bad">
      {fmtTime(remaining)}
    </ValueSm>
  );
});

interface HavenCardProps {
  def: OffshoreHavenDef;
  state?: {
    incorporatedAt: number;
    vaultBalance: number;
    routingPct: number;
    active: boolean;
  };
  isInquestActive: boolean;
  hourlyGrossIncome: number;
  economicPhase: string;
  activeHavensCount: number;
  onIncorporate: (id: HavenId) => void;
  onSetRouting: (id: HavenId, pct: number) => void;
  onDeposit: (id: HavenId, amount: number) => void;
  onWithdraw: (id: HavenId, amount: number) => void;
  canAffordLicense: boolean;
}

const HavenCard = memo(function HavenCard({
  def,
  state,
  isInquestActive,
  hourlyGrossIncome,
  economicPhase,
  activeHavensCount,
  onIncorporate,
  onSetRouting,
  onDeposit,
  onWithdraw,
  canAffordLicense,
}: HavenCardProps) {
  const [wireMode, setWireMode] = useState<'deposit' | 'withdraw'>('deposit');
  const [transferAmt, setTransferAmt] = useState('');
  const money = useGameStore(st => st.money);
  const now = useScreenNow(1000);

  const isIncorporated = !!state?.active;
  const currentRouting = state?.routingPct || 0;
  const vaultBalance = state?.vaultBalance || 0;
  const vaultPct = Math.min(1, vaultBalance / def.vaultCap);
  
  const { isExposed, timeRemaining } = getHavenTreatyStatus(def.id, now);
  const yieldMult = isExposed ? 0.5 : 1.0;
  const hourlyYield = Math.floor(vaultBalance * def.hourlyVaultYieldPct * yieldMult);
  const hourlyShielded = Math.floor(hourlyGrossIncome * currentRouting * yieldMult);

  let currentFeePct = BASE_REPATRIATION_FEE_PCT;
  if (economicPhase === 'recovery') {
    currentFeePct = RECOVERY_PHASE_FEE_PCT;
  }
  if (activeHavensCount >= 2) {
    currentFeePct = Math.max(0, currentFeePct - DISCRETION_BONUS_DISCOUNT_PCT);
  }

  const parsedAmount = Math.max(0, parseInt(transferAmt.replace(/[^0-9]/g, ''), 10) || 0);

  const handleQuickRouting = useCallback((fraction: number) => {
    onSetRouting(def.id, fraction);
  }, [def.id, onSetRouting]);

  const handleExecuteTransfer = useCallback(() => {
    if (parsedAmount <= 0) return;
    if (wireMode === 'deposit') {
      onDeposit(def.id, parsedAmount);
    } else {
      onWithdraw(def.id, parsedAmount);
    }
    setTransferAmt('');
  }, [def.id, onDeposit, onWithdraw, parsedAmount, wireMode]);

  const setMaxTransfer = useCallback(() => {
    if (wireMode === 'deposit') {
      const remainingCap = Math.max(0, def.vaultCap - vaultBalance);
      const availableCash = toNumberSafe(money);
      const maxPossible = Math.min(remainingCap, availableCash);
      setTransferAmt(String(Math.floor(maxPossible)));
    } else {
      setTransferAmt(String(Math.floor(vaultBalance)));
    }
  }, [def.vaultCap, money, vaultBalance, wireMode]);

  return (
    <Panel padding={12} headerTone={def.material} elevation="md">
      {/* Header */}
      <View style={s.rowBetween}>
        <View style={s.row}>
          <Slot3D
            size={46}
            material={def.material}
            icon={<Icon3D name={def.glyph} size={24} material={def.material} />}
          />
          <View style={s.shrink}>
            <View style={s.row}>
              <ValueSm size={15}>{def.flag} {def.name}</ValueSm>
              <Chip
                label={isIncorporated ? 'CHARTERED' : `${def.secrecyScore}% SECRECY`}
                material={isIncorporated ? 'green' : def.material}
              />
            </View>
            <Caption size={11}>{def.entityType} • {def.country}</Caption>
          </View>
        </View>
        {/* Treaty Clock */}
        <View style={s.alignEnd}>
          <Caption localize size={9}>{isExposed ? 'TREATY EXPOSED' : 'TREATY ACTIVE'}</Caption>
          <ValueSm size={11} ink={isExposed ? 'bad' : 'good'}>{fmtTime(timeRemaining)}</ValueSm>
        </View>
      </View>

      <Caption localize size={11} style={s.mt6} numberOfLines={2}>
        {def.desc}
      </Caption>

      {/* Strategic Perk Well */}
      <Well style={s.mt8} contentStyle={s.perkWellContent}>
        <View style={s.row}>
          <Slot3D size={26} material={def.material} icon={<Icon3D name="shield" size={14} material={def.material} flat />} />
          <View style={s.shrink}>
            <ValueSm localize size={12}>{def.perkTitle}</ValueSm>
            <Caption localize size={10}>{def.perkDesc}</Caption>
          </View>
        </View>
      </Well>

      {!isIncorporated ? (
        /* Unincorporated state */
        <View style={s.mt10}>
          <View style={s.rowBetween}>
            <Caption localize size={11}>Incorporation Fee:</Caption>
            <ValueSm size={12} ink="money">{fmt(def.licenseFee)}</ValueSm>
          </View>
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11}>Hourly Legal Retainer:</Caption>
            <ValueSm localize size={12}><GameLocalizedMessage message={"{{v1}}/hr"} values={{v1: (fmt(def.hourlyRetainer))}} /></ValueSm>
          </View>
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11}>Max Revenue Routing:</Caption>
            <ValueSm size={12}>{(def.maxRoutingPct * 100).toFixed(0)}%</ValueSm>
          </View>
          <View style={[s.rowBetween, s.mt2]}>
            <Caption localize size={11}>Offshore Vault Ceiling:</Caption>
            <ValueSm size={12}>{fmt(def.vaultCap)}</ValueSm>
          </View>

          <Btn3D
            label={`Charter Entity in ${def.name}`}
            sublabel={canAffordLicense ? fmt(def.licenseFee) : `Need ${fmt(def.licenseFee - toNumberSafe(money))}`}
            material={def.material}
            size="md"
            fullWidth
            muted={!canAffordLicense}
            disabled={!canAffordLicense}
            haptic="success"
            style={s.mt10}
            onPress={() => onIncorporate(def.id)}
          />
        </View>
      ) : (
        /* Incorporated State */
        <View style={s.mt10}>
          {/* Retainer & Routing Header */}
          <View style={s.rowBetween}>
            <Caption localize size={11}>Hourly Legal Retainer:</Caption>
            <ValueSm localize size={12} ink="bad"><GameLocalizedMessage message={"-{{v1}}/hr"} values={{v1: (fmt(def.hourlyRetainer))}} /></ValueSm>
          </View>

          {/* Revenue Routing Selector */}
          <View style={s.mt8}>
            <View style={s.rowBetween}>
              <Caption localize size={11}>Revenue Routed Offshore:</Caption>
              <ValueSm localize size={12} ink="good"><GameLocalizedMessage message={"{{v1}}% (${{v2}}/hr)"} values={{v1: ((currentRouting * 100).toFixed(0)), v2: (fmt(hourlyShielded))}} /></ValueSm>
            </View>

            <View style={s.routingButtonsRow}>
              {[0, def.maxRoutingPct * 0.33, def.maxRoutingPct * 0.66, def.maxRoutingPct].map(pct => {
                const isSelected = Math.abs(currentRouting - pct) < 0.01;
                const label = pct === 0 ? '0%' : pct === def.maxRoutingPct ? 'MAX' : `${Math.round(pct * 100)}%`;
                return (
                  <Btn3D
                    key={label}
                    label={label}
                    material={isSelected ? def.material : 'slate'}
                    size="sm"
                    style={s.flex1}
                    disabled={isInquestActive}
                    muted={isInquestActive}
                    haptic="tap"
                    onPress={() => handleQuickRouting(pct)}
                  />
                );
              })}
            </View>
          </View>

          {/* Vault Management */}
          <View style={s.mt10}>
            <View style={s.rowBetween}>
              <Caption localize size={11}>Offshore Vault Holding:</Caption>
              <ValueSm size={12} ink="money">{fmt(vaultBalance)} / {fmt(def.vaultCap)}</ValueSm>
            </View>
            <Bar3D value={vaultPct} material={def.material} style={s.mt4} />

            <View style={[s.rowBetween, s.mt4]}>
              <Caption localize size={10}><GameLocalizedMessage message={"Hourly Compound Yield (+{{v1}}%/hr):"} values={{v1: ((def.hourlyVaultYieldPct * 100).toFixed(2))}} /></Caption>
              <ValueSm localize size={11} ink="good"><GameLocalizedMessage message={"+{{v1}}/hr"} values={{v1: (fmt(hourlyYield))}} /></ValueSm>
            </View>

            {/* Wire Transfer Well */}
            <Well style={s.mt8} contentStyle={s.wireWellContent}>
              <View style={s.rowBetween}>
                <View style={s.row}>
                  <Btn3D
                    label="↓ Wire In"
                    size="sm"
                    material={wireMode === 'deposit' ? 'green' : 'slate'}
                    haptic="tap"
                    onPress={() => setWireMode('deposit')}
                  />
                  <Btn3D
                    label="↑ Repatriate"
                    size="sm"
                    material={wireMode === 'withdraw' ? 'gold' : 'slate'}
                    haptic="tap"
                    onPress={() => setWireMode('withdraw')}
                  />
                </View>

                <Btn3D
                  label="MAX"
                  size="sm"
                  material="slate"
                  haptic="tap"
                  onPress={setMaxTransfer}
                />
              </View>

              <View style={[s.row, s.mt6]}>
                <T3D variant="value" size={14} ink={wireMode === 'deposit' ? 'good' : 'money'}>$</T3D>
                <Input3D
                  style={s.input}
                  keyboardType="numeric"
                  placeholder="Amount"
                  value={transferAmt}
                  onChangeText={setTransferAmt}
                />
                <Btn3D
                  label={wireMode === 'deposit' ? 'Wire' : 'Transfer'}
                  size="sm"
                  material={wireMode === 'deposit' ? 'green' : 'gold'}
                  disabled={parsedAmount <= 0 || isInquestActive}
                  muted={parsedAmount <= 0 || isInquestActive}
                  haptic="success"
                  onPress={handleExecuteTransfer}
                />
              </View>
              {wireMode === 'withdraw' && (
                <Caption localize size={9} align="right" ink={currentFeePct === 0 ? 'good' : 'muted'}><GameLocalizedMessage message={"Repatriation Fee: {{v1}}%"} values={{v1: ((currentFeePct * 100).toFixed(0))}} /></Caption>
              )}
            </Well>
          </View>
        </View>
      )}
    </Panel>
  );
});

export const OffshoreTab = memo(function OffshoreTab() {
  const incorporatedHavens = useGameStore(st => st.incorporatedHavens || {});
  const globalSuspicion = useGameStore(st => st.globalSuspicion || 0);
  const interpolInvestigationEndsAt = useGameStore(st => st.interpolInvestigationEndsAt || 0);
  const money = useGameStore(st => st.money);
  const economicPhase = useGameStore(st => st.economicPhase);
  const incomePerSecond = useGameStore(st => st.incomePerSecond);
  const incorporateHaven = useGameStore(st => st.incorporateHaven);
  const setHavenRouting = useGameStore(st => st.setHavenRouting);
  const depositToOffshoreVault = useGameStore(st => st.depositToOffshoreVault);
  const withdrawFromOffshoreVault = useGameStore(st => st.withdrawFromOffshoreVault);
  const retainOffshoreCounsel = useGameStore(st => st.retainOffshoreCounsel);
  const appointNomineeDirectors = useGameStore(st => st.appointNomineeDirectors);
  const getOffshoreTaxShield = useGameStore(st => st.getOffshoreTaxShield);

  const toast = useToast();
  const now = useScreenNow(1000);
  const isInquestActive = interpolInvestigationEndsAt > now;

  const hourlyGrossIncome = Math.floor(toNumberSafe(incomePerSecond()) * 3600);

  // Financial aggregates
  const { totalOffshoreVault, totalHourlyRetainers, totalHourlyYield } = useMemo(() => {
    let vault = 0;
    let retainers = 0;
    let yields = 0;

    for (const [id, haven] of Object.entries(incorporatedHavens ?? {})) {
      if (!haven.active) continue;
      const def = OFFSHORE_HAVENS_CATALOG[id as HavenId];
      if (!def) continue;

      vault += haven.vaultBalance || 0;
      retainers += def.hourlyRetainer;
      yields += Math.floor((haven.vaultBalance || 0) * def.hourlyVaultYieldPct);
    }

    return {
      totalOffshoreVault: vault,
      totalHourlyRetainers: retainers,
      totalHourlyYield: yields,
    };
  }, [incorporatedHavens]);

  const taxShield = getOffshoreTaxShield ? getOffshoreTaxShield() : { totalShieldedPerHour: 0, effectiveTaxRateDiscount: 0 };

  const handleIncorporate = useCallback((havenId: HavenId) => {
    const res = incorporateHaven(havenId);
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'Jurisdiction Entity Incorporated',
        subtitle: `Charter registered in ${OFFSHORE_HAVENS_CATALOG[havenId]?.name}`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Incorporation Failed',
        subtitle: res.reason || 'Insufficient funds',
      });
    }
  }, [incorporateHaven, toast]);

  const handleSetRouting = useCallback((havenId: HavenId, pct: number) => {
    const res = setHavenRouting(havenId, pct);
    if (res.success) {
      toast.show({
        variant: 'info',
        title: 'Routing Adjusted',
        subtitle: `Offshore allocation set to ${(pct * 100).toFixed(0)}%`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Allocation Failed',
        subtitle: res.reason,
      });
    }
  }, [setHavenRouting, toast]);

  const handleDeposit = useCallback((havenId: HavenId, amount: number) => {
    const res = depositToOffshoreVault(havenId, amount);
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'Offshore Transfer Completed',
        subtitle: `${fmt(amount)} secured in ${OFFSHORE_HAVENS_CATALOG[havenId]?.name}`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Transfer Failed',
        subtitle: res.reason,
      });
    }
  }, [depositToOffshoreVault, toast]);

  const handleWithdraw = useCallback((havenId: HavenId, amount: number) => {
    const res = withdrawFromOffshoreVault(havenId, amount);
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'Assets Repatriated',
        subtitle: `${fmt(amount)} returned to operating cash`,
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Withdrawal Failed',
        subtitle: res.reason,
      });
    }
  }, [withdrawFromOffshoreVault, toast]);

  const handleRetainCounsel = useCallback(() => {
    const res = retainOffshoreCounsel();
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'Inquest Settled',
        subtitle: 'Emergency counsel filed immunity injunction. Accounts restored.',
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Retention Failed',
        subtitle: res.reason,
      });
    }
  }, [retainOffshoreCounsel, toast]);

  const handleAppointNominees = useCallback(() => {
    const res = appointNomineeDirectors();
    if (res.success) {
      toast.show({
        variant: 'success',
        title: 'Nominee Directors Chartered',
        subtitle: 'Ownership restructured. Global suspicion reduced by 35 points.',
      });
    } else {
      toast.show({
        variant: 'error',
        title: 'Restructure Failed',
        subtitle: res.reason,
      });
    }
  }, [appointNomineeDirectors, toast]);

  const suspicionColor: MaterialName =
    globalSuspicion >= 80 ? 'red' : globalSuspicion >= 40 ? 'gold' : 'green';
  const suspicionStatus =
    globalSuspicion >= 80
      ? 'CRITICAL / INQUEST IMMINENT'
      : globalSuspicion >= 40
      ? 'MONITORED / FINCEN RADAR'
      : 'COMPLIANT / LOW SUSPICION';

  return (
    <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      {/* ── FinCEN / Interpol Inquest Alert Banner ── */}
      {isInquestActive && (
        <Panel padding={14} elevation="lg" headerTone="red">
          <View style={s.rowBetween}>
            <View style={s.row}>
              <Slot3D size={38} material="red" icon={<Icon3D name="warning" size={20} material="red" />} />
              <View style={s.shrink}>
                <T3D localize variant="heading" size={15}>🚨 FinCEN / Interpol Inquest</T3D>
                <Caption localize size={11}>Aggressive offshore transfers flagged by international fiduciaries</Caption>
              </View>
            </View>
            <View style={s.alignEnd}>
              <InterpolCountdown endsAt={interpolInvestigationEndsAt} />
              <Label localize size={8}>INQUEST LOCK</Label>
            </View>
          </View>

          <Caption localize size={11} style={s.mt8}>
            Cross-border wires and routing reallocations are frozen. Retain international defense counsel to obtain an emergency sovereign injunction or wait out the statutory investigation.
          </Caption>

          <Btn3D
            label="Retain International Defense Counsel"
            sublabel={money.gte(COUNSEL_RETAINER_COST) ? fmt(COUNSEL_RETAINER_COST) : `Need ${fmt(COUNSEL_RETAINER_COST - toNumberSafe(money))}`}
            material="red"
            size="md"
            fullWidth
            muted={money.lt(COUNSEL_RETAINER_COST)}
            disabled={money.lt(COUNSEL_RETAINER_COST)}
            haptic="success"
            style={s.mt10}
            onPress={handleRetainCounsel}
          />
        </Panel>
      )}

      {/* Repatriation Window Banner */}
      {economicPhase === 'recovery' && (
        <Panel padding={14} elevation="lg" headerTone="green" style={s.mt10}>
          <View style={s.rowBetween}>
            <View style={s.row}>
              <Slot3D size={38} material="green" icon={<Icon3D name="money" size={20} material="green" />} />
              <View style={s.shrink}>
                <T3D localize variant="heading" size={15}>Repatriation Window Active</T3D>
                <Caption localize size={11}>Macroeconomic recovery phase has slashed domestic offshore transfer fees to 5%.</Caption>
              </View>
            </View>
          </View>
        </Panel>
      )}

      {/* ── Sovereign Capital Overview Panel ── */}
      <Panel padding={14} elevation="lg" headerTone="blue">
        <View style={s.rowBetween}>
          <View style={s.row}>
            <Slot3D size={42} material="blue" icon={<Icon3D name="globe" size={22} material="blue" />} />
            <View style={s.shrink}>
              <T3D localize variant="heading" size={15}>Sovereign Tax Havens</T3D>
              <Caption localize size={11}>Offshore shell networks & cross-border asset shields</Caption>
            </View>
          </View>
        </View>

        {/* Aggregate KPI Grid */}
        <View style={s.tileRow}>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value size={15} ink="good" numberOfLines={1} adjustsFontSizeToFit>{fmt(totalOffshoreVault)}</Value>
            <Label localize size={9} align="center">Total In Havens</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value localize size={15} ink="money" numberOfLines={1} adjustsFontSizeToFit><GameLocalizedMessage message={"-{{v1}}/hr"} values={{v1: (fmt(taxShield.totalShieldedPerHour))}} /></Value>
            <Label localize size={9} align="center">Tax Shielded</Label>
          </Well>
          <Well style={s.flex1} contentStyle={s.cell}>
            <Value localize
              size={15}
              ink={totalHourlyYield >= totalHourlyRetainers ? 'good' : 'warn'}
              numberOfLines={1}
              adjustsFontSizeToFit
            ><GameLocalizedMessage message={"{{v1}}{{v2}}/hr"} values={{v1: (totalHourlyYield >= totalHourlyRetainers ? '+' : ''), v2: (fmt(totalHourlyYield - totalHourlyRetainers))}} translateValues={["v1"]} /></Value>
            <Label localize size={9} align="center">Net Vault Flow</Label>
          </Well>
        </View>

        {/* Global Suspicion Meter */}
        <View style={s.mt10}>
          <View style={s.rowBetween}>
            <Caption localize size={11}>Global FinCEN Suspicion:</Caption>
            <View style={s.row}>
              <Chip label={suspicionStatus} material={suspicionColor} />
              <ValueSm size={12} ink={globalSuspicion >= 80 ? 'bad' : 'primary'}>
                {globalSuspicion.toFixed(1)} / 100
              </ValueSm>
            </View>
          </View>

          <Bar3D value={Math.min(1, globalSuspicion / 100)} material={suspicionColor} style={s.mt4} />

          {globalSuspicion > 5 && !isInquestActive && (
            <Btn3D
              label="Appoint Nominee Directors"
              sublabel={`-35 Suspicion · ${fmt(NOMINEE_DIRECTORS_COST)}`}
              material="gold"
              size="sm"
              fullWidth
              disabled={money.lt(NOMINEE_DIRECTORS_COST)}
              muted={money.lt(NOMINEE_DIRECTORS_COST)}
              haptic="tap"
              style={s.mt8}
              onPress={handleAppointNominees}
            />
          )}
        </View>
      </Panel>

      {/* ── Jurisdictions List ── */}
      <View style={s.sectionHeader}>
        <T3D localize variant="heading" size={14}><GameLocalizedMessage message={"International Financial Havens ({{v1}})"} values={{v1: (OFFSHORE_HAVENS_LIST.length)}} /></T3D>
        <Caption localize size={11}>Incorporate offshore shells to compress tax brackets and safeguard liquid wealth</Caption>
      </View>

      {OFFSHORE_HAVENS_LIST.map(def => {
        const havenState = incorporatedHavens[def.id];
        const canAfford = money.gte(def.licenseFee);
        const activeHavensCount = Object.values(incorporatedHavens ?? {}).filter(h => h.active).length;

        return (
          <HavenCard
            key={def.id}
            def={def}
            state={havenState}
            isInquestActive={isInquestActive}
            hourlyGrossIncome={hourlyGrossIncome}
            economicPhase={economicPhase}
            activeHavensCount={activeHavensCount}
            onIncorporate={handleIncorporate}
            onSetRouting={handleSetRouting}
            onDeposit={handleDeposit}
            onWithdraw={handleWithdraw}
            canAffordLicense={canAfford}
          />
        );
      })}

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
  perkWellContent: { padding: 8 },
  wireWellContent: { padding: 8, gap: 4 },
  routingButtonsRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  tileRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  cell: { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 4, gap: 2 },
  sectionHeader: { marginTop: 6, marginLeft: 4, gap: 2 },
  input: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: 'Fredoka_600SemiBold',
    fontSize: 14,
    padding: 0,
  },
  bottomPad: { height: 28 },
});
