import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { Icons, type IconName } from '../theme/icons';
import { EmojiIcon } from './ui';
import { CRIME_CATALOG } from '../data/crimes';
import { CRIME_ITEMS, CRAFTED_ITEMS } from '../data/crimeItems';
import { playSfx } from '../lib/audio';
import { haptics } from '../theme/haptics';
import { AdRescueButton } from './AdRescueButton';
import {
  Modal3D, Well, Btn3D, Slot3D,
  Value, ValueSm, Caption, Label,
  inkOnDark, type MaterialName, type InkRole,
} from './ui3d';

type Outcome = 'success' | 'busted' | 'slipped' | 'blocked';

export interface CrimeResult {
  crimeId:      string;
  outcome:      Outcome;
  payout:       number;
  clean:        number;
  dirty:        number;
  xpGained:     number;
  loot:         { itemId: string; qty: number }[];
  witnessed:    boolean;
  witnessCount: number;
  finePaid:     number;
  dirtyLost:    number;
  repLost:      number;
  heatGained:   number;
  cooldownMin:  number;
}

interface Props {
  result: CrimeResult | null;
  onDismiss: () => void;
}

const OUTCOME_CONFIG: Record<Outcome, {
  material: MaterialName; icon: IconName; headline: string; sub: string;
}> = {
  success: { material: 'green', icon: 'success', headline: 'Job Done',     sub: 'You got away clean.' },
  busted:  { material: 'red',   icon: 'wanted',  headline: 'Busted',       sub: 'Cops got you. Lawyer up.' },
  slipped: { material: 'gold',  icon: 'warning', headline: 'Slipped Away', sub: 'Job failed — but you ran.' },
  blocked: { material: 'slate', icon: 'info',    headline: 'Blocked',      sub: '' },
};

function money(val: number) {
  return '$' + val.toLocaleString();
}

/** One label/value line inside a Well. */
function Row({ label, value, ink = 'primary', icon }: {
  label: string; value: string; ink?: InkRole; icon?: IconName;
}) {
  const Ic = icon ? Icons[icon] : null;
  return (
    <View style={s.row}>
      {Ic && <Ic size={15} color={inkOnDark.soft} />}
      <Caption size={13} containerStyle={s.shrink} style={s.shrink} numberOfLines={1}>{label}</Caption>
      <ValueSm size={14} ink={ink}>{value}</ValueSm>
    </View>
  );
}

/** Headline callout — witnesses, lockout. */
function Callout({ icon, title, sub, material }: {
  icon: IconName; title: string; sub: string; material: MaterialName;
}) {
  const Ic = Icons[icon];
  return (
    <Well contentStyle={s.callout}>
      <Slot3D size={38} material={material} icon={<Ic size={18} color="#FFFFFF" />} />
      <View style={s.shrink}>
        <ValueSm size={13}>{title}</ValueSm>
        <Caption size={11}>{sub}</Caption>
      </View>
    </Well>
  );
}

