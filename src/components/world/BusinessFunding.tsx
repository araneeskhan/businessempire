/**
 * Treasury › "Fund from your businesses" — the link that makes the online army
 * grow with the empire. Business cash buys war credits and supplies at the
 * Empire HQ price (data/worldFunding.ts); the server grants them within its
 * own caps (supabase/world_business_funding.sql).
 *
 * Order of operations (the safety argument):
 *   1. fundingIssue() refuses early anything the server would reject.
 *   2. Cash is debited locally.
 *   3. The command runs; retries reuse the same request id, so the server never
 *      grants twice.
 *   4. If the server refuses, the cash is refunded (refundToBusiness never counts as income).
 */
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Building2 } from 'lucide-react-native';
import { Btn3D, Caption, ValueSm, Well } from '../ui3d';
import { t, translateLabel } from '../../i18n';
import { fmt } from '../../theme/tokens';
import { useGameStore } from '../../store/gameStore';
import type { WorldSnapshot } from '../../data/world';
import { FUNDING_PRESETS, creditPrice, fundingIssue, fundingQuote } from '../../data/worldFunding';
import type { MilitaryAction } from './WorldWarRoom';
import { toNumberSafe } from '../../lib/num';

export function BusinessFunding({ snapshot, busy, onAction }: { snapshot?: WorldSnapshot; busy: boolean; onAction: MilitaryAction }) {
  const hqLevel = useGameStore(s => s.hqLevel);
  // Rounded to the dollar so the panel re-renders when affordability can change, not every tick.
  const cash = useGameStore(s => Math.floor(toNumberSafe(s.money)));
  const [choice, setChoice] = useState(1);
  const account = snapshot?.account;
  if (!snapshot?.business_funding || !account) return null;

  const preset = FUNDING_PRESETS[choice] ?? FUNDING_PRESETS[0];
  const quote = fundingQuote(hqLevel, preset.credits, preset.supplies);
  const issue = fundingIssue({ quote, cash, treasury: account.credits, escrow: account.escrow_credits, supplies: account.supplies });

  const fund = async () => {
    const store = useGameStore.getState();
    if (issue || !store.payFromBusiness(quote.cash)) return;
    const ok = await onAction('business_funding', { credits: quote.credits, supplies: quote.supplies }, translateLabel('War chest funded'));
    if (!ok) useGameStore.getState().refundToBusiness(quote.cash);
  };

  return <Well contentStyle={styles.body}>
    <View style={styles.row}><Building2 color="#2F7D5B" size={17} /><ValueSm localize size={14}>Fund from your businesses</ValueSm></View>
    <Caption size={11}>{t('Your HQ level sets the price: {{v1}} per war credit. Bigger empire, bigger army.', { v1: fmt(creditPrice(hqLevel)) })}</Caption>
    <View style={styles.presets}>
      {FUNDING_PRESETS.map((p, i) => <Btn3D key={i} size="xs" material={i === choice ? 'teal' : 'slate'}
        label={p.credits ? t('{{v1}} credits', { v1: p.credits.toLocaleString() }) : t('{{v1}} supplies', { v1: p.supplies })}
        onPress={() => setChoice(i)} />)}
    </View>
    {issue && <Caption size={11} ink="warn">{translateLabel(issue)}</Caption>}
    <Btn3D label={t('Pay {{v1}} from business cash', { v1: fmt(quote.cash) })} disabled={busy || !!issue}
      size="sm" fullWidth material="green" onPress={() => { void fund(); }} />
    <Caption localize size={10} ink="muted">Daily limit: 10,000 credits and 400 supplies.</Caption>
  </Well>;
}

const styles = StyleSheet.create({
  body: { gap: 7, padding: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  presets: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
