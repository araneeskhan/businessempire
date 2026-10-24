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
  try {
    const n = typeof d === 'number' ? d : typeof d === 'string' ? Number(d)
      : d != null && typeof (d as { toNumber?: unknown }).toNumber === 'function'
        ? (d as { toNumber: () => number }).toNumber() : 0;
    if (typeof n !== 'number' || Number.isNaN(n)) return 0;
    return Math.max(-Number.MAX_VALUE, Math.min(Number.MAX_VALUE, n));
  } catch { return 0; }
};

/**
 * Coerce anything that might be a Decimal back into one.
 *
 * ⚠️ THE FALLBACK IS A DATA-LOSS PATH, SO IT MUST BE THE LAST RESORT.
 * `normalizeSaveFields` calls this as `deserializeDecimal(merged.money, 500)`,
 * so every branch that gives up here does not return "unknown" — it returns a
 * player's balance reset to the STARTING $500, silently, with nothing on screen
 * to say a save was just flattened.
 *
 * It used to accept only `instanceof Decimal | string | number`, and that
 * `instanceof` is the fragile part: it compares CLASS IDENTITY, not shape. When
 * two copies of `break_infinity.js` end up in one bundle — or under Fast
 * Refresh, where `gameStore.ts`'s own `resetGameToFresh` comment documents a
 * stale closure handing back "a value that looks like a Decimal" from a
 * previous module evaluation — a perfectly valid, fully-populated Decimal fails
 * the check and falls through to $500. `toNumberSafe` three functions up already
 * duck-types `toNumber` for exactly this reason; the two disagreed, so the same
 * object read correctly in every derived stat and was destroyed on save load.
 *
 * Duck-typing it costs one branch and turns a silent wipe into a correct value.
 */
export const deserializeDecimal = (
  value: unknown,
  fallback: number = 0,
): Decimal => {
  if (value instanceof Decimal && Number.isFinite(value.mantissa) && Number.isFinite(value.exponent)
    && value.exponent < 9e15) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    try {
      const rebuilt = new Decimal(value);
      if (Number.isFinite(rebuilt.mantissa) && Number.isFinite(rebuilt.exponent) && rebuilt.exponent < 9e15) return rebuilt;
    } catch { /* fall through */ }
  }
  // A Decimal-like from a different copy of the class (see above). Rebuild it
  // rather than throwing the balance away.
  //
  // `toNumber` is the marker (every object has a `toString`, so that alone
  // would duck-type anything), but the VALUE is taken from `toString`: this
  // game runs to ~1e30 and well past it late, and `toNumber()` saturates to
  // Infinity above 1e308 — which would fail a finite check and drop straight
  // back into the $500 wipe for exactly the biggest empires. break_infinity's
  // `toString` emits scientific notation that `new Decimal` round-trips
  // losslessly at any magnitude.
  if (value != null && typeof (value as { toNumber?: unknown }).toNumber === 'function') {
    try {
      const rebuilt = new Decimal(String(value));
      if (Number.isFinite(rebuilt.mantissa) && Number.isFinite(rebuilt.exponent) && rebuilt.exponent < 9e15) return rebuilt;
    } catch { /* fall through */ }
  }
  return new Decimal(fallback);
};
