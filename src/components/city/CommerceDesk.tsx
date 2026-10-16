import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ArrowLeftRight, Boxes, Building2, Check, ChevronDown, ChevronLeft, ChevronRight, Clock3, Factory, History, RefreshCw, ShieldCheck, Truck } from 'lucide-react-native';
import { useCommerce } from '../../hooks/useCommerce';
import { useScreenNow } from '../../context/ClockContext';
import { useArmyNavigation } from '../../hooks/useArmyNavigation';
import { acquisitionTerms, commerceBuyMax, COMMERCE_GOODS, type CommerceApproach, type CommerceGood, type CommerceSnapshot, type CommerceVenture } from '../../data/commerce';
import { acquisitionBlock, commerceUnlock, commerceWait, offerBlock, productionBlock, sellQuote } from '../../data/commercePresentation';
import { Bar3D, Btn3D, Caption, IconBtn3D, Input3D, Label, Panel, Tabs3D, ValueSm, Well, useInk } from '../ui3d';
import { CityContactArt } from './LivingCityScene';
import { LocalizedMessage as GameLocalizedMessage } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage2 } from "../../i18n/LocalizedText";
import { LocalizedMessage as GameLocalizedMessage3 } from "../../i18n/LocalizedText";




export interface CommerceConfirmation { title: string; description: string; confirm: () => void }
type DeskView = 'buy' | 'sell' | 'produce';
const credits = (n: number) => `${n.toLocaleString()} verified credits`;
const goodLabels: Record<CommerceGood, string> = { steel: 'Steel', fuel: 'Fuel', chips: 'Chips', pharma: 'Pharma' };

