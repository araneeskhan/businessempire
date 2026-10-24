/**
 * The 2× turbo boost — the Dashboard's one ad surface.
 *
 * ── ⚠️ THE CEILING IS PART OF THE OFFER, NOT A HIDDEN REFUSAL ──────────────
 *
 * `TURBO_MAX_MS` (30 min) is printed on the card the whole time it is running,
 * as a bar that fills toward it. A player who watches six videos and finds the
 * seventh silently does nothing has been charged attention for nothing, which is
 * the one thing `useAdBoost` exists to prevent. At the ceiling the button goes
 * `dim` and its label says WHY — the action-button rule, applied to an ad.
 *
 * ── ⚠️ THE COUNTDOWN IS THE ONLY THING ON THE CLOCK ────────────────────────
 *
 * `TurboTimer` owns the `useScreenNow(1000)` subscription; the card around it
 * does not. Same split `MarketEventBanner`'s `EventTimer` documents, and for the
 * same reason — a per-second re-render of the whole Dashboard hero to move one
 * colon is the exact defect that split was made to fix. The timer nudges its
 * parent exactly once, on expiry, so the card can fall back to the offer.
 *
 * ── The card hides itself when there is nothing to double ──────────────────
 *
 * Below the first property, income is zero and 2× of zero is zero — an offer to
 * watch a video for nothing. Same gate `AnalystCard` uses.
 */
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';

import { useGameStore } from '../store/gameStore';
import { useScreenNow } from '../context/ClockContext';
import { useAdBoost } from '../hooks/useAdBoost';
import { TURBO_MULT, TURBO_GRANT_MS, TURBO_MAX_MS } from '../data/adBoosts';
import { Surface3D, Btn3D, Bar3D, Icon3D, T3D, Value, Caption, Label } from './ui3d';
import { glyphOn } from '../theme/skin';
import { LocalizedMessage as GameLocalizedMessage } from "../i18n/LocalizedText";


const clock = (ms: number) => {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(t / 60);
  const sec = t % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
};

