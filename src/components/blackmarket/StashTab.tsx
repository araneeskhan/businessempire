/**
 * The Stash — the Black Market's sell side.
 *
 * ── The rule this screen exists to make legible ───────────────────────────
 *
 * Selling used to be a button that paid the mid price minus a spread. There was
 * no decision in it: the answer was always "press it", and the only variable
 * was how many. Here the player names their own ask and buyers come to them,
 * which turns one button into the only real trade-off the market has:
 *
 *   **GREED IS PRICED IN TIME.** An ask at street value gets an approach in
 *   about 14 seconds. An ask at double gets one in nearly a minute — and no
 *   buyer in the roster will pay above street value no matter what you type, so
 *   a greedy ask does not raise the ceiling, it only moves it further away.
 *   `offerIntervalMs` is where that curve lives; this screen has to SHOW it, or
 *   the ask box is decorative and the correct play is to always type the
 *   maximum.
 *
 * The ask presets therefore print their own expected wait. A player should be
 * able to read the trade-off off the buttons without having lost money to it
 * first.
 *
 * ── Two things the desk must not hide ─────────────────────────────────────
 *
 * **Listed goods are still raidable.** They left your inventory but they did not
 * leave the street. Said out loud on the panel, because a player who works that
 * out from a raid log has already been robbed by a rule nobody told them.
 *
 * **Partial offers are the norm.** Most buyers want a share, not the lot, so an
 * offer card leads with the QUANTITY and the cash, and grades the profit
 * against the basis that travelled with the goods from the auction.
 *
 * ⚠️ `useScreenNow(1000)` is called in `OfferClock` and `NextBuyer` only. The
 * desk can hold several listings each with three offers; subscribing the tab
 * would re-render every card once a second.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useGameStore } from '../../store/gameStore';
import { useScreenNow } from '../../context/ClockContext';
import { formatMoney as fmt } from '../../utils/formatMoney';
import { CONTRABAND_CATALOG } from '../../data/contraband';
import {
  offerIntervalMs, offerProfit, offerVerdict,
  type BuyOffer, type Listing,
} from '../../data/blackMarketFloor';
import { CONTRABAND_GLYPH } from './glyphs';
import {
  Panel, Well, Btn3D, IconBtn3D, Bar3D, Slot3D, Chip3D, Icon3D,
  Value, ValueSm, Body, BodyBold, Caption, Label,
  resolveMaterial, materialForColor, glyphOn,
  type MaterialName,
} from '../ui3d';
import { Icons } from '../../theme/icons';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";



/**
 * The four asks, each carrying its own cost in waiting.
 *
 * `1.00` is deliberately the middle option rather than the cheapest: street
 * value is the honest number, and both directions off it are a choice.
 */
const ASK_PRESETS = [
  { mult: 0.90, label: 'Quick' },
  { mult: 1.00, label: 'Street' },
  { mult: 1.35, label: 'Patient' },
  { mult: 1.80, label: 'Greedy' },
] as const;

const waitLabel = (ms: number): string => {
  const sec = Math.round(ms / 1000);
  return sec < 60 ? `~${sec}s` : `~${Math.round(sec / 60)}m`;
};

const TRAIT_LABEL: Record<BuyOffer['trait'], string> = {
  lowball:   'Lowballer',
  fair:      'Straight dealer',
  bulk:      'Takes the lot',
  desperate: 'Needs it today',
};

const TRAIT_MATERIAL: Record<BuyOffer['trait'], MaterialName> = {
  lowball:   'slate',
  fair:      'blue',
  bulk:      'purple',
  desperate: 'gold',
};

/** Seconds left before this buyer walks. The only per-second node on a card. */
function OfferClock({ expiresAt }: { expiresAt: number }) {
  const now = useScreenNow(1000);
  const left = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  return (
    <ValueSm localize size={11} ink={left <= 15 ? 'bad' : 'warn'}><GameLocalizedMessage2 message={"walks in {{v1}}s"} values={{v1: (left)}} /></ValueSm>
  );
}

/** How long until the next approach — the visible price of the current ask. */
function NextBuyer({ at, full }: { at: number; full: boolean }) {
  const now = useScreenNow(1000);
  const left = Math.max(0, Math.ceil((at - now) / 1000));
  return (
    <Caption localize size={11} ink={full ? 'warn' : 'soft'}>
      {full ? 'Desk is full — clear an offer' : <GameLocalizedMessage message={"Next buyer in ~{{v1}}s"} values={{v1: (left)}} />}
    </Caption>
  );
}

