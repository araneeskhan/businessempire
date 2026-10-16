import { acquisitionBlock, commerceUnlock, commerceWait, offerBlock, productionBlock, sellQuote } from './commercePresentation';
import type { CommerceSnapshot, CommerceOffer, CommerceVenture } from './commerce';

const now = Date.UTC(2026, 9, 15, 12);
const offer: CommerceOffer = { id: 'one', seller_id: 'bob', seller_name: 'Bob', seller_code: null, good: 'steel', remaining: 40, price: 8, expires_at: new Date(now + 3_600_000).toISOString() };
const venture: CommerceVenture = { id: 'workshop', name: 'Workshop', good: 'steel', asking_price: 2400, hourly_output: 4, integration_minutes: 30, background: '', owner_id: null, owner_name: null, approach: null, output: null, integrates_at: null, ready: 0 };
let snapshot: CommerceSnapshot;
beforeEach(() => {
  snapshot = { server_now: new Date(now).toISOString(), account: { owner_id: 'alice', world_id: 1, credits: 3000, supplies: 0,
    stock: { steel: 50, fuel: 0, chips: 0, pharma: 0 }, reserved: { steel: 0, fuel: 0, chips: 0, pharma: 0 }, capacity: 2000,
    eligible: true, eligible_at: new Date(now - 60_000).toISOString(), trained_total: 20, trade_left: 200, batch_good: null, batch_qty: 0, batch_due: null },
    goods: [{ id: 'steel', name: 'Steel', unit_cost: 2, min_price: 4, max_price: 24, supply_value: 2 }], mine: [], ventures: [venture] };
});
it('quotes actual proceeds and rejects quantities above available, not reserved stock', () => {
  expect(sellQuote(snapshot, 'steel', '50', '8')).toEqual({ qty: 50, unitPrice: 8, total: 400, reason: null });
  snapshot.account!.reserved.steel = 100;
  expect(sellQuote(snapshot, 'steel', '51', '8').reason).toContain('Only 50');
});
it.each([['-1','8'],['201','8'],['10','3'],['10','25'],['NaN','8']])('blocks invalid sale %s at %s', (qty, price) => {
  expect(sellQuote(snapshot,'steel',qty,price).reason).not.toBeNull();
});
it('requires a price rule and enforces open offer limit', () => {
  snapshot.goods=[];expect(sellQuote(snapshot,'steel','10','8').reason).toContain('Price limits unavailable');
  snapshot.goods=[{id:'steel',name:'Steel',unit_cost:2,min_price:4,max_price:24,supply_value:2}];
  snapshot.mine=Array.from({length:10},()=>offer);expect(sellQuote(snapshot,'steel','10','8').reason).toContain('Maximum 10');
});
it('identifies eligibility, quota, funds, storage and expired offer blockers', () => {
  const a=snapshot.account!;
  a.eligible=false;expect(offerBlock(snapshot,offer,now)).toContain('requirements');a.eligible=true;
  a.trade_left=0;expect(offerBlock(snapshot,offer,now)).toContain('allowance');a.trade_left=200;
  a.credits=7;expect(offerBlock(snapshot,offer,now)).toContain('credits');a.credits=3000;
  a.reserved.steel=1950;expect(offerBlock(snapshot,offer,now)).toContain('Storage full');a.reserved.steel=0;
  expect(offerBlock(snapshot,offer,now+3_600_000)).toContain('expired');
  expect(offerBlock(snapshot,offer,now)).toBeNull();
});
it('leaves production available before trade unlock and includes reserved storage', () => {
  snapshot.account!.eligible=false;expect(productionBlock(snapshot,'steel',10)).toBeNull();
  snapshot.account!.reserved.steel=1945;expect(productionBlock(snapshot,'steel',10)).toContain('storage');
});
it('blocks simultaneous batches and unaffordable manufacture', () => {
  snapshot.account!.batch_good='fuel';expect(productionBlock(snapshot,'steel',10)).toContain('already running');
  snapshot.account!.batch_good=null;snapshot.account!.credits=5;expect(productionBlock(snapshot,'steel',10)).toContain('15 more');
});
it('keeps the server eligibility flag authoritative after local countdown completion', () => {
  snapshot.account!.eligible=false;expect(commerceUnlock(snapshot.account!,now)).toMatchObject({timeReady:true,troopsReady:true,settling:true});
  expect(sellQuote(snapshot,'steel','10','8').reason).toContain('requirements');
});
it('evaluates both unlock conditions independently', () => {
  snapshot.account!.eligible_at=new Date(now+3_661_000).toISOString();snapshot.account!.trained_total=7;
  expect(commerceUnlock(snapshot.account!,now)).toMatchObject({timeReady:false,troopsReady:false,wait:'1h 2m'});
  expect(commerceWait('invalid',now)).toBe('Awaiting server update');
});
it('quotes the approach-specific shortfall and estate ownership limit', () => {
  expect(acquisitionBlock(snapshot,venture,'preserve')).toBeNull();
  expect(acquisitionBlock(snapshot,venture,'modernize')).toContain('300 more');
  snapshot.ventures=[{...venture,owner_id:'alice'},{...venture,id:'two',owner_id:'alice'}];
  expect(acquisitionBlock(snapshot,venture,'preserve')).toContain('already owns 2');
});
