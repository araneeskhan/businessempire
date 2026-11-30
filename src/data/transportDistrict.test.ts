import {nextTransportStep,transportPosition,transportAppearanceKey,type TransportLot} from './transportDistrict';
const lot:TransportLot={id:'taxi',name:'Taxi Cab',category:'road',count:1,level:0,locked:false,seized:false,working:false};
it('keeps each fleet in its own stable facility',()=>{
 expect(transportPosition('taxi')[0]).toBeLessThan(0);expect(transportPosition('taxi')[1]).toBeGreaterThan(0);
 expect(transportPosition('commuter_rail')[1]).toBeLessThan(0);expect(transportPosition('airline')[0]).toBeGreaterThan(0);
 expect(transportPosition('cargo_ship')[1]).toBeGreaterThan(0);
 expect(transportPosition('taxi')).not.toBe(transportPosition('taxi'));
});
it('caps visible vehicle copies and ignores countdown ticks when rendering models',()=>{
 expect(transportAppearanceKey([{...lot,count:3}])).toBe(transportAppearanceKey([{...lot,count:50000}]));
 expect(transportAppearanceKey([{...lot,completesAt:100}])).toBe(transportAppearanceKey([{...lot,completesAt:200}]));
 for(const change of [{level:1},{locked:true},{seized:true},{working:true}])expect(transportAppearanceKey([{...lot,...change}])).not.toBe(transportAppearanceKey([lot]));
});

describe('nextTransportStep', () => {
  const v = (id: string, count = 0, extra: Partial<TransportLot> = {}): TransportLot => ({ ...lot, id, name: id, count, ...extra });
  const cost: Record<string, number> = { a: 100, b: 50, c: 400, d: 20 };
  const costOf = (l: TransportLot) => cost[l.id];
  it('sends an empty fleet to its cheapest open vehicle, affordable or not', () => {
    expect(nextTransportStep([v('a'), v('b'), v('d', 0, { locked: true })], 0, costOf)).toEqual({ lot: expect.objectContaining({ id: 'b' }), kind: 'first' });
  });
  it('then suggests the cheapest affordable type not owned yet, and nothing when none is', () => {
    expect(nextTransportStep([v('a', 2), v('b'), v('c')], 500, costOf)).toEqual({ lot: expect.objectContaining({ id: 'b' }), kind: 'new' });
    expect(nextTransportStep([v('a', 2), v('c')], 300, costOf)).toBeNull();
  });
  it('skips locked, seized and busy vehicles', () => {
    expect(nextTransportStep([v('a', 1), v('b', 0, { seized: true }), v('d', 0, { working: true })], 1000, costOf)).toBeNull();
    expect(nextTransportStep([], 1000, costOf)).toBeNull();
  });
});
