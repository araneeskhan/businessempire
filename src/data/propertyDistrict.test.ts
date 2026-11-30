import { districtAppearanceKey, suggestPropertyLot, filterPropertyLots, propertyWorkProgress, lotAppearance, propertyLotPosition, propertyPosition, type PropertyLot } from './propertyDistrict';

const lot = (index: number, patch: Partial<PropertyLot> = {}): PropertyLot => ({
  id: `property-${index}`, name: `Business ${index}`, tier: 'apartment', count: index % 2,
  level: 0, condition: 100, cost: 100, income: 1, work: 'none', ...patch,
});
it('keeps every property type in one neighborhood without duplicating owned units', () => {
  const lots = Array.from({ length: 12 }, (_, index) => lot(index, { count: 1_000_000 }));
  expect(filterPropertyLots(lots, '', false)).toEqual(lots);
});
it('filters owned types, searches translated names, and safely handles empty results', () => {
  const lots = Array.from({ length: 12 }, (_, index) => lot(index));
  expect(filterPropertyLots(lots, '', true)).toHaveLength(6);
  expect(filterPropertyLots(lots, ' APPARTEMENT ', false, row => row.id === 'property-0' ? 'Appartement' : row.name)).toHaveLength(1);
  expect(filterPropertyLots(lots, 'missing', false)).toEqual([]);
  expect(filterPropertyLots([lot(0, { work: 'purchase' })], '', true)).toHaveLength(1);
});
it('bounds visual upgrades and wear, while changing the model for purchases and work', () => {
  expect(lotAppearance(lot(0, { level: 10000, condition: -1 }))).toMatchObject({ floors: 8, condition: 0 });
  expect(lotAppearance(lot(0, { level: NaN, condition: NaN }))).toMatchObject({ floors: 3, condition: 100 });
  const key = districtAppearanceKey([lot(0)]);
  expect(districtAppearanceKey([lot(0, { cost: 999, income: 999 })])).toBe(key);
  for (const patch of [{ count: 1 }, { level: 1 }, { condition: 50 }, { work: 'purchase' as const }, { work: 'refurbish' as const }]) {
    expect(districtAppearanceKey([lot(0, patch)])).not.toBe(key);
  }
});
it.each([false, true])('leaves clear spacing between all twelve plots (wide: %s)', wide => {
  const points = Array.from({ length: 12 }, (_, index) => propertyLotPosition(index, wide, 12));
  expect(new Set(points.map(point => point.join(':'))).size).toBe(12);
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    expect(Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1])).toBeGreaterThan(9);
  }
});
it('computes countdowns from persisted deadlines without completing jobs in the view', () => {
  const job = lot(0, { work: 'upgrade', startedAt: 1000, completesAt: 61000 });
  expect(propertyWorkProgress(job, 31000)).toMatchObject({ time: '0:30', progress: .5, remaining: 30 });
  expect(propertyWorkProgress(job, 0).progress).toBe(0);
  expect(propertyWorkProgress(job, 100000)).toMatchObject({ time: '0:00', progress: 1 });
  expect(propertyWorkProgress(lot(0, { completesAt: 3724000 }), 0).time).toBe('1:02:04');
  expect(propertyWorkProgress(lot(0, { completesAt: NaN }), 0).time).toBe('0:00');
  expect(districtAppearanceKey([job])).toBe(districtAppearanceKey([{ ...job, completesAt: 71000 }]));
});
it('retains scattered business locations across search, owned filters and viewport sizes', () => {
  expect(propertyPosition('skyscraper')).toEqual([-7,-18]);
  expect(propertyPosition('airport')).toEqual([-13,18]);
  const positions = Array.from({length:12},(_,index)=>propertyLotPosition(index));
  expect(new Set(positions.map(([x])=>x)).size).toBeGreaterThan(6);
  expect(propertyLotPosition(5,true,1)).toEqual(propertyLotPosition(5,false,12));
});

describe('suggestPropertyLot', () => {
  const lot = (id: string, cost: number, count = 0, income = 0, work: PropertyLot['work'] = 'none'): PropertyLot =>
    ({ id, name: id, tier: 'apartment', count, level: 0, condition: 100, cost, income, work });
  it('prefers the cheapest affordable type the player does not own yet', () => {
    expect(suggestPropertyLot([lot('a', 50, 3, 3), lot('b', 400), lot('c', 200)], 1000)).toEqual({ lot: expect.objectContaining({ id: 'c' }), kind: 'new' });
  });
  it('otherwise picks the owned type with the fastest payback per unit', () => {
    // a: 100 / (10/10) = 100 s · b: 300 / (12/2) = 50 s
    expect(suggestPropertyLot([lot('a', 100, 10, 10), lot('b', 300, 2, 12), lot('c', 5000)], 1000))
      .toEqual({ lot: expect.objectContaining({ id: 'b' }), kind: 'payback' });
  });
  it('names the cheapest type to save for when nothing is affordable', () => {
    expect(suggestPropertyLot([lot('a', 900), lot('b', 300)], 10)).toEqual({ lot: expect.objectContaining({ id: 'b' }), kind: 'save' });
  });
  it('never suggests a lot with work running, and returns null when nothing can be bought', () => {
    expect(suggestPropertyLot([lot('a', 10, 0, 0, 'purchase'), lot('b', 20)], 100)?.lot.id).toBe('b');
    expect(suggestPropertyLot([lot('a', 10, 0, 0, 'upgrade')], 100)).toBeNull();
    expect(suggestPropertyLot([], 100)).toBeNull();
    expect(suggestPropertyLot([lot('a', 10)], NaN)?.kind).toBe('save');
  });
});