function OfferCard({ offer, listing, onAccept, onReject }: {
  offer: BuyOffer; listing: Listing; onAccept: () => void; onReject: () => void;
}) {
  const profit = offerProfit(offer, listing);
  const verdict = offerVerdict(offer, listing);
  const mat = TRAIT_MATERIAL[offer.trait];
  const takesAll = offer.qty >= listing.qty;

  return (
    <Well contentStyle={s.offerPad} style={s.mt8}>
      <View style={s.row}>
        <Slot3D size={36} material={mat} icon={<Icon3D name="mask" size={18} material={mat} />} />
        <View style={s.shrink}>
          <BodyBold size={13} numberOfLines={1}>{offer.buyerName}</BodyBold>
          <Caption size={10}>{TRAIT_LABEL[offer.trait]}</Caption>
        </View>
        <OfferClock expiresAt={offer.expiresAt} />
      </View>

      <Caption size={11} style={s.mt4} numberOfLines={2}>“{offer.line}”</Caption>

      {/* Quantity leads: most buyers want a SHARE, and a player reading only
          the total would think a lowball on 30% was an offer on the lot. */}
      <View style={[s.rowBetween, s.mt8]}>
        <Body size={13}>
          {offer.qty.toLocaleString()} {listing.unit}
          {takesAll ? ' — all of it' : ` of ${listing.qty.toLocaleString()}`}
        </Body>
        <Value size={17} ink={verdict === 'loss' ? 'bad' : 'money'}>{fmt(offer.total)}</Value>
      </View>
      <View style={s.rowBetween}>
        <Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} each · you paid {{v2}}"} values={{v1: (fmt(offer.pricePerUnit)), v2: (fmt(listing.costPerUnit))}} /></Caption>
        <ValueSm size={12} ink={profit >= 0 ? 'good' : 'bad'}>
          {profit >= 0 ? '+' : '−'}{fmt(Math.abs(profit))}
        </ValueSm>
      </View>

      <View style={s.btnRow}>
        <Btn3D
          label={verdict === 'loss' ? 'Accept at a loss' : 'Accept'}
          sublabel={verdict === 'good' ? 'Good money' : verdict === 'thin' ? 'Thin margin' : undefined}
          // Availability, not category: every offer here is acceptable, so a
          // losing one is still its own accent (red) rather than `dim`.
          material={verdict === 'loss' ? 'red' : verdict === 'thin' ? 'gold' : 'green'}
          size="sm"
          style={s.flex1}
          haptic="success"
          onPress={onAccept}
        />
        <Btn3D label="Pass" material="slate" size="sm" onPress={onReject} />
      </View>
    </Well>
  );
}

/** A listing on the desk: what is on it, at what ask, and who has turned up. */
function ListingCard({ listing }: { listing: Listing }) {
  const acceptOffer = useGameStore(s => s.acceptOffer);
  const rejectOffer = useGameStore(s => s.rejectOffer);
  const unlistSale  = useGameStore(s => s.unlistSale);
  const prices      = useGameStore(s => s.contrabandPrices);

  const def = CONTRABAND_CATALOG.find(c => c.id === listing.goodId);
  const mat = materialForColor(def?.color ?? '#7C3AED', 'purple');
  const street = prices[listing.goodId]?.price ?? def?.basePrice ?? 1;
  const askRatio = listing.askPerUnit / street;

  return (
    <Panel
      padding={12}
      headerTone={mat}
      title={listing.goodName}
      titleIcon={
        <Icon3D
          name={def ? CONTRABAND_GLYPH[def.category] : 'store'}
          size={17}
          material={glyphOn(mat)}
          flat
        />
      }
      titleRight={
        <Chip3D
          value={`${listing.qty.toLocaleString()}`}
          suffix={listing.unit}
          tone="paper"
          height={24}
        />
      }
    >
      <View style={s.rowBetween}>
        <View>
          <Label localize size={9}>YOUR ASK</Label>
          <Value size={20} ink="money">{fmt(listing.askPerUnit)}</Value>
        </View>
        <View style={s.alignEnd}>
          <Label localize size={9}>VS STREET</Label>
          <ValueSm size={14} ink={askRatio > 1.2 ? 'warn' : askRatio < 1 ? 'good' : 'primary'}>
            {askRatio >= 1 ? `+${Math.round((askRatio - 1) * 100)}%` : `−${Math.round((1 - askRatio) * 100)}%`}
          </ValueSm>
        </View>
      </View>

      {listing.offers.length === 0 && (
        <View style={s.mt8}>
          <NextBuyer at={listing.nextOfferAt} full={false} />
        </View>
      )}

      {listing.offers.map(o => (
        <OfferCard
          key={o.id}
          offer={o}
          listing={listing}
          onAccept={() => acceptOffer(listing.id, o.id)}
          onReject={() => rejectOffer(listing.id, o.id)}
        />
      ))}

      <Btn3D
        label="Pull from the desk"
        sublabel="Back into your stash — raids can still take it either way"
        material="slate"
        size="sm"
        style={s.mt10}
        onPress={() => unlistSale(listing.id)}
      />
    </Panel>
  );
}

