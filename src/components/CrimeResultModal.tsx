import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { CRIME_CATALOG } from '../data/crimes';
import { CRIME_ITEMS, CRAFTED_ITEMS } from '../data/crimeItems';
import { playSfx } from '../lib/audio';
import { haptics } from '../theme/haptics';
import { AdRescueButton } from './AdRescueButton';
import {
  Modal3D, Well, Btn3D, Slot3D, Icon3D,
  Value, ValueSm, Caption, Label,
  type GlyphName, type MaterialName, type InkRole,
} from './ui3d';

type Outcome = 'success' | 'busted' | 'slipped' | 'blocked';

export interface CrimeResult {
  crimeId:      string;
  outcome:      Outcome;
  payout:       number;
  clean:        number;
  dirty:        number;
  xpGained:     number;
  materialsGained?: number;
  fuelGained?:  number;
  loot:         { itemId: string; qty: number }[];
  witnessed:    boolean;
  witnessCount: number;
  finePaid:     number;
  dirtyLost:    number;
  repLost:      number;
  heatGained:   number;
  cooldownMin:  number;
  briefing?: { successRate: number; arrestChance: number; energySpent: number; policeIntel: number; wantedPenalty: number };
}

interface Props {
  result: CrimeResult | null;
  onDismiss: () => void;
}

const OUTCOME_CONFIG: Record<Outcome, {
  material: MaterialName; icon: GlyphName; headline: string; sub: string;
}> = {
  success: { material: 'green', icon: 'shield',  headline: 'Job Done',     sub: 'Job completed without witnesses.' },
  busted:  { material: 'red',   icon: 'locked',  headline: 'Busted',       sub: 'The job failed and you were arrested.' },
  slipped: { material: 'gold',  icon: 'warning', headline: 'Slipped Away', sub: 'Job failed — but you ran.' },
  blocked: { material: 'slate', icon: 'speech',  headline: 'Blocked',      sub: '' },
};

function money(val: number) {
  return '$' + val.toLocaleString();
}

/** One label/value line inside a Well. */
function Row({ label, value, ink = 'primary', icon }: {
  label: string; value: string; ink?: InkRole; icon?: GlyphName;
}) {
  return (
    <View style={s.row}>
      {icon && <Icon3D name={icon} size={15} material="steel" flat />}
      <Caption localize size={13} containerStyle={s.shrink}>{label}</Caption>
      <ValueSm size={14} ink={ink} containerStyle={s.rowValue}>{value}</ValueSm>
    </View>
  );
}