export function CommerceDesk({ mode, onConfirm }: { mode: 'exchange' | 'companies'; onConfirm: (value: CommerceConfirmation) => void }) {
  const [good, setGood] = useState<CommerceGood>('steel'), [page, setPage] = useState(0);
  const [view, setView] = useState<DeskView>('buy'), [history, setHistory] = useState(false);
  const [quantity, setQuantity] = useState('10'), [price, setPrice] = useState('8'), [batch, setBatch] = useState('10');
  // Company branches are estate-wide, not filtered by the last traded good.
  const market = useCommerce(mode === 'companies' ? null : good, mode === 'companies' ? 0 : page);
  const ink = useInk(), navigate = useArmyNavigation(), clock = useScreenNow(30_000);
  const { data, error, loading, busy, pending, owner, command } = market, a = data?.account;
  const now = clock + market.offset, rule = data?.goods?.find(g => g.id === good);
  const locked = busy || loading || !!error || !!pending || !a;
  const quote = data ? sellQuote(data, good, quantity, price) : null;
  const batchReason = data ? productionBlock(data, good, Number(batch)) : null;
  const commit = (title: string, description: string, confirm: () => void) => onConfirm({ title, description, confirm });
  const chooseGood = (id: string) => {
    const next = data?.goods?.find(g => g.id === id), previous = Number(price);
    if (next) setPrice(String(Math.min(next.max_price, Math.max(next.min_price, Number.isFinite(previous) ? previous : next.min_price))));
    setGood(id as CommerceGood); setPage(0);
  };
  return <View style={s.body}>
    <View style={s.row}>
      <ShieldCheck size={21} color={ink.good} />
      <View style={s.flex}><Label localize size={9}>SHARED WORLD</Label><ValueSm localize size={19}>{mode === 'exchange' ? 'Goods exchange' : 'Company branches'}</ValueSm></View>
      <IconBtn3D icon={<RefreshCw size={17} color="#FFFFFF" />} accessibilityLabel="Refresh commerce" size={40} disabled={loading || busy} onPress={() => { void market.refresh(); }} />
    </View>
    {!!error && <View accessibilityLiveRegion="polite" style={s.notice}><Caption ink="warn">{error.includes('not been installed') ? 'Commerce is not available on this server yet.' : error}</Caption></View>}
    {!!market.receipt && <View accessibilityLiveRegion="polite" style={s.row}><Check size={17} color={ink.good} /><Caption ink="good" style={s.flex}>{market.receipt}</Caption></View>}
    {a && (loading || busy) && <Caption localize accessibilityLiveRegion="polite" size={11}>{busy ? 'Confirming with the world server...' : 'Updating balances and offers...'}</Caption>}
    {!!pending && <View style={s.notice}><ValueSm localize size={15}>Operation awaiting confirmation</ValueSm>
      <Caption localize size={12}><GameLocalizedMessage2 message={"Balances are paused until the server confirms the previous {{v1}} request."} values={{v1: (pending.action)}} /></Caption>
      <Btn3D label="Confirm pending operation" material="gold" disabled={busy || loading} onPress={() => { void command(); }} />
    </View>}
    {!a && <View style={s.empty}><Boxes size={30} color={ink.muted} /><ValueSm localize size={16}>{loading ? 'Connecting to the exchange...' : !owner ? 'Sign in to trade' : data ? 'No shared-world account' : 'Exchange unavailable'}</ValueSm>
      {!loading && <Btn3D label="Open shared world" material="teal" size="sm" onPress={() => navigate('map')} />}</View>}
    {a && data && <>
      <View style={s.wallet}>
        <View style={s.balance}><Label localize size={9}>WORLD CREDITS</Label><ValueSm size={21}>{a.credits.toLocaleString()}</ValueSm></View>
        <View style={s.balance}><Label localize size={9}>ARMY SUPPLIES</Label><ValueSm size={21}>{a.supplies}/500</ValueSm></View>
      </View>
      <Caption localize size={11}><GameLocalizedMessage2 message={"World {{v1}} / Separate from empire cash and the industrial warehouse"} values={{v1: (a.world_id)}} /></Caption>
      {!a.eligible && <UnlockStatus account={a} now={now} onArmy={() => navigate('forces', 'training')} />}
      {mode === 'exchange' ? <>
        <View style={s.goods}>
          {(Object.keys(COMMERCE_GOODS) as CommerceGood[]).map(id => <GoodChoice key={id} id={id} selected={good === id} amount={a.stock[id]} disabled={busy || !!pending || loading} onPress={() => chooseGood(id)} />)}
        </View>
        <View style={s.stockLine}><ValueSm localize size={15} style={s.flex}>{COMMERCE_GOODS[good].name}</ValueSm><Caption localize size={11}><GameLocalizedMessage message={"{{v1}} available"} values={{v1: (a.stock[good].toLocaleString())}} /></Caption></View>
        <Bar3D value={(a.stock[good] + a.reserved[good]) / a.capacity} height={6} material="teal" />
        <View style={s.row}><Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} reserved / {{v2}} capacity per good"} values={{v1: (a.reserved[good]), v2: (a.capacity.toLocaleString())}} /></Caption><Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}}/200 daily trade units left"} values={{v1: (a.trade_left)}} /></Caption></View>
        <Tabs3D tabs={[{ key: 'buy', label: 'Buy' }, { key: 'sell', label: 'Sell', badge: data.mine?.length }, { key: 'produce', label: 'Produce', badge: a.batch_good ? 1 : undefined }]}
          active={view} onChange={id => setView(id as DeskView)} material="blue" />
        {view === 'buy' && <>
          <SectionTitle title="Player offers" value={`${data.total ?? 0} listed`} />
          {(data.offers ?? []).map(offer => {
            const max = commerceBuyMax(data, offer), mine = offer.seller_id === owner, pick = Math.min(10, max);
            const reason = offerBlock(data, offer, now);
            return <Panel padding={14} key={offer.id} bodyStyle={s.stack}>
              <View style={s.row}><View style={s.flex}><ValueSm size={16}>{offer.seller_name}</ValueSm><Caption localize size={10}><GameLocalizedMessage2 message={"{{v1}} / {{v2}} units left"} values={{v1: (offer.seller_code ?? 'Player'), v2: (offer.remaining)}} /></Caption></View>
                <View style={s.price}><ValueSm size={19}>{offer.price}</ValueSm><Caption localize size={10}>credits / unit</Caption></View></View>
              <Caption localize size={10}><GameLocalizedMessage2 message={"Expires in {{v1}}"} values={{v1: (commerceWait(offer.expires_at, now))}} /></Caption>
              {mine ? <Btn3D label="Manage your offer" size="sm" material="steel" onPress={() => setView('sell')} /> : <>
                <View style={s.row}><Btn3D style={s.action} size="sm" material="steel" label={`Buy ${pick || 10}`} sublabel={`${(pick * offer.price).toLocaleString()} credits`}
                  disabled={locked || !!reason || !pick} onPress={() => commit(`Buy ${pick} ${COMMERCE_GOODS[offer.good].name}?`, `${credits(pick * offer.price)} will transfer to ${offer.seller_name}. Goods arrive immediately in verified storage.`, () => { void command('buy', { id: offer.id, quantity: pick }); })} />
                  <Btn3D style={s.action} size="sm" material="blue" label={`Max ${max}`} sublabel={`${(max * offer.price).toLocaleString()} credits`} disabled={locked || !!reason || !max}
                    onPress={() => commit(`Buy ${max} units?`, `Pay ${credits(max * offer.price)} to ${offer.seller_name}. Availability and storage are checked again by the server.`, () => { void command('buy', { id: offer.id, quantity: max }); })} /></View>
                {!!reason && <Caption localize size={11} ink="warn">{reason}</Caption>}
              </>}
            </Panel>;
          })}
          {!data.offers?.length && <View style={s.empty}><ArrowLeftRight size={28} color={ink.muted} /><ValueSm localize size={16}>{loading ? 'Updating offers...' : <GameLocalizedMessage message={"No {{v1}} offers yet"} values={{v1: (goodLabels[good].toLowerCase())}} />}</ValueSm>
            <Btn3D label="Produce goods" size="sm" material="teal" onPress={() => setView('produce')} /></View>}
          {(page > 0 || (data.total ?? 0) > 30) && <View style={s.row}>
            <IconBtn3D icon={<ChevronLeft size={17} color="#FFFFFF" />} accessibilityLabel="Previous market page" size={40} disabled={!page || loading || busy || !!pending} onPress={() => setPage(n => n - 1)} />
            <Caption localize><GameLocalizedMessage2 message={"Page {{v1}} of {{v2}}"} values={{v1: (page + 1), v2: (Math.max(1, Math.ceil((data.total ?? 0) / 30)))}} /></Caption>
            <IconBtn3D icon={<ChevronRight size={17} color="#FFFFFF" />} accessibilityLabel="Next market page" size={40} disabled={loading || busy || !!pending || (page + 1) * 30 >= (data.total ?? 0)} onPress={() => setPage(n => n + 1)} />
          </View>}
        </>}
        {view === 'sell' && <>
          <SectionTitle title="Create an offer" value="24-hour listing" />
          <View style={s.inputs}>
            <View style={s.flex}><Label localize size={10}>QUANTITY</Label><Well contentStyle={s.inputWell}><Input3D value={quantity} onChangeText={setQuantity} accessibilityLabel="Offer quantity" keyboardType="number-pad" maxLength={3} style={s.input} /></Well><Caption localize size={10}>1-200 units</Caption></View>
            <View style={s.flex}><Label localize size={10}>PRICE PER UNIT</Label><Well contentStyle={s.inputWell}><Input3D value={price} onChangeText={setPrice} accessibilityLabel="Offer unit price" keyboardType="number-pad" maxLength={2} style={s.input} /></Well><Caption localize size={10}>{rule ? <GameLocalizedMessage message={"{{v1}}-{{v2}} credits"} values={{v1: (rule.min_price), v2: (rule.max_price)}} /> : 'Awaiting quote'}</Caption></View>
          </View>
          <View style={s.row}><Btn3D style={s.action} label="10 units" size="sm" material="steel" disabled={a.stock[good] < 10} onPress={() => setQuantity('10')} />
            <Btn3D style={s.action} label={`Max ${Math.min(200, a.stock[good])}`} accessibilityLabel="Use maximum sell quantity" size="sm" material="steel" disabled={!a.stock[good]} onPress={() => setQuantity(String(Math.min(200, a.stock[good])))} /></View>
          <View style={s.total}><Label localize size={10}>IF ALL UNITS SELL</Label><ValueSm localize size={22}><GameLocalizedMessage3 message={"{{v1}} credits"} values={{v1: (quote?.total.toLocaleString())}} /></ValueSm></View>
          <Btn3D label="Post offer" material="blue" icon={<ArrowLeftRight size={17} color="#FFFFFF" />} disabled={locked || !!quote?.reason}
            onPress={() => commit('Post a 24-hour offer?', `${quote?.qty} ${COMMERCE_GOODS[good].name} enter escrow at ${quote?.unitPrice} credits per unit. Total if fully sold: ${quote?.total.toLocaleString()} credits. Buyers may fill part or all; unsold goods return when withdrawn or expired.`, () => { void command('post', { good, quantity: quote?.qty, price: quote?.unitPrice }); })} />
          {!!quote?.reason && <Caption localize ink="warn" size={11}>{quote.reason}</Caption>}
          <SectionTitle title="Your open offers" value={`${data.mine?.length ?? 0}/10`} />
          {(data.mine ?? []).map(offer => <View style={s.entry} key={offer.id}><View style={s.row}><View style={s.flex}><ValueSm localize size={15}>{COMMERCE_GOODS[offer.good].name}</ValueSm><Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} unsold / {{v2}} credits each"} values={{v1: (offer.remaining), v2: (offer.price)}} /></Caption></View>
            <Btn3D label="Withdraw" accessibilityLabel={`Withdraw offer ${offer.id}`} size="sm" material="steel" disabled={locked} onPress={() => commit('Withdraw this offer?', `${offer.remaining} unsold ${COMMERCE_GOODS[offer.good].name} return from escrow. Completed sales are not reversed.`, () => { void command('cancel', { id: offer.id }); })} /></View></View>)}
          {!data.mine?.length && <Caption localize size={12}>No goods currently listed for sale.</Caption>}
        </>}
        {view === 'produce' && <>
          <SectionTitle title="World production" value="1 batch at a time" />
          {a.batch_good ? <View style={s.notice}><View style={s.row}><Factory size={20} color={ink.good} /><View style={s.flex}><ValueSm size={16}>{a.batch_qty} {COMMERCE_GOODS[a.batch_good].name}</ValueSm><Caption localize size={12} ink="good">{a.batch_due && Date.parse(a.batch_due) > now ? <GameLocalizedMessage message={"{{v1}} remaining"} values={{v1: (commerceWait(a.batch_due, now))}} /> : 'Batch finished / awaiting server update'}</Caption></View></View></View> : <>
            <Tabs3D tabs={['10', '50', '100'].map(key => ({ key, label: `${key} units` }))} active={batch} onChange={setBatch} material="teal" />
            <View style={s.summary}><View style={s.flex}><Label localize size={10}>BATCH COST</Label><ValueSm size={20}>{rule ? (rule.unit_cost * Number(batch)).toLocaleString() : '--'}</ValueSm><Caption localize size={11}>world credits</Caption></View>
              <View style={s.flex}><Label localize size={10}>COMPLETES IN</Label><ValueSm localize size={20}><GameLocalizedMessage message={"{{v1}} min"} values={{v1: (Number(batch) / 5)}} /></ValueSm><Caption localize size={11}>{COMMERCE_GOODS[good].name}</Caption></View></View>
            <Btn3D label={`Produce ${batch}`} material="teal" icon={<Factory size={17} color="#FFFFFF" />} disabled={locked || !!batchReason}
              onPress={() => commit('Commission a verified batch?', `Pay ${credits((rule?.unit_cost ?? 0) * Number(batch))} now for ${batch} ${COMMERCE_GOODS[good].name}. Completion in ${Number(batch) / 5} minutes. No refund after commissioning.`, () => { void command('produce', { good, quantity: Number(batch) }); })} />
            {!!batchReason && <Caption localize size={11} ink="warn">{batchReason}</Caption>}
          </>}
          <View style={s.section}><View style={s.row}><Truck size={21} color={ink.good} /><View style={s.flex}><ValueSm localize size={16}>Army supply delivery</ValueSm><Caption localize size={12}><GameLocalizedMessage2 message={"5 {{v1}} for {{v2}} army supplies"} values={{v1: (goodLabels[good]), v2: ((rule?.supply_value ?? 0) * 5)}} /></Caption></View></View>
            <Btn3D label="Deliver 5" material="steel" size="sm" disabled={locked || !rule || a.stock[good] < 5 || a.supplies + rule.supply_value * 5 > 500}
              onPress={() => commit('Deliver to the quartermaster?', `Consume 5 ${COMMERCE_GOODS[good].name} for ${(rule?.supply_value ?? 0) * 5} verified military supplies.`, () => { void command('fulfil', { good, quantity: 5 }); })} />
            {a.stock[good] < 5 ? <Caption localize size={11} ink="warn"><GameLocalizedMessage2 message={"Need {{v1}} more units"} values={{v1: (5 - a.stock[good])}} /></Caption> : rule && a.supplies + rule.supply_value * 5 > 500 ? <Caption localize size={11} ink="warn">Army supply storage is full for this delivery</Caption> : null}
          </View>
        </>}
        <View style={s.section}>
          <Pressable accessibilityRole="button" accessibilityLabel="Trade history" accessibilityState={{ expanded: history }} onPress={() => setHistory(v => !v)} style={s.disclosure}>
            <History size={18} color={ink.muted} /><ValueSm localize size={14} style={s.flex}>Trade history</ValueSm><ChevronDown size={18} color={ink.muted} style={{ transform: [{ rotate: history ? '180deg' : '0deg' }] }} />
          </Pressable>
          {history && <>{(data.history ?? []).map(receipt => <View key={receipt.id} style={s.entry}><View style={s.row}><ValueSm size={14} style={s.flex}>{receipt.side === 'buy' ? 'Bought' : 'Sold'} {receipt.quantity} {goodLabels[receipt.good]}</ValueSm><Label localize size={10} ink={receipt.side === 'sell' ? 'good' : 'primary'}><GameLocalizedMessage2 message={"{{v1}}{{v2}} credits"} values={{v1: (receipt.side === 'sell' ? '+' : '-'), v2: ((receipt.quantity * receipt.price).toLocaleString())}} translateValues={["v1"]} /></Label></View><Caption size={11}>{receipt.counterparty} / {new Date(receipt.created_at).toLocaleString()}</Caption></View>)}
            {!data.history?.length && <Caption localize>No completed trades yet.</Caption>}</>}
        </View>
      </> : <>
        <View style={s.row}><CityContactArt id="ivo" color="#4EA28B" /><View style={s.flex}><ValueSm localize size={17}>Your industrial network</ValueSm><Caption localize size={12}><GameLocalizedMessage2 message={"{{v1}}/2 estate branches owned"} values={{v1: (data.ventures?.filter(v => v.owner_id === owner).length ?? 0)}} /></Caption></View></View>
        {[...(data.ventures ?? [])].sort((left, right) => Number(right.owner_id === owner) - Number(left.owner_id === owner)).map(venture =>
          <CompanyBranch key={venture.id} venture={venture} data={data} now={now} locked={locked} onConfirm={onConfirm} command={command} />)}
        {!data.ventures?.length && <Caption localize>No company branches available on this server.</Caption>}
        <Caption localize size={11}>Output banks for up to 24 completed hours. Branches belong to your estate; purchases are permanent.</Caption>
      </>}
    </>}
  </View>;
}

