/**
 * The loan desk — borrow against INCOME, repay, and see what is owed.
 *
 * It lived inside the Profile sheet, which is the one place nobody goes to
 * manage money. It now sits under "What you owe" in Portfolio › Ledger, beside
 * the debt it creates, and the bell's loan rows already point there. Profile
 * keeps a one-line debt summary that links here.
 *
 * Each section subscribes for itself (money and the 1s clock live in the
 * smallest component that shows them), so the Ledger around it never
 * re-renders on a cash tick.
 */
import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';

import { useGameStore, LOAN_TIERS } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { fmt, fmtTime } from '../theme/tokens';
import { useToast } from './ui';
import { Panel, Btn3D, Slot3D, Icon3D, ValueSm, Caption, materialForColor } from './ui3d';
import {
  MAX_LOANS_PER_HOUR, getRecentLoanTimestamps, getTimeUntilNextLoan,
  loanPrincipal, loanTotalDue, loanDueAt, canTakeTier, LOAN_GARNISH_RATE,
} from '../data/loans';
import { LocalizedMessage as GameLocalizedMessage } from '../i18n/LocalizedText';
import { LocalizedMessage as GameLocalizedMessage2 } from '../i18n/LocalizedText';
import { toNumberSafe } from '../lib/num';

const EMPTY_TIMESTAMPS: number[] = [];