/** Headline callout — witnesses, lockout. */
function Callout({ icon, title, sub, material }: {
  icon: GlyphName; title: string; sub: string; material: MaterialName;
}) {
  return (
    <Well contentStyle={s.callout}>
      <Slot3D size={38} material={material} icon={<Icon3D name={icon} size={18} material="paper" flat />} />
      <View style={s.shrink}>
        <ValueSm localize size={13}>{title}</ValueSm>
        <Caption localize size={11}>{sub}</Caption>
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

  const getItemName = (id: string) =>
    (CRIME_ITEMS as any[]).find(i => i.id === id)?.name
    ?? (CRAFTED_ITEMS as any[]).find(i => i.id === id)?.name
    ?? id;

  return (
    <Modal3D
      visible={!!result}
      onClose={onDismiss}
      title={cfg.headline}
      titleIcon={<Icon3D name={cfg.icon} size={20} material="paper" flat />}
      headerTone={cfg.material}
      scrollable
      maxWidth={400}
      footer={<Btn3D label="Continue" material={cfg.material} size="lg" fullWidth onPress={onDismiss} />}
    >
      {/* Hero */}
      <View style={s.hero}>
        <Slot3D
          size={68}
          material={cfg.material}
          image={crime?.image}
          icon={<Icon3D name="crime" size={32} material="paper" flat />}
        />
        <Value localize size={17} align="center">{crime?.name ?? 'Unknown Job'}</Value>
        <Caption localize align="center">{result.outcome === 'success' && result.witnessed ? 'Job completed. Witnesses saw you.' : cfg.sub}</Caption>
      </View>
      {result.briefing && <Well contentStyle={s.well}>
        <Row label="Success odds at dispatch" value={`${Math.round(result.briefing.successRate * 100)}%`} />
        <Row label="Arrest risk at dispatch" value={`${Math.round(result.briefing.arrestChance * 100)}%`} ink="warn" />
        <Row label="Energy spent" value={`${result.briefing.energySpent}`} />
        <Caption size={11}>{result.briefing.policeIntel > 0 ? 'Police familiarity reduced your odds. '
          : 'Police had no familiarity penalty. '}{result.briefing.wantedPenalty > 0 ? 'Your wanted level also reduced your odds.' : 'No wanted penalty applied.'}</Caption>
        <Caption localize size={11}>An outcome is a chance roll, not a guarantee.</Caption>
      </Well>}

      {result.outcome === 'success' && (
        <>
          <Label localize>Earnings</Label>
          <Well contentStyle={s.well}>
            <Row label="Total Payout" value={money(result.payout)} ink="money" icon="money" />
            {result.clean > 0 && <Row label="Clean Cash" value={money(result.clean)} ink="good" />}
            {result.dirty > 0 && <Row label="Dirty Money" value={money(result.dirty)} ink="warn" />}
          </Well>

          <Label localize>Stats</Label>
          <Well contentStyle={s.well}>
            <Row label="XP Gained"      value={`+${result.xpGained}`}              ink="good" icon="sparkle" />
            {(result.materialsGained ?? 0) > 0 && <Row label="Materials" value={`+${result.materialsGained}`} ink="good" icon="factory" />}
            {(result.fuelGained ?? 0) > 0 && <Row label="Fuel" value={`+${result.fuelGained}`} ink="good" icon="truck" />}
            <Row label="Heat Generated" value={`+${result.heatGained.toFixed(1)}`} ink="bad"  icon="warning" />
          </Well>

          {result.witnessed && (
            <>
              <Label localize>Witnesses</Label>
              <Callout
                icon="user"
                material="gold"
                title={`${result.witnessCount} witness${result.witnessCount > 1 ? 'es' : ''} spotted you`}
                sub="Witness accounts can increase your wanted level."
              />
            </>
          )}

          <Label localize>Loot Grabbed</Label>
          {result.loot.length > 0 ? (
            <Well contentStyle={s.well}>
              {result.loot.map(l => (
                <Row key={l.itemId} label={getItemName(l.itemId)} value={`×${l.qty}`} ink="money" />
              ))}
            </Well>
          ) : (
            <Well contentStyle={s.emptyWell}>
              <Caption localize align="center">No loot this time</Caption>
            </Well>
          )}
        </>
      )}

      {result.outcome === 'busted' && (
        <>
          <Label localize>Penalties</Label>
          <Well contentStyle={s.well}>
            <Row label="Fine Paid" value={`-${money(result.finePaid)}`} ink="bad" icon="money" />
            {result.dirtyLost > 0 && (
              <Row label="Dirty Cash Seized" value={`-${money(result.dirtyLost)}`} ink="bad" icon="locked" />
            )}
            <Row label="Reputation Hit" value={`-${result.repLost}`}               ink="warn" icon="trendingDown" />
            <Row label="Heat Generated" value={`+${result.heatGained.toFixed(1)}`} ink="bad"  icon="warning" />
          </Well>

          <Label localize>Lockout</Label>
          <Callout
            icon="clock"
            material="red"
            title={`In custody for ${result.cooldownMin} min`}
            sub="Bail halves the remaining sentence; a lawyer clears it."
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

          <Label localize>Stats</Label>
          <Well contentStyle={s.well}>
            <Row label="XP Gained" value={`+${result.xpGained}`} ink="good" icon="sparkle" />
          </Well>
        </>
      )}

      {result.outcome === 'slipped' && (
        <>
          <Label localize>Costs</Label>
          <Well contentStyle={s.well}>
            <Row label="Cover-up Expenses" value={`-${money(result.finePaid)}`}      ink="warn" icon="money" />
            <Row label="Reputation Damage" value={`-${result.repLost}`}               ink="warn" icon="trendingDown" />
            <Row label="Heat Generated"    value={`+${result.heatGained.toFixed(1)}`} ink="bad"  icon="warning" />
          </Well>

          <Label localize>Stats</Label>
          <Well contentStyle={s.well}>
            <Row label="XP Gained" value={`+${result.xpGained}`} ink="good" icon="sparkle" />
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
  rowValue:  { maxWidth: '52%', alignItems: 'flex-end' },

  callout: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
});
