import { D, deserializeDecimal, toNumberSafe } from './num';

it('never returns non-finite values or throws from the safe number boundary', () => {
  for (const value of [null, undefined, NaN, Infinity, -Infinity, 'bad', D('NaN'), D('1e400'), { toNumber() { throw new Error('bad'); } }]) {
    expect(Number.isFinite(toNumberSafe(value))).toBe(true);
  }
  expect(toNumberSafe(D('1e400'))).toBe(Number.MAX_VALUE);
  expect(toNumberSafe(D('-1e400'))).toBe(-Number.MAX_VALUE);
});

it('rejects invalid Decimal values but preserves valid balances beyond JS number range', () => {
  for (const value of [NaN, Infinity, 'NaN', 'Infinity', D('NaN'), D('Infinity')]) {
    expect(deserializeDecimal(value, 123).eq(123)).toBe(true);
  }
  expect(deserializeDecimal('1e400').eq(D('1e400'))).toBe(true);
});