export function CrimeResultModal({ result, onDismiss }: Props) {
  const outcome = result?.outcome;

  useEffect(() => {
    if (!outcome || outcome === 'blocked') return;
    if (outcome === 'success') {
      haptics.success();
      playSfx('success');
    } else {
      haptics.error();
      playSfx('fail');
    }
  }, [outcome, result?.crimeId]);

  if (!result || result.outcome === 'blocked') return null;

  const crime = CRIME_CATALOG.find(c => c.id === result.crimeId);
  const cfg   = OUTCOME_CONFIG[result.outcome];
  const Ic    = Icons[cfg.icon];

  const getItemName = (id: string) =>
    (CRIME_ITEMS as any[]).find(i => i.id === id)?.name
    ?? (CRAFTED_ITEMS as any[]).find(i => i.id === id)?.name
    ?? id;

  return (
    <Modal3D
      visible={!!result}
      onClose={onDismiss}
      title={cfg.headline}
      titleIcon={<Ic size={20} color="#FFFFFF" />}
      headerTone={cfg.material}
      tone="steel"
      scrollable
      maxWidth={400}
      footer={<Btn3D label="Continue" material={cfg.material} size="lg" fullWidth onPress={onDismiss} />}
    >
      {/* Hero */}
      <View style={s.hero}>
        <Slot3D
          size={68}
          material={cfg.material}
          icon={<EmojiIcon emoji={crime?.emoji ?? '🔫'} size={32} color="#FFFFFF" fallback="crosshair" />}
        />
        <Value size={17} align="center">{crime?.name ?? 'Unknown Job'}</Value>
        <Caption align="center">{cfg.sub}</Caption>
      </View>

      {result.outcome === 'success' && (
        <>
          <Label>Earnings</Label>
          <Well contentStyle={s.well}>
            <Row label="Total Payout" value={money(result.payout)} ink="money" icon="money" />
            {result.clean > 0 && <Row label="Clean Cash" value={money(result.clean)} ink="good" />}
            {result.dirty > 0 && <Row label="Dirty Money" value={money(result.dirty)} ink="warn" />}
          </Well>

          <Label>Stats</Label>
          <Well contentStyle={s.well}>
            <Row label="XP Gained"      value={`+${result.xpGained}`}              ink="good" icon="sparkles" />
            <Row label="Heat Generated" value={`+${result.heatGained.toFixed(1)}`} ink="bad"  icon="heat" />
          </Well>

          {result.witnessed && (
            <>
              <Label>Witnesses</Label>
              <Callout
                icon="users"
                material="gold"
                title={`${result.witnessCount} witness${result.witnessCount > 1 ? 'es' : ''} spotted you`}
                sub="Go to the Overview tab to deal with them."
              />
            </>
          )}

          <Label>Loot Grabbed</Label>
          {result.loot.length > 0 ? (
            <Well contentStyle={s.well}>
              {result.loot.map(l => (
                <Row key={l.itemId} label={getItemName(l.itemId)} value={`×${l.qty}`} ink="money" />
              ))}
            </Well>
          ) : (
            <Well contentStyle={s.emptyWell}>
              <Caption align="center">No loot this time</Caption>
            </Well>
          )}
        </>
      )}

      {result.outcome === 'busted' && (
        <>
          <Label>Penalties</Label>
          <Well contentStyle={s.well}>
            <Row label="Fine Paid" value={`-${money(result.finePaid)}`} ink="bad" icon="money" />
            {result.dirtyLost > 0 && (
              <Row label="Dirty Cash Seized" value={`-${money(result.dirtyLost)}`} ink="bad" icon="locked" />
            )}
            <Row label="Reputation Hit" value={`-${result.repLost}`}               ink="warn" icon="incomeDown" />
            <Row label="Heat Generated" value={`+${result.heatGained.toFixed(1)}`} ink="bad"  icon="heat" />
          </Well>

          <Label>Lockout</Label>
          <Callout
            icon="clock"
            material="red"
            title={`In custody for ${result.cooldownMin} min`}
            sub="Post bail or hire a lawyer from Overview."
          />
          {/* The sentence runs out on its own — this only buys back the wait,
              and never the fine, which was taken when the job resolved. */}
          <AdRescueButton
            boost="bailout"
            material="blue"
            label="Emergency lawyer — walk out now"
            sublabel="Clears the lockout"
            successTitle="Released"
            successSubtitle="Your lawyer got the hold dropped. Back on the street."
            onGranted={onDismiss}
          />

          <Label>Stats</Label>
          <Well contentStyle={s.well}>
            <Row label="XP Gained" value={`+${result.xpGained}`} ink="good" icon="sparkles" />
          </Well>
        </>
      )}

      {result.outcome === 'slipped' && (
        <>
          <Label>Costs</Label>
          <Well contentStyle={s.well}>
            <Row label="Cover-up Expenses" value={`-${money(result.finePaid)}`}      ink="warn" icon="money" />
            <Row label="Reputation Damage" value={`-${result.repLost}`}               ink="warn" icon="incomeDown" />
            <Row label="Heat Generated"    value={`+${result.heatGained.toFixed(1)}`} ink="bad"  icon="heat" />
          </Well>

          <Label>Stats</Label>
          <Well contentStyle={s.well}>
            <Row label="XP Gained" value={`+${result.xpGained}`} ink="good" icon="sparkles" />
          </Well>
        </>
      )}
    </Modal3D>
  );
}

const s = StyleSheet.create({
  shrink: { flex: 1, minWidth: 0 },
  hero:   { alignItems: 'center', gap: 6 },

  well:      { paddingHorizontal: 12, paddingVertical: 8 },
  emptyWell: { paddingVertical: 12, paddingHorizontal: 12 },
  row:       { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },

  callout: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
});