function TurboBoostCardImpl() {
  const until = useGameStore(s => s.turboBoostUntil);
  const ownedCount = useGameStore(s => Object.keys(s.ownedProperties ?? {}).length);

  // Bumped by the timer when the boost lapses, so the card can swap back to the
  // offer without subscribing to the clock itself.
  const [nudge, setNudge] = useState(0);
  const onExpire = useCallback(() => setNudge(n => n + 1), []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- The expiry nudge deliberately invalidates this Date.now() snapshot.
  const active = useMemo(() => until > Date.now(), [until, nudge]);
  const atCeiling = useMemo(
    () => until - Date.now() >= TURBO_MAX_MS - TURBO_GRANT_MS,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- The expiry nudge deliberately invalidates this Date.now() snapshot.
    [until, nudge],
  );

  const boost = useAdBoost('turbo', {
    canRun: !atCeiling,
    blockedReason: 'maxed',
    successTitle: `${TURBO_MULT}× income running`,
    successSubtitle: `Every property, route and business pays double for ${TURBO_GRANT_MS / 60_000} more minutes.`,
  });

  if (ownedCount === 0) return null;

  const mins = TURBO_GRANT_MS / 60_000;
  const capMins = TURBO_MAX_MS / 60_000;

  // The button says what pressing it BUYS, and when it can't, why not. `dim` is
  // reserved for exactly these two cases — no allowance left, or already maxed.
  const btnLabel = atCeiling ? 'Already at the cap'
                 : boost.left <= 0 ? 'Back tomorrow'
                 : !boost.available ? 'No video available'
                 : boost.busy ? 'Loading video…'
                 : active ? `Add ${mins} more minutes`
                 : `Watch a video · ${mins} min of ${TURBO_MULT}×`;

  const btnSub = atCeiling ? `${capMins} minutes is the most that can run at once`
               : boost.left <= 0 ? 'Your daily boosts reset at midnight'
               : boost.simulated ? `Simulated · no real ad · ${boost.left} left today`
               : `${boost.left} left today`;

  return (
    <Surface3D
      material={active ? 'gold' : 'blue'}
      radius={16}
      style={s.card}
      contentStyle={s.inner}
    >
      <View style={s.headRow}>
        <Surface3D material={active ? 'orange' : 'purple'} radius={11} contentStyle={s.medallion}>
          <Icon3D name="bolt" size={20} material={glyphOn(active ? 'orange' : 'purple')} />
        </Surface3D>

        <View style={s.headText}>
          <T3D variant="bodyBold" size={14} numberOfLines={1}>
            {TURBO_MULT}× {active ? 'INCOME RUNNING' : 'TURBO BOOST'}
          </T3D>
          <Caption localize size={10} numberOfLines={2}>
            {active
              ? 'Properties, fleet and businesses are all paying double.'
              : <GameLocalizedMessage message={"Doubles everything you earn for {{v1}} minutes."} values={{v1: (mins)}} />}
          </Caption>
        </View>

        {active && <TurboTimer until={until} onExpire={onExpire} />}
      </View>

      <Btn3D
        label={btnLabel}
        sublabel={btnSub}
        material={boost.ready ? (active ? 'orange' : 'green') : 'dim'}
        muted={!boost.ready}
        size="md"
        fullWidth
        glow={boost.ready && !active}
        disabled={boost.busy}
        icon={<Icon3D name="play" size={15} material={glyphOn(boost.ready ? (active ? 'orange' : 'green') : 'dim')} />}
        onPress={() => { void boost.run(); }}
      />
    </Surface3D>
  );
}

/**
 * The live half. Subscribes to the clock; the card does not.
 *
 * The bar fills toward the 30-minute CEILING rather than toward the current
 * grant, so "how much more can I stack" is answerable at a glance instead of
 * only being discoverable by pressing the button and being refused.
 */
function TurboTimer({ until, onExpire }: { until: number; onExpire: () => void }) {
  const now = useScreenNow(1000);
  const left = Math.max(0, until - now);

  useEffect(() => {
    if (left <= 0) onExpire();
  }, [left, onExpire]);

  if (left <= 0) return null;

  return (
    <View style={s.timer}>
      <Value size={19} ink="primary" numberOfLines={1}>{clock(left)}</Value>
      <Label localize size={8} ink="soft">LEFT</Label>
      <Bar3D
        value={left / TURBO_MAX_MS}
        material="orange"
        height={8}
        style={s.timerBar}
      />
    </View>
  );
}

const s = StyleSheet.create({
  card:      { marginBottom: 14 },
  inner:     { padding: 12, gap: 10 },
  headRow:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medallion: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headText:  { flex: 1, gap: 2 },
  // 74px is the widest the countdown gets ("10:00" at size 19) plus the bar's
  // own inset — narrower and the colon wraps onto its own line at 360dp.
  timer:     { width: 74, alignItems: 'center', gap: 1 },
  timerBar:  { alignSelf: 'stretch', marginTop: 3 },
});


/**
 * ⚠️ MEMOISED BECAUSE THE DASHBOARD RE-RENDERS EVERY SECOND, ALWAYS.
 *
 * `metaSlice.tick()` runs on a 1s interval and writes
 * `money: s.money.add(earned)` unconditionally — `.add()` returns a NEW Decimal
 * even when `earned` is 0 — and DashboardScreen selects `s.money` at its top
 * level. So the whole screen re-renders once a second for every player, from a
 * brand-new account with no income to a maxed empire.
 *
 * This component takes NO PROPS and reads everything it needs from the store
 * itself, so `memo` here can only ever skip a re-render caused by the parent;
 * its own subscriptions, clock ticks and state are untouched. Without it, the
 * careful scoping inside this file is defeated from the outside — the inner
 * timer split exists precisely so the per-second cost is one label, and the
 * parent was re-rendering the entire card around it anyway.
 */
export const TurboBoostCard = memo(TurboBoostCardImpl);

export default TurboBoostCard;