function SectionTitle({ title, value }: { title: string; value: string }) {
  return <View style={s.row}><ValueSm localize size={16} style={s.flex}>{title}</ValueSm><Caption size={11}>{value}</Caption></View>;
}

function GoodChoice({ id, amount, selected, disabled, onPress }: { id: CommerceGood; amount: number; selected: boolean; disabled: boolean; onPress: () => void }) {
  const ink = useInk();
  return <Pressable accessibilityRole="tab" accessibilityLabel={COMMERCE_GOODS[id].name} accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={[s.goodChoice, { borderColor: selected ? ink.good : `${ink.muted}66`, backgroundColor: selected ? `${ink.good}16` : 'transparent' }]}>
    <Boxes size={17} color={COMMERCE_GOODS[id].color} /><ValueSm localize size={12}>{goodLabels[id]}</ValueSm><Caption size={10}>{amount.toLocaleString()}</Caption>
  </Pressable>;
}

function UnlockStatus({ account, now, onArmy }: { account: NonNullable<CommerceSnapshot['account']>; now: number; onArmy: () => void }) {
  const status = commerceUnlock(account, now), ink = useInk();
  return <View style={s.notice}>
    <ValueSm localize size={15}>Trading access</ValueSm>
    <View style={s.row}>{status.timeReady ? <Check size={16} color={ink.good} /> : <Clock3 size={16} color={ink.warn} />}<Caption localize size={12} style={s.flex}>{status.timeReady ? '24-hour exchange membership complete' : <GameLocalizedMessage message={"Membership active in {{v1}}"} values={{v1: (status.wait)}} />}</Caption></View>
    <View style={s.row}>{status.troopsReady ? <Check size={16} color={ink.good} /> : <ShieldCheck size={16} color={ink.warn} />}<Caption localize size={12} style={s.flex}><GameLocalizedMessage2 message={"{{v1}}/20 world troops trained"} values={{v1: (Math.min(20, account.trained_total))}} /></Caption>
      {!status.troopsReady && <Btn3D label="Open world army" size="sm" material="steel" onPress={onArmy} />}</View>
    <Caption localize size={11} ink={status.settling ? 'warn' : 'soft'}>{status.settling ? 'Requirements complete / awaiting server verification' : 'Production and army deliveries are available before trading unlocks.'}</Caption>
  </View>;
}

