// Suffixes for idle-game number display
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/**
 * Formats a number as a money string.
 * Supports up to Decillion; falls back to scientific notation beyond that.
 * Negative values are prefixed with '−' (use the returned string's leading char to detect).
 */
export function formatMoney(amount: number, opts?: { decimals?: number; prefix?: string }): string {
  const prefix = opts?.prefix ?? '$';
  const decimals = opts?.decimals ?? 2;

  if (!isFinite(amount)) return `${prefix}∞`;

  const negative = amount < 0;
  const abs = Math.abs(amount);

  if (abs < 1_000) return `${negative ? '−' : ''}${prefix}${abs.toFixed(decimals)}`;

  // Find the right suffix tier
  const tier = Math.min(Math.floor(Math.log10(abs) / 3), SUFFIXES.length - 1);

  if (tier < SUFFIXES.length) {
    const scaled = abs / Math.pow(10, tier * 3);
    return `${negative ? '−' : ''}${prefix}${scaled.toFixed(decimals)}${SUFFIXES[tier]}`;
  }

  // Beyond Decillion → scientific notation
  return `${negative ? '−' : ''}${prefix}${abs.toExponential(2)}`;
}

/** Formats as +$X.XXM or −$X.XXM with explicit sign. Used for P&L displays. */
export function formatDelta(amount: number): string {
  if (amount >= 0) return `+${formatMoney(amount)}`;
  return formatMoney(amount); // already prefixed with −
}

/** Formats income per second consistently: always "+$X.XX/s" */
export function formatIPS(ips: number): string {
  return `+${formatMoney(ips)}/s`;
}

/** Formats plain number (XP, counts) without $ prefix */
export function formatNumber(n: number): string {
  return formatMoney(n, { prefix: '' });
}
