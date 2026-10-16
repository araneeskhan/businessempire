/**
 * The Floor — the Black Market's buy side.
 *
 * ── What this replaced ────────────────────────────────────────────────────
 *
 * A price ticker with Buy and Sell buttons and a sparkline: the stock screen
 * with a different catalogue. Both screens were the same verb (watch a number,
 * press a button at the right moment), so the underground had no identity of
 * its own — and neither did it have an opponent.
 *
 * The floor is a 60-second lot you bid on against named rivals. What makes it a
 * different game from stocks is that the price is not handed to you: it is
 * whatever the room is willing to go to, and the profit is the gap you left
 * between your winning bid and what the goods are actually worth.
 *
 * ── Three things this screen must SAY ─────────────────────────────────────
 *
 * **The margin, live.** A bid is meaningless without "…which is 48% under
 * street". Without that number the player has no way to know whether the lot in
 * front of them is a bargain or a trap, and the only teacher is losing money
 * over several minutes. It is the hero figure under the bid, and it flips to
 * `bad` the moment a bid crosses fair value — the one state the auction can put
 * you in that the economy will not undo.
 *
 * **Who you are bidding against.** Rivals have names, ceilings and a cadence.
 * The player is never told a ceiling; they learn "Serik always folds early" by
 * watching him fold, which is why the feed carries the taunt line and not just
 * the amount.
 *
 * **That your money is HELD.** `floorEscrow` leaves `money` at the moment the
 * bid is placed. A balance that silently drops with no line explaining it is
 * exactly the defect the Ledger exists to catch, so the escrow gets its own row
 * and says it comes back if you lose.
 *
 * ⚠️ **The clock lives in `LotClock`, never in this component.** The lot panel
 * carries a medallion, a feed and four buttons; subscribing the whole thing to
 * `useScreenNow(1000)` would rebuild all of it every second. `useScreenNow`
 * also unsubscribes while the Finance tab is off-screen.
 *
 * ⚠️ **Every store selector here returns a PRIMITIVE or a stable reference.**
 * `floorLot` is an object, but it is the SAME object between ticks unless a
 * rival actually bid (`advanceLot` returns its input unchanged), so selecting
 * it is safe. Deriving one — `{ bid, leader }` — would be a fresh object per
 * call and an infinite render loop, the rule NemesisCard documents.
 */
import { StyleSheet, View } from 'react-native';

import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { formatMoney as fmt } from '../../utils/formatMoney';
import { CONTRABAND_CATALOG } from '../../data/contraband';
import {
  minValidBid, lotMargin, LOT_DURATION_MS, ANTISNIPE_WINDOW_MS,
  type AuctionLot,
} from '../../data/blackMarketFloor';
import type { FloorResult } from '../../store/slices/blackMarketFloorSlice';
import { CONTRABAND_GLYPH } from './glyphs';
import {
  Panel, Well, Btn3D, Bar3D, Slot3D, Chip3D, Icon3D,
  Value, ValueSm, Body, BodyBold, Caption, Label,
  resolveMaterial, materialForColor, glyphOn,
  type MaterialName,
} from '../ui3d';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";



/**
 * ⚠️ The minutes digit is derived, never hard-coded to `0`.
 *
 * The first version printed `0:${total % 60}`, which is correct for 59 seconds
 * and wrong for exactly one: a freshly opened 60-second lot rendered as
 * **0:00** — a full clock reading as an expired one, on the frame the player
 * most needs to trust it. Caught in the live DOM, not by reading the code.
 */
function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * The only subscriber to the clock on this screen.
 *
 * It also owns the anti-snipe notice, because "why has the timer gone back up"
 * is a question a player will otherwise answer with "the game is broken".
 */
function LotClock({ lot }: { lot: AuctionLot }) {
  const now = useScreenNow(1000);
  const left = Math.max(0, lot.endsAt - now);
  const closing = left <= ANTISNIPE_WINDOW_MS;

  return (
    <>
      <View style={s.rowBetween}>
        <Label localize size={9}>{closing ? 'GOING ONCE' : 'TIME LEFT'}</Label>
        <Value size={20} ink={closing ? 'bad' : 'warn'}>{clock(left)}</Value>
      </View>
      <Bar3D
        value={left / LOT_DURATION_MS}
        material={closing ? 'red' : 'gold'}
        height={14}
        style={s.mt4}
      />
      {lot.extensions > 0 && (
        <Caption localize size={10} ink="warn" style={s.mt4}><GameLocalizedMessage2 message={"Extended ×{{v1}} — a late bid buys the room more time."} values={{v1: (lot.extensions)}} /></Caption>
      )}
    </>
  );
}

