import Decimal from 'break_infinity.js';

export { Decimal };

export const D = (value: number | string): Decimal => new Decimal(value);

// Deliberately typed wider than the signature promises: this has repeatedly
// been called with a value that *should* be a Decimal but wasn't (a raw
// string surviving a JSON round-trip, or worse) — it's the single most-called
// leaf in every derived stat (net worth, on every Dashboard render), so one
// bad value here used to take down the whole screen. Never throw; always
// return a finite number.
export const toNumberSafe = (d: unknown): number => {
  if (d == null) return 0;
  if (typeof d === 'number') return Number.isFinite(d) ? d : 0;
  if (typeof d === 'string') {
    const n = parseFloat(d);
    return Number.isFinite(n) ? n : 0;
  }
  if (d instanceof Decimal) return d.toNumber();
  if (typeof (d as { toNumber?: unknown }).toNumber === 'function') {
    return (d as { toNumber: () => number }).toNumber();
  }
  return 0;
};

export const deserializeDecimal = (
  value: unknown,
  fallback: number = 0,
): Decimal => {
  if (value instanceof Decimal) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    try { return new Decimal(value); } catch { /* fall through */ }
  }
  return new Decimal(fallback);
};