function CompanyBranch({ venture, data, now, locked, onConfirm, command }: {
  venture: CommerceVenture; data: CommerceSnapshot; now: number; locked: boolean;
  onConfirm: (value: CommerceConfirmation) => void; command: ReturnType<typeof useCommerce>['command'];
}) {
  const [review, setReview] = useState(false), [approach, setApproach] = useState<CommerceApproach>('preserve');
  const ink = useInk(), a = data.account!, mine = venture.owner_id === a.owner_id;
  const terms = acquisitionTerms(venture, approach), reason = acquisitionBlock(data, venture, approach);
  const integrating = !!venture.integrates_at && Date.parse(venture.integrates_at) > now;
  const full = a.stock[venture.good] + a.reserved[venture.good] + venture.ready > a.capacity;
  return <Panel padding={14} bodyStyle={s.stack}>
    <View style={s.row}><Building2 size={25} color={COMMERCE_GOODS[venture.good].color} /><View style={s.flex}><ValueSm size={17}>{venture.name}</ValueSm><Caption localize size={11}>{COMMERCE_GOODS[venture.good].name}</Caption></View>
      <Label localize size={9} ink={mine ? 'good' : 'muted'}>{mine ? 'OWNED' : venture.owner_id ? 'ACQUIRED' : 'AVAILABLE'}</Label></View>
    {mine ? <>
      <View style={s.summary}><View style={s.flex}><Label localize size={9}>PRODUCTION</Label><ValueSm localize size={18}><GameLocalizedMessage2 message={"{{v1}} / hr"} values={{v1: (venture.output ?? venture.hourly_output)}} /></ValueSm></View>
        <View style={s.flex}><Label localize size={9}>{integrating ? 'INTEGRATION' : 'READY TO COLLECT'}</Label><ValueSm size={18}>{integrating ? commerceWait(venture.integrates_at!, now) : venture.ready}</ValueSm></View></View>
      <Btn3D label={`Collect ${venture.ready}`} material="teal" size="sm" disabled={locked || integrating || !venture.ready || full}
        onPress={() => onConfirm({ title: 'Collect company output?', description: `${venture.ready} ${COMMERCE_GOODS[venture.good].name} will enter verified storage. Production banks at most 24 completed hours.`, confirm: () => { void command('collect', { id: venture.id }); } })} />
      <Caption localize size={11} ink={full ? 'warn' : 'soft'}>{integrating ? 'Production starts after integration.' : full ? 'Free storage before collecting this output.' : !venture.ready ? 'First collection follows a completed production hour.' : <GameLocalizedMessage message={"{{v1}} branch"} values={{v1: (venture.approach === 'modernize' ? 'Modernized' : 'Preserved')}} />}</Caption>
    </> : venture.owner_id ? <Caption localize><GameLocalizedMessage2 message={"Owned by {{v1}}"} values={{v1: (venture.owner_name ?? 'another player')}} /></Caption> : <>
      <Caption localize size={12}>{venture.background}</Caption>
      {!review ? <><View style={s.row}><ValueSm localize size={15}><GameLocalizedMessage2 message={"From {{v1}} credits"} values={{v1: (venture.asking_price.toLocaleString())}} /></ValueSm><Caption localize size={11}><GameLocalizedMessage2 message={"{{v1}} units / hr"} values={{v1: (venture.hourly_output)}} /></Caption></View>
        <Btn3D label="Review company" accessibilityLabel={`Review ${venture.name}`} material="steel" size="sm" onPress={() => setReview(true)} /></> : <>
        <Tabs3D tabs={[{ key: 'preserve', label: 'Preserve' }, { key: 'modernize', label: 'Modernize' }]} active={approach} onChange={key => setApproach(key as CommerceApproach)} material="teal" />
        <View style={s.summary}><View style={s.flex}><Label localize size={9}>TOTAL PRICE</Label><ValueSm size={18}>{terms.cost.toLocaleString()}</ValueSm><Caption localize size={10}>world credits</Caption></View>
          <View style={s.flex}><Label localize size={9}>OUTPUT</Label><ValueSm localize size={18}><GameLocalizedMessage2 message={"{{v1}} / hr"} values={{v1: (terms.output)}} /></ValueSm><Caption localize size={10}><GameLocalizedMessage2 message={"after {{v1}}m integration"} values={{v1: (terms.minutes)}} /></Caption></View></View>
        {approach === 'modernize' && <Caption localize size={11}>Includes 900 credits and 30 minutes of modernization for +2 units / hr.</Caption>}
        <Btn3D label="Acquire company" accessibilityLabel={`Acquire ${venture.name}`} material="gold" size="sm" disabled={locked || !!reason}
          onPress={() => onConfirm({ title: `Acquire ${venture.name}?`, description: `${credits(terms.cost)} are committed permanently. ${approach === 'modernize' ? 'Modernization' : 'Integration'} takes ${terms.minutes} minutes, then produces ${terms.output} ${COMMERCE_GOODS[venture.good].name} per hour. First collection is one completed hour later. This is your estate's local branch; no resale or refund.`, confirm: () => { void command('acquire', { id: venture.id, approach }); } })} />
        {!!reason && <Caption localize size={11} ink="warn">{reason}</Caption>}
        <Pressable accessibilityRole="button" accessibilityLabel={`Close review of ${venture.name}`} onPress={() => setReview(false)} style={s.disclosure}><Caption localize size={12}>Close review</Caption><ChevronDown size={16} color={ink.muted} /></Pressable>
      </>}
    </>}
  </Panel>;
}

const s = StyleSheet.create({
  body: { gap: 12, minWidth: 0 }, stack: { gap: 10 }, flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  wallet: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingTop: 8 }, balance: { flexGrow: 1, flexBasis: 120, gap: 3 },
  notice: { gap: 9, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#879D9A55' },
  goods: { flexDirection: 'row', gap: 6, marginTop: 4 },
  goodChoice: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 6, minHeight: 78, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', gap: 4 },
  stockLine: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  price: { alignItems: 'flex-end', gap: 3 }, action: { flexBasis: 118, flexGrow: 1, minWidth: 0 },
  entry: { gap: 7, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#879D9A44' },
  section: { gap: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#879D9A55' },
  empty: { alignItems: 'center', gap: 12, paddingVertical: 24 }, inputs: { flexDirection: 'row', gap: 12 },
  inputWell: { padding: 8 }, input: { minHeight: 42, fontSize: 17 },
  total: { gap: 4, paddingVertical: 6 }, summary: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, paddingVertical: 8 },
  disclosure: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'space-between' },
});