/** One line of the bid feed. */
function FeedRow({ who, amount, line, isPlayer }: {
  who: string; amount: number; line: string; isPlayer: boolean;
}) {
  return (
    <View style={s.feedRow}>
      <Icon3D
        name={isPlayer ? 'user' : 'mask'}
        size={13}
        material={isPlayer ? 'green' : 'purple'}
        flat
      />
      <View style={s.shrink}>
        <View style={s.feedHead}>
          <BodyBold size={11} numberOfLines={1} containerStyle={s.shrink}>{who}</BodyBold>
          <ValueSm size={11} ink={isPlayer ? 'good' : 'bad'}>{fmt(amount)}</ValueSm>
        </View>
        {!isPlayer && !!line && <Caption size={10} numberOfLines={1}>“{line}”</Caption>}
      </View>
    </View>
  );
}

/**
 * The result of a settled lot.
 *
 * A loss is `slate`, not `dim`. Losing a lot is an outcome, not a disabled
 * control — the `dim`-means-unaffordable rule the action buttons follow.
 */
function ResultCard({ r, onDismiss }: { r: FloorResult; onDismiss: () => void }) {
  const mat: MaterialName = r.won ? 'green' : 'slate';
  const savedPct = Math.round(r.margin * 100);
  const nobody = r.winner === 'Nobody';

  // Four outcomes, not two. "Outbid" is only true if you actually bid — the
  // first version told a player who never touched the lot that their bid had
  // been released, and called an unsold lot a defeat.
  const title = r.won ? 'Lot won' : r.bid > 0 ? 'Outbid' : nobody ? 'No sale' : 'Lot closed';
  const line = r.won
    ? `${r.qty.toLocaleString()} ${r.unit} of ${r.goodName}`
    : nobody
      ? `Nobody bid on the ${r.goodName}`
      : `${r.winner} took the ${r.goodName}`;
  const note = r.won
    ? `Paid ${fmt(r.price)}. It is in your stash — list it on the Sell desk.`
    : r.bid > 0
      ? `Your ${fmt(r.bid)} was released back to your balance.`
      : 'You sat this one out. The next lot walks in shortly.';

  return (
    <Panel
      padding={12}
      headerTone={mat}
      title={title}
      titleIcon={<Icon3D name={r.won ? 'trophy' : 'mask'} size={17} material={glyphOn(mat)} flat />}
    >
      <View style={s.rowBetween}>
        <Body size={13} numberOfLines={1} containerStyle={s.shrink}>{line}</Body>
        {r.won && (
          <ValueSm localize size={13} ink={savedPct >= 0 ? 'good' : 'bad'}>
            {savedPct >= 0 ? <GameLocalizedMessage message={"{{v1}}% under"} values={{v1: (savedPct)}} /> : <GameLocalizedMessage message={"{{v1}}% over"} values={{v1: (-savedPct)}} />}
          </ValueSm>
        )}
      </View>
      <Caption size={11} style={s.mt4}>{note}</Caption>
      <Btn3D label="Got it" material="slate" size="sm" style={s.mt10} onPress={onDismiss} />
    </Panel>
  );
}