/**
 * The list-it flow for one held good.
 *
 * Quantity is full-width on its own line: the shared `Stepper`'s preset row
 * cannot share a line with a medallion without its labels clipping to slivers
 * (the rule the War Room planner documents).
 */
function HoldingCard({ goodId, held }: { goodId: string; held: number }) {
  const listForSale = useGameStore(s => s.listForSale);
  const avgCost     = useGameStore(s => s.contrabandAvgCost[goodId] ?? 0);
  const prices      = useGameStore(s => s.contrabandPrices);

  const def = CONTRABAND_CATALOG.find(c => c.id === goodId);
  const mat = materialForColor(def?.color ?? '#7C3AED', 'purple');
  const street = prices[goodId]?.price ?? def?.basePrice ?? 1;

  const [qty, setQty] = useState(held);
  const [askMult, setAskMult] = useState<number>(1.0);

  const listQty = Math.max(1, Math.min(held, qty));
  const ask = Math.max(1, Math.round(street * askMult));
  const bestCase = ask * listQty;
  const basis = avgCost * listQty;

  return (
    <Panel
      padding={12}
      headerTone={mat}
      title={def?.name ?? goodId}
      titleIcon={
        <Icon3D
          name={def ? CONTRABAND_GLYPH[def.category] : 'store'}
          size={17}
          material={glyphOn(mat)}
          flat
        />
      }
      titleRight={
        <Chip3D value={held.toLocaleString()} suffix={def?.unit ?? ''} tone="paper" height={24} />
      }
    >
      <Well contentStyle={s.wellPad}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Slot3D
            size={44}
            material={mat}
            image={def?.image}
            icon={<Icon3D name={def ? CONTRABAND_GLYPH[def.category] : 'store'} size={22} material={mat} />}
          />
          <View style={{ flex: 1 }}>
            <View style={s.rowBetween}>
              <Caption localize size={11}>You paid</Caption>
              <ValueSm localize size={12}><GameLocalizedMessage2 message={"{{v1}} each"} values={{v1: (fmt(avgCost))}} /></ValueSm>
            </View>
            <View style={s.rowBetween}>
              <Caption localize size={11}>Street value</Caption>
              <ValueSm localize size={12} ink={street >= avgCost ? 'good' : 'bad'}><GameLocalizedMessage2 message={"{{v1}} each"} values={{v1: (fmt(street))}} /></ValueSm>
            </View>
          </View>
        </View>
      </Well>

      <Label localize size={9} style={s.mt10}>HOW MANY</Label>
      <View style={s.qtyRow}>
        <IconBtn3D
          icon={<Icons.minus size={14} color="#FFFFFF" />}
          size={30}
          material="slate"
          accessibilityLabel="Fewer"
          onPress={() => setQty(q => Math.max(1, Math.min(held, q) - Math.max(1, Math.round(held / 10))))}
        />
        <View style={s.qtyVal}>
          <Value size={16} align="center" numberOfLines={1} adjustsFontSizeToFit>
            {listQty.toLocaleString()}
          </Value>
        </View>
        <IconBtn3D
          icon={<Icons.plus size={14} color="#FFFFFF" />}
          size={30}
          material="blue"
          accessibilityLabel="More"
          onPress={() => setQty(q => Math.min(held, q + Math.max(1, Math.round(held / 10))))}
        />
        <Btn3D label="ALL" size="sm" material={listQty === held ? 'green' : 'blue'} onPress={() => setQty(held)} />
      </View>

      {/*
        The whole system in four buttons. Each one names what it costs in
        WAITING, which is the only price a greedy ask actually pays — no buyer
        will go above street value however high the number is set.
      */}
      <Label localize size={9} style={s.mt10}>YOUR ASK</Label>
      <View style={s.askRow}>
        {ASK_PRESETS.map(p => {
          const on = askMult === p.mult;
          return (
            <Btn3D
              key={p.label}
              label={p.label}
              sublabel={waitLabel(offerIntervalMs(street * p.mult, street))}
              material={on ? 'green' : 'slate'}
              size="sm"
              style={s.flex1}
              onPress={() => setAskMult(p.mult)}
            />
          );
        })}
      </View>

      <Well contentStyle={s.wellPad} style={s.mt10}>
        <View style={s.rowBetween}>
          <Caption localize size={11}>Asking</Caption>
          <ValueSm localize size={12} ink="money"><GameLocalizedMessage2 message={"{{v1}} each · {{v2}} total"} values={{v1: (fmt(ask)), v2: (fmt(bestCase))}} /></ValueSm>
        </View>
        <View style={s.rowBetween}>
          <Caption localize size={11}>Profit if it all sells at your ask</Caption>
          <ValueSm size={12} ink={bestCase - basis >= 0 ? 'good' : 'bad'}>
            {bestCase - basis >= 0 ? '+' : '−'}{fmt(Math.abs(bestCase - basis))}
          </ValueSm>
        </View>
        {askMult > 1 && (
          <Caption localize size={10} ink="warn">
            No buyer pays above street value — a high ask buys waiting, not price.
          </Caption>
        )}
      </Well>

      <Btn3D
        label={`List ${listQty.toLocaleString()} ${def?.unit ?? ''}`}
        sublabel={`at ${fmt(ask)} each`}
        material="green"
        size="sm"
        fullWidth
        style={s.mt10}
        haptic="success"
        onPress={() => listForSale(goodId, listQty, ask)}
      />
    </Panel>
  );
}

