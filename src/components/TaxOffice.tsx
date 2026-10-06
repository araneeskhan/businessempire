import React, { memo, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Check, FileCheck2, History, ReceiptText, Wallet } from 'lucide-react-native';
import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { useSkinThemeName } from '../theme/skinTheme';
import { inkFor } from '../theme/skin';
import { fmt, fmtTime } from '../theme/tokens';
import { taxPolicy } from '../store/taxOffice';
import { taxReviewQuote, TAX_REVIEW_MS } from '../data/taxFiling';
import { GARNISH_RATE, arrearsEtaMs } from '../data/tax';
import { useToast } from './ui/Toast';
import { AdRescueButton } from './AdRescueButton';
import { Panel, Well, Btn3D, Bar3D, Modal3D, Input3D, Icon3D, Label, Caption, BodyBold, Value, ValueSm, glyphOn } from './ui3d';

function FilingClock({ due }: { due: number }) {
  const now = useScreenNow(1000);
  return <View style={styles.clock}><Label size={8}>FILING CLOSES IN</Label><ValueSm size={12}>{fmtTime(Math.max(0, due - now))}</ValueSm></View>;
}

export const TaxOffice = memo(function TaxOffice() {
  const period = useGameStore(s => s.taxPeriod), balance = useGameStore(s => s.taxBillAmount);
  const due = useGameStore(s => s.taxDueAt), automatic = useGameStore(s => s.taxAutoPay);
  const streak = useGameStore(s => s.taxStreak), arrears = useGameStore(s => s.taxArrears);
  const receipts = useGameStore(s => s.taxReceipts), taxPaid = useGameStore(s => s.totalTaxPaid);
  const canPay = useGameStore(s => balance > 0 && s.money.gte(balance));
  const canClearDebt = useGameStore(s => arrears > 0 && s.money.gte(arrears));
  const reviewAffordable = useGameStore(s => s.money.gte(taxReviewQuote(s.taxBillAmount).fee));
  const counselBusy = useGameStore(s => !!s.complianceReview || !!s.activeLegalCase?.preparation);
  const [showReceipts, setShowReceipts] = useState(false);
  const [payment, setPayment] = useState<'filing' | 'debt' | null>(null);
  const [amount, setAmount] = useState('');
  const now = useScreenNow(1000), toast = useToast();
  const ink = inkFor(useSkinThemeName() === 'dark' ? 'dark' : 'light');
  const policy = taxPolicy(useGameStore.getState(), now), quote = taxReviewQuote(balance);
  const review = period?.review;
  const progress = review ? Math.min(1, Math.max(0, (now - review.startedAt) / TAX_REVIEW_MS)) : 0;
  const reviewStage = progress < 0.34 ? 'Gathering receipts' : progress < 0.72 ? 'Reconciling expense records' : 'Submitting filing records';
  const reviewDisabled = !!review || counselBusy || !reviewAffordable || balance < 1000 || now + TAX_REVIEW_MS >= due;
  const ips = useGameStore.getState().incomePerSecond().toNumber();
  const eta = arrearsEtaMs(arrears, ips);

  const pay = (target: 'filing' | 'debt', requested: number) => {
    const before = useGameStore.getState();
    if (!Number.isFinite(requested) || requested <= 0) { toast.show({ variant: 'warning', title: 'Enter a valid payment amount' }); return; }
    if (target === 'filing' && requested < 1) { toast.show({ variant: 'warning', title: 'Minimum filing payment is $1' }); return; }
    const ok = target === 'filing' ? before.payTax(requested) : before.payTaxArrears(requested) > 0;
    const after = useGameStore.getState();
    if (ok) {
      setPayment(null); setAmount('');
      const remaining = target === 'filing' ? after.taxBillAmount : after.taxArrears;
      toast.show({ variant: 'success', title: target === 'debt' && remaining === 0 ? 'Tax debt cleared' : 'Payment recorded',
        subtitle: remaining > 0 ? `${fmt(remaining)} remaining` : target === 'debt' ? 'Full operating income restored' : 'Accrued tax covered; deadline unchanged', dismissAfter: 1500 });
    } else toast.show({ variant: 'warning', title: 'Payment not made', subtitle: after.taxBillAmount === 0 && target === 'filing'
      ? 'This filing balance has already been settled' : 'Check your cash and current balance', dismissAfter: 1500 });
  };

  return <>
    <Panel title="Tax Office" headerTone="teal" padding={12} bodyStyle={styles.body}
      titleIcon={<Icon3D name="legal" size={18} material={glyphOn('teal')} flat />}
      titleRight={<FilingClock due={due} />}>
      <View style={styles.row}>
        <View style={styles.flex}><Label size={9}>ACCRUED FILING BALANCE</Label><Value size={25} ink="money">{fmt(balance)}</Value></View>
        <View style={styles.clock}><Label size={9}>COMPLIANCE STREAK</Label><ValueSm size={17} ink={streak > 0 ? 'good' : 'primary'}>{streak} filings</ValueSm></View>
      </View>
      {period?.legacy && <Caption size={10} ink="warn">Includes your carried assessment from the previous save.</Caption>}
      <Caption size={10} ink="good">Next compliant filing: Trust +{Math.min(5 + Math.floor((streak + 1) / 3), 12)}. Streak advances when the filing closes.</Caption>
      <Well contentStyle={styles.breakdown}>
        <Metric label="Operating profit booked" value={fmt(period?.earned ?? 0)} />
        <Metric label="Fronts + offshore sheltered" value={fmt(period?.sheltered ?? 0)} good />
        <Metric label="Tax assessed" value={fmt(period?.assessed ?? 0)} />
        <Metric label="Records credit" value={fmt(period?.credit ?? 0)} good />
        <Metric label="Paid this filing" value={fmt(period?.paid ?? 0)} good />
      </Well>
      <View style={styles.row}><Caption size={10} containerStyle={styles.flex}>Current rate {(policy.rate * 100).toFixed(1)}%</Caption>
        <Caption size={10}>{Math.round(policy.routing * 100)}% offshore routed</Caption></View>
      {(policy.governmentDiscount > 0 || policy.havenDiscount > 0 || policy.politicalDiscount > 0) && <Caption size={9}>
        Rate reductions: {Math.round(policy.governmentDiscount * 100)}% government / {Math.round(policy.havenDiscount * 100)}% haven / {Math.round(policy.politicalDiscount * 100)}% legislation
      </Caption>}
      <View style={styles.row}>
        <View style={styles.flex}><BodyBold size={12}>Automatic filing</BodyBold><Caption size={10}>Pays from cash at the deadline. Shortfalls become tax debt.</Caption></View>
        <Switch value={automatic} onValueChange={enabled => {
          useGameStore.getState().setTaxAutoPay(enabled);
          toast.show({ variant: 'info', title: enabled ? 'Automatic filing enabled' : 'Manual filing selected', dismissAfter: 1500 });
        }} accessibilityLabel="Automatic tax filing" trackColor={{ false: '#778B85', true: '#258C6B' }} thumbColor="#FFFFFF" />
      </View>
      <View style={styles.row}>
        <Btn3D label="Pay accrued tax" material="blue" size="sm" style={styles.flex} disabled={!canPay}
          icon={<Wallet size={15} color="#FFFFFF" />} onPress={() => pay('filing', useGameStore.getState().taxBillAmount)} />
        <Btn3D label="Part Pay" material="steel" size="sm" disabled={balance <= 0}
          onPress={() => { setPayment('filing'); setAmount(''); }} />
      </View>
      {!automatic && balance > 0 && <Caption size={10} ink="warn">Unpaid filing balance attracts a 20% late fee at the deadline.</Caption>}

      <View style={styles.section}>
        <View style={styles.row}><FileCheck2 size={18} color={ink.muted} /><BodyBold size={13} containerStyle={styles.flex}>Records Reconciliation</BodyBold>
          {review?.completed && <Check size={17} color={ink.good} />}</View>
        {review && !review.completed ? <>
          <Caption size={11}>{reviewStage}</Caption>
          <Bar3D value={progress} material="teal" height={12} animate={false} />
          <View style={styles.row}><Caption size={10} containerStyle={styles.flex}>Credit up to {fmt(review.maximumCredit)}</Caption>
            <ValueSm size={11}>{fmtTime(Math.max(0, review.completesAt - now))}</ValueSm></View>
        </> : review?.completed ? <Caption size={11} ink="good">{fmt(period?.credit ?? 0)} credited to this filing.</Caption> : <>
          <View style={styles.row}><Caption size={10} containerStyle={styles.flex}>Credit up to {fmt(quote.maximumCredit)} / Fee {fmt(quote.fee)}</Caption>
            <ValueSm size={11} ink="good">Save up to {fmt(quote.saving)}</ValueSm></View>
          <Btn3D label="Reconcile Records" icon={<FileCheck2 size={15} color="#FFFFFF" />} material="gold" size="sm"
            fullWidth disabled={reviewDisabled} onPress={() => {
              const result = useGameStore.getState().startTaxReview();
              toast.show(result.ok ? { variant: 'success', title: 'Records review started', subtitle: 'Counsel has the filing', dismissAfter: 1500 }
                : { variant: 'warning', title: 'Review unavailable', subtitle: result.reason, dismissAfter: 1500 });
            }} />
          {balance < 1000 && <Caption size={9}>Available from {fmt(1000)} of accrued filing tax.</Caption>}
          {balance >= 1000 && reviewDisabled && <Caption size={9} ink="warn">{counselBusy ? 'Counsel is assigned to another case.'
            : now + TAX_REVIEW_MS >= due ? 'This filing closes before a review can finish.' : 'Cash does not cover the records fee.'}</Caption>}
        </>}
      </View>
      {balance > 0 && <AdRescueButton boost="taxExtension" label="Extend Filing by 24 Hours" size="sm"
        canRun={due > now} blockedLabel="Filing is closing" successTitle="Filing extended"
        successSubtitle="Deadline moved by 24 hours. Accrued tax and existing debt remain payable." />}
      <Btn3D label={showReceipts ? 'Hide Filing Receipts' : 'Filing Receipts'} icon={<History size={15} color="#FFFFFF" />}
        material="steel" size="sm" fullWidth onPress={() => setShowReceipts(value => !value)} />
      {showReceipts && <View style={styles.history}>
        <Metric label="Total tax collected" value={fmt(taxPaid)} />
        {receipts.length === 0 ? <Caption size={11}>No closed filings yet.</Caption> : receipts.slice(0, 5).map(receipt => <View key={receipt.id} style={styles.receipt}>
          <ReceiptText size={18} color={ink.muted} /><View style={styles.flex}>
            <BodyBold size={11}>{receipt.status === 'automatic' ? 'Automatically filed' : receipt.status === 'debt' ? 'Balance moved to debt' : receipt.status === 'late' ? 'Collected late' : 'Filed on time'}</BodyBold>
            <Caption size={9}>{new Date(receipt.filedAt).toLocaleString()} / Paid {fmt(receipt.paid)}</Caption>
            {(receipt.penalty > 0 || receipt.credit > 0 || receipt.debt > 0) && <Caption size={9}>
              {receipt.credit > 0 ? `Credit ${fmt(receipt.credit)} / ` : ''}{receipt.penalty > 0 ? `Fee ${fmt(receipt.penalty)} / ` : ''}{receipt.debt > 0 ? `Debt ${fmt(receipt.debt)}` : 'Settled'}
            </Caption>}
          </View>
        </View>)}
      </View>}
    </Panel>

    {arrears > 0 && <Panel title="Tax Recovery" headerTone="red" padding={12} bodyStyle={styles.body}>
      <View style={styles.row}><View style={styles.flex}><Label size={9}>OUTSTANDING DEBT</Label><Value size={23} ink="bad">{fmt(arrears)}</Value></View>
        <View style={styles.clock}><Label size={9}>WITHHELD TOWARD DEBT</Label><ValueSm size={15}>Up to {GARNISH_RATE * 100}%</ValueSm></View></View>
      <Caption size={11}>{Number.isFinite(eta) ? `Estimated recovery: ${fmtTime(eta)}` : 'Recovery resumes when operating income returns.'}</Caption>
      <View style={styles.row}><Btn3D label="Clear Tax Debt" icon={<Wallet size={15} color="#FFFFFF" />} material="green" size="sm" style={styles.flex}
        disabled={!canClearDebt} onPress={() => pay('debt', useGameStore.getState().taxArrears)} />
        <Btn3D label="Part Pay" material="steel" size="sm" onPress={() => { setPayment('debt'); setAmount(''); }} /></View>
    </Panel>}

    <Modal3D visible={payment !== null} title={payment === 'debt' ? 'Repay Tax Debt' : 'Partial Tax Payment'}
      onClose={() => setPayment(null)} maxWidth={420}>
      <View style={styles.body}><Metric label="Outstanding" value={fmt(payment === 'debt' ? arrears : balance)} />
        <Input3D value={amount} onChangeText={value => setAmount(value.replace(/[^0-9.]/g, ''))}
          placeholder="Payment amount" keyboardType="decimal-pad" maxLength={18} accessibilityLabel="Tax payment amount" />
        <Btn3D label="Pay Amount" material="blue" fullWidth disabled={!Number.isFinite(Number(amount)) || Number(amount) <= 0}
          onPress={() => { if (payment) pay(payment, Number(amount)); }} />
      </View>
    </Modal3D>
  </>;
});

function Metric({ label, value, good = false }: { label: string; value: string; good?: boolean }) {
  return <View style={styles.row}><Caption size={11} containerStyle={styles.flex}>{label}</Caption><ValueSm size={12} ink={good ? 'good' : 'primary'}>{value}</ValueSm></View>;
}
const styles = StyleSheet.create({
  body: { gap: 10 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 0 }, clock: { alignItems: 'flex-end', gap: 2 },
  breakdown: { padding: 10, gap: 7 }, section: { gap: 8, paddingTop: 5 },
  history: { gap: 10 }, receipt: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 5 },
});