/** The live lot: what it is, what it is at, and what a raise would cost. */
function LiveLot({ lot }: { lot: AuctionLot }) {
  const money = useGameStore(s => s.money).toNumber();
  const escrow = useGameStore(s => s.floorEscrow);
  const placeFloorBid = useGameStore(s => s.placeFloorBid);

  const def = CONTRABAND_CATALOG.find(c => c.id === lot.goodId);
  const mat = materialForColor(def?.color ?? '#7C3AED', 'purple');
  const glyph = def ? CONTRABAND_GLYPH[def.category] : 'store';

  const leads = lot.leader === 'player';
  const margin = lotMargin(lot);
  const marginPct = Math.round(margin * 100);
  const floorMin = minValidBid(lot);

  // Raises are quoted as CASH OUT OF POCKET, not as the bid. The escrow already
  // holds the standing bid, so a player looking at "$4.2M" on a raise from
  // $4.0M would think it costs another four million.
  const raises: { label: string; amount: number }[] = [
    { label: 'Min raise', amount: floorMin },
    { label: '+10%',      amount: Math.round(lot.currentBid * 1.10) },
    { label: '+25%',      amount: Math.round(lot.currentBid * 1.25) },
  ].filter((r, i, all) => i === 0 || r.amount > all[i - 1].amount);

  const live = lot.rivals.filter(r => !r.folded);

  return (
    <>
      <Panel
        padding={12}
        headerTone={mat}
        title="On the floor"
        titleIcon={<Icon3D name="coins" size={17} material={glyphOn(mat)} flat />}
      >
        <View style={s.row}>
          <Slot3D
            size={52}
            material={mat}
            image={def?.image}
            icon={<Icon3D name={glyph} size={26} material={mat} />}
          />
          <View style={s.shrink}>
            <Value size={16} numberOfLines={1}>{lot.goodName}</Value>
            <BodyBold size={13} ink="money">
              {lot.qty.toLocaleString()} {lot.unit}
            </BodyBold>
            <Caption localize size={11}><GameLocalizedMessage2 message={"Street value ≈ {{v1}}"} values={{v1: (fmt(lot.fairValue))}} /></Caption>
          </View>
        </View>

        <View style={s.mt10}>
          <LotClock lot={lot} />
        </View>
      </Panel>

      <Panel padding={12}>
        <View style={s.rowBetween}>
          <Label localize size={9}>STANDING BID</Label>
          <Chip3D
            value={leads ? 'You lead' : (lot.leaderName || 'No bids')}
            tone={leads ? 'green' : lot.leaderName ? 'red' : 'slate'}
            height={24}
            icon={<Icon3D name={leads ? 'user' : 'mask'} size={13} material="paper" flat />}
            iconTone={leads ? 'green' : lot.leaderName ? 'red' : 'slate'}
          />
        </View>
        <Value size={30} ink={leads ? 'good' : 'primary'}>{fmt(lot.currentBid)}</Value>

        {/*
          The number the whole system turns on. A bid without it is a bid in the
          dark, and the only alternative teacher is losing money for a few
          minutes and never learning why.
        */}
        <ValueSm localize size={14} ink={marginPct > 0 ? 'good' : 'bad'} style={s.mt4}>
          {marginPct > 0
            ? <GameLocalizedMessage message={"{{v1}}% under street value"} values={{v1: (marginPct)}} />
            : <GameLocalizedMessage message={"{{v1}}% OVER street value"} values={{v1: (-marginPct)}} />}
        </ValueSm>
        {/* The bar fills toward STREET VALUE, not toward "done" — a full bar
            here means you are paying retail for smuggled goods. */}
        <Bar3D
          value={Math.max(0, Math.min(1, lot.currentBid / lot.fairValue))}
          material={marginPct > 0 ? 'green' : 'red'}
          height={12}
          style={s.mt4}
          ticks={[0.5, 0.75]}
        />

        {escrow > 0 && (
          <Well contentStyle={s.wellPad} style={s.mt10}>
            <View style={s.rowBetween}>
              <Caption localize size={11}>Held against your bid</Caption>
              <ValueSm size={12} ink="warn">{fmt(escrow)}</ValueSm>
            </View>
            <Caption localize size={10} style={s.mt4}>
              Returned in full the moment you are outbid or the lot closes.
            </Caption>
          </Well>
        )}

        <View style={s.btnRow}>
          {raises.map(r => {
            const outOfPocket = Math.max(0, r.amount - escrow);
            const afford = money >= outOfPocket;
            const overStreet = r.amount > lot.fairValue;
            return (
              <Btn3D
                key={r.label}
                label={afford ? r.label : 'Short'}
                sublabel={afford ? fmt(outOfPocket) : `Need ${fmt(outOfPocket - money)}`}
                // Colour is availability, never category — and a bid ABOVE
                // street is legal but a mistake, so it warns rather than blocks.
                material={!afford ? 'dim' : overStreet ? 'orange' : 'green'}
                muted={!afford}
                disabled={!afford}
                size="sm"
                style={s.flex1}
                haptic="success"
                onPress={() => placeFloorBid(r.amount)}
              />
            );
          })}
        </View>
        {raises.some(r => r.amount > lot.fairValue) && (
          <Caption localize size={10} ink="warn" style={s.mt4}>
            Orange raises cost more than the goods are worth on the street.
          </Caption>
        )}
      </Panel>

      <Panel
        padding={12}
        title="In the room"
        titleIcon={<Icon3D name="mask" size={17} material="paper" flat />}
        headerTone="purple"
      >
        {live.length === 0 ? (
          <Body localize size={13} ink="good">Everyone has folded. The lot is yours at the hammer.</Body>
        ) : (
          <View style={s.chipWrap}>
            {live.map(r => (
              <Chip3D
                key={r.id}
                value={r.name}
                tone="slate"
                height={26}
                icon={<Icon3D name="mask" size={12} material="paper" flat />}
                iconTone={r.trait === 'whale' ? 'gold' : r.trait === 'aggressive' ? 'red' : 'blue'}
              />
            ))}
          </View>
        )}
        {lot.rivals.some(r => r.folded) && (
          <Caption localize size={10} style={s.mt4}><GameLocalizedMessage2 message={"Folded: {{v1}}"} values={{v1: (lot.rivals.filter(r => r.folded).map(r => r.name).join(', '))}} /></Caption>
        )}

        {lot.log.length > 0 && (
          <Well contentStyle={s.wellPad} style={s.mt10}>
            {lot.log.slice(0, 5).map((e, i) => (
              <FeedRow key={`${e.at}_${i}`} who={e.who} amount={e.amount} line={e.line} isPlayer={e.isPlayer} />
            ))}
          </Well>
        )}
      </Panel>
    </>
  );
}