// ─────────────────────────────────────────────────────────────────────────────
// MEMOIZED ACTIVE DEBT SECTION (Isolates money cash ticks)
// ─────────────────────────────────────────────────────────────────────────────
const ActiveDebtSection = React.memo(function ActiveDebtSection() {
  const loans = useGameStore(s => s.loans);
  const repayLoan = useGameStore(s => s.repayLoan);
  const toast = useToast();
  const money = useGameStore(s => s.money);
  const now = useScreenNow(30_000);
  const totalDebt = useMemo(() => loans.reduce((sum, l) => sum + l.totalDue, 0), [loans]);

  if (totalDebt <= 0) return null;

  return (
    <Panel flush title="Active Debt" titleIcon={<Icon3D name="warning" size={20} material="red" />}
      headerTone="red" style={s.sectionHead}>
      <Panel.Row first>
        <View style={s.rowBetween}>
          <Caption localize size={13}>Total outstanding</Caption>
          <ValueSm size={15} ink="bad">{fmt(totalDebt)}</ValueSm>
        </View>
      </Panel.Row>

      {loans.map(loan => {
        const tier     = LOAN_TIERS.find(t => t.id === loan.tierId);
        const canRepay = money.gte(loan.totalDue);
        return (
          <Panel.Row key={loan.id}>
            <View style={s.rowGap}>
              <View style={s.shrink}>
                <ValueSm localize size={13}><GameLocalizedMessage2 message={"{{v1}} · owe {{v2}}"} values={{v1: (tier?.name ?? 'Loan'), v2: (fmt(loan.totalDue))}} /></ValueSm>
                {loan.overdue
                  ? <Caption localize size={11} ink="bad"><GameLocalizedMessage2 message={"Overdue · {{v1}}% of income withheld"} values={{v1: (Math.round(LOAN_GARNISH_RATE * 100))}} /></Caption>
                  : <Caption localize size={11}><GameLocalizedMessage2 message={"Due in {{v1}} · collected from cash"} values={{v1: (fmtTime(Math.max(0, loanDueAt(loan) - now)))}} /></Caption>}
                {!canRepay && (
                  <Caption localize size={11}><GameLocalizedMessage2 message={"Short by {{v1}}"} values={{v1: (fmt(loan.totalDue - toNumberSafe(money)))}} /></Caption>
                )}
              </View>
              <Btn3D
                label={canRepay ? 'Repay' : 'No Funds'}
                material="green" size="sm" muted={!canRepay} disabled={!canRepay}
                onPress={() => {
                  const ok = repayLoan(loan.id);
                  toast.show(ok ? { variant: 'success', title: 'Loan repaid', subtitle: `${tier?.name ?? 'Loan'} cleared` }
                    : { variant: 'warning', title: 'Repayment declined', subtitle: 'Your available cash or loan balance changed' });
                }}
              />
            </View>
          </Panel.Row>
        );
      })}
    </Panel>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// MEMOIZED LOANS SECTION (Isolated clock ticker to keep profile modal buttery-smooth)
// ─────────────────────────────────────────────────────────────────────────────
const LoansSection = React.memo(function LoansSection() {
  const loans = useGameStore(s => s.loans);
  const recentLoanTimestamps = useGameStore(s => s.recentLoanTimestamps ?? EMPTY_TIMESTAMPS);
  const takeLoan = useGameStore(s => s.takeLoan);
  const toast = useToast();
  const now = useScreenNow(1000);
  const ips = useGameStore(s => toNumberSafe(s.incomePerSecond()));
  const recent = getRecentLoanTimestamps(recentLoanTimestamps, now);
  const remainingThisHour = Math.max(0, MAX_LOANS_PER_HOUR - recent.length);
  const msUntilNext = getTimeUntilNextLoan(recentLoanTimestamps, now);
  const timerStr = msUntilNext > 0 ? fmtTime(msUntilNext) : '';

  const atActiveCap = loans.length >= MAX_LOANS_PER_HOUR;
  const isHourlyCapped = remainingThisHour === 0;

  return (
    <Panel
      flush
      title="Commercial Loans"
      headerTone="blue"
      titleIcon={<Icon3D name="briefcase" size={18} material="blue" />}
      titleRight={
        <Caption localize size={11} ink={isHourlyCapped || atActiveCap ? 'warn' : 'soft'}>
          {isHourlyCapped ? <GameLocalizedMessage message={"Limit 0/{{v1}}"} values={{v1: (MAX_LOANS_PER_HOUR)}} /> : <GameLocalizedMessage message={"{{v1}}/{{v2}} available"} values={{v1: (remainingThisHour), v2: (MAX_LOANS_PER_HOUR)}} />}
        </Caption>
      }
      style={s.sectionHead}
    >
      {isHourlyCapped ? (
        <Panel.Row first>
          <View style={s.rowGap}>
            <Slot3D size={34} material="gold" icon={<Icon3D name="clock" size={17} material="gold" />} />
            <View style={s.shrink}>
              <ValueSm localize size={13} ink="money">Hourly Limit Reached (4/4)</ValueSm>
              <Caption localize size={11} ink="warn"><GameLocalizedMessage2 message={"Next loan available in {{v1}}"} values={{v1: (timerStr)}} /></Caption>
            </View>
          </View>
        </Panel.Row>
      ) : atActiveCap ? (
        <Panel.Row first>
          <View style={s.rowGap}>
            <Slot3D size={34} material="red" icon={<Icon3D name="warning" size={17} material="red" />} />
            <View style={s.shrink}>
              <ValueSm localize size={13} ink="bad">Active Loan Limit (4/4)</ValueSm>
              <Caption localize size={11}>Repay an existing loan above to borrow more.</Caption>
            </View>
          </View>
        </Panel.Row>
      ) : null}

      {LOAN_TIERS.map((tier, i) => {
        const amount = loanPrincipal(tier, ips);
        const taken = !canTakeTier(loans, tier.id);
        const disabled = taken || atActiveCap || isHourlyCapped || amount <= 0;
        const totalDue = loanTotalDue(tier, amount);
        const btnLabel = taken
          ? 'Active'
          : atActiveCap
          ? 'At Cap'
          : isHourlyCapped
          ? 'Wait'
          : amount <= 0
          ? 'Need income'
          : 'Borrow';

        return (
          <Panel.Row
            key={tier.id}
            first={i === 0 && !isHourlyCapped && !atActiveCap}
            style={disabled ? s.dimRow : undefined}
          >
            <View style={s.rowGap}>
              <Slot3D
                size={36}
                material={materialForColor(tier.color, 'blue')}
                icon={<Icon3D name="briefcase" size={17} material={materialForColor(tier.color, 'blue')} />}
              />
              <View style={s.shrink}>
                <ValueSm localize size={14}>{tier.name}</ValueSm>
                <Caption localize size={11} numberOfLines={2}><GameLocalizedMessage2 message={"Borrow {{v1}} · repay {{v2}} within 4h ({{v3}}%)"} values={{v1: (fmt(amount)), v2: (fmt(totalDue)), v3: ((tier.interestRate * 100).toFixed(0))}} /></Caption>
              </View>
              <Btn3D
                label={btnLabel}
                material={disabled ? 'slate' : 'blue'}
                size="sm"
                disabled={disabled}
                onPress={() => {
                  const ok = takeLoan(tier.id);
                  if (ok) {
                    toast.show({
                      variant: 'success',
                      title: `${tier.name} approved`,
                      subtitle: `${fmt(amount)} deposited`,
                    });
                  } else if (isHourlyCapped) {
                    toast.show({
                      variant: 'error',
                      title: 'Hourly Limit (4/4)',
                      subtitle: `Max 4 loans per hour. Next loan available in ${timerStr}`,
                    });
                  } else {
                    toast.show({
                      variant: 'error',
                      title: 'Loan declined',
                      subtitle: 'One loan of each kind at a time, and you need income',
                    });
                  }
                }}
              />
            </View>
          </Panel.Row>
        );
      })}
    </Panel>
  );
});


/** Debt first (it is the urgent half), then the borrowing desk. */
export const LoanDesk = React.memo(function LoanDesk() {
  return <View style={s.desk}><ActiveDebtSection /><LoansSection /></View>;
});

const s = StyleSheet.create({
  desk: { gap: 12 },
  sectionHead: { marginTop: 6 },
  shrink: { flex: 1, minWidth: 0 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dimRow: { opacity: 0.45 },
});