export function StashTab() {
  const inventory   = useGameStore(s => s.contrabandInventory);
  const listings    = useGameStore(s => s.sellListings);

  const held = CONTRABAND_CATALOG
    .map(c => ({ id: c.id, qty: inventory[c.id] ?? 0 }))
    .filter(h => h.qty > 0);

  if (held.length === 0 && listings.length === 0) {
    return (
      <Panel
        padding={12}
        headerTone="slate"
        title="Nothing to move"
        titleIcon={<Icon3D name="briefcase" size={17} material="paper" flat />}
      >
        <Body localize size={13}>
          Win a lot on the Floor and it lands here. You set the price, buyers come
          to you, and you decide which ones are worth taking.
        </Body>
      </Panel>
    );
  }

  return (
    <>
      {listings.length > 0 && (
        <>
          <Panel
            padding={12}
            headerTone="orange"
            title="On the desk"
            titleIcon={<Icon3D name="warning" size={17} material="paper" flat />}
          >
            <Body localize size={13}><GameLocalizedMessage2 message={"{{v1}} out on the street. Goods on the desk are still exposed — a raid takes them at the same rate it takes your stash."} values={{v1: (listings.length === 1 ? 'One listing is' : `${listings.length} listings are`)}} /></Body>
          </Panel>
          {listings.map(l => <ListingCard key={l.id} listing={l} />)}
        </>
      )}

      {held.map(h => <HoldingCard key={h.id} goodId={h.id} held={h.qty} />)}
    </>
  );
}

const s = StyleSheet.create({
  row:        { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  shrink:     { flex: 1, minWidth: 0 },
  flex1:      { flex: 1 },
  alignEnd:   { alignItems: 'flex-end' },
  btnRow:     { flexDirection: 'row', gap: 8, marginTop: 10 },
  askRow:     { flexDirection: 'row', gap: 6, marginTop: 4 },
  qtyRow:     { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  qtyVal:     { flex: 1, minWidth: 0 },
  wellPad:    { paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  offerPad:   { paddingHorizontal: 10, paddingVertical: 10 },
  mt4:        { marginTop: 4 },
  mt8:        { marginTop: 8 },
  mt10:       { marginTop: 10 },
});