/** Between lots: how long until the next one, and why there might not be one. */
function FloorIdle({ cooldownUntil, hasGoods }: { cooldownUntil: number; hasGoods: boolean }) {
  const now = useScreenNow(1000);
  const left = Math.max(0, cooldownUntil - now);

  if (!hasGoods) {
    return (
      <Panel
        padding={12}
        title="Nothing for you yet"
        headerTone="slate"
        titleIcon={<Icon3D name="locked" size={17} material="paper" flat />}
      >
        <Body localize size={13}>
          The floor only shows goods your reputation covers. Build Street Cred by
          selling on the Stash desk and the room will start offering you more.
        </Body>
      </Panel>
    );
  }

  return (
    <Panel
      padding={12}
      title="Between lots"
      headerTone="slate"
      titleIcon={<Icon3D name="coins" size={17} material="paper" flat />}
    >
      <View style={s.rowBetween}>
        <Body localize size={13}>Next lot walks in</Body>
        <Value size={20} ink="warn">{clock(left)}</Value>
      </View>
      <Caption localize size={11} style={s.mt4}>
        Every lot opens at about a third of what the goods are worth. What you
        win it for is your cost — the rest is the margin you resell into.
      </Caption>
    </Panel>
  );
}

export function FloorTab() {
  const lot            = useGameStore(s => s.floorLot);
  const cooldownUntil  = useGameStore(s => s.floorCooldownUntil);
  const results        = useGameStore(s => s.floorResults);
  const streetCred     = useGameStore(s => s.streetCred);
  const dismiss        = useGameStore(s => s.dismissFloorResult);

  const hasGoods = CONTRABAND_CATALOG.some(c => streetCred >= c.minCred);

  return (
    <>
      {/* One card at most — the slice caps `floorResults` at 1 and a newer
          settlement supersedes an older one. This stays a `.map` rather than
          `results[0] && …` so the cap lives in exactly one place; see the note
          in `blackMarketFloorSlice.ts` for why six of them broke the screen. */}
      {results.map(r => (
        <ResultCard key={r.id} r={r} onDismiss={() => dismiss(r.id)} />
      ))}

      {lot
        ? <LiveLot lot={lot} />
        : <FloorIdle cooldownUntil={cooldownUntil} hasGoods={hasGoods} />}
    </>
  );
}

const s = StyleSheet.create({
  row:        { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shrink:     { flex: 1, minWidth: 0 },
  flex1:      { flex: 1 },
  btnRow:     { flexDirection: 'row', gap: 8, marginTop: 12 },
  chipWrap:   { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  wellPad:    { paddingHorizontal: 10, paddingVertical: 8, gap: 6 },
  feedRow:    { flexDirection: 'row', alignItems: 'center', gap: 8 },
  feedHead:   { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  mt4:        { marginTop: 4 },
  mt10:       { marginTop: 10 },
});
