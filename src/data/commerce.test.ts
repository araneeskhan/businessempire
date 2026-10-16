import { acquisitionTerms, commerceBuyMax, commerceInteger, type CommerceSnapshot, type CommerceOffer, type CommerceVenture } from './commerce';
const account: NonNullable<CommerceSnapshot['account']> = { owner_id: 'alice', world_id: 1, credits: 100, supplies: 300,
  stock: { steel: 10, fuel: 0, chips: 0, pharma: 0 }, reserved: { steel: 0, fuel: 0, chips: 0, pharma: 0 }, capacity: 2000,
  eligible: true, eligible_at: '', trained_total: 20, trade_left: 200, batch_good: null, batch_qty: 0, batch_due: null };
const offer: CommerceOffer = { id: 'offer', seller_id: 'bob', seller_name: 'Bob', seller_code: 'BE-BOB', good: 'steel', remaining: 30, price: 8, expires_at: '' };
describe('commerce quotes', () => {
  test.each(['', '-1', '1.5', 'NaN', 'Infinity', '1e2', '0', '201'])('rejects invalid quantity %s', text => expect(commerceInteger(text,1,200)).toBeNull());
  test('accepts bounded integers and whitespace', () => { expect(commerceInteger(' 10 ',1,200)).toBe(10); expect(commerceInteger('200',1,200)).toBe(200); });
  test('max obeys credits, stock and escrow capacity', () => {
    expect(commerceBuyMax({ server_now: '', account }, offer)).toBe(12);
    expect(commerceBuyMax({ server_now: '', account: { ...account, credits: 20000, stock: { ...account.stock, steel: 1990 }, reserved: { ...account.reserved, steel: 5 } } }, offer)).toBe(5);
    expect(commerceBuyMax({ server_now: '', account: { ...account, trade_left: 3 } }, offer)).toBe(3);
  });
  test('self, gated, missing and zero-price offers cannot quote', () => {
    expect(commerceBuyMax({ server_now: '', account }, { ...offer, seller_id: 'alice' })).toBe(0);
    expect(commerceBuyMax({ server_now: '', account: { ...account, eligible: false } }, offer)).toBe(0);
    expect(commerceBuyMax({ server_now: '', account: null }, offer)).toBe(0);
    expect(commerceBuyMax({ server_now: '', account }, { ...offer, price: 0 })).toBe(0);
  });
  test('acquisition approach affects capital, integration and output', () => {
    const v = { asking_price: 2400, integration_minutes: 30, hourly_output: 4 } as CommerceVenture;
    expect(acquisitionTerms(v,'preserve')).toEqual({ cost: 2400, minutes: 30, output: 4 });
    expect(acquisitionTerms(v,'modernize')).toEqual({ cost: 3300, minutes: 60, output: 6 });
  });
});
