import {
  OVERDUE_PENALTY, GARNISH_RATE, ARREARS_AUDIT_MULTIPLE, MAX_GARNISH_CATCHUP_MS,
  overduePenalty, settleOverdue, garnishMultiplier, garnishFromNet, garnishStep,
  arrearsEtaMs, arrearsTriggerAudit, taxStatus,
} from './tax';

describe('the late fee', () => {
  it('is 20%, per the product rule', () => {
    expect(OVERDUE_PENALTY).toBe(0.20);
    expect(overduePenalty(1_000)).toBe(200);
    expect(overduePenalty(12_345)).toBe(2_469);
  });

  it('is zero for a zero, negative or non-finite bill', () => {
    expect(overduePenalty(0)).toBe(0);
    expect(overduePenalty(-500)).toBe(0);
    expect(overduePenalty(NaN)).toBe(0);
    expect(overduePenalty(Infinity)).toBe(0);
  });
});

describe('settleOverdue', () => {
  it('takes bill + penalty from cash when the player can cover it', () => {
    const r = settleOverdue(1_000, 5_000);
    expect(r.total).toBe(1_200);
    expect(r.fromCash).toBe(1_200);
    expect(r.toArrears).toBe(0);
    expect(r.settledInFull).toBe(true);
  });

  it('takes everything it can and puts the rest in arrears', () => {
    const r = settleOverdue(1_000, 500);
    expect(r.fromCash).toBe(500);
    expect(r.toArrears).toBe(700);      // 1200 owed − 500 paid
    expect(r.settledInFull).toBe(false);
  });

  it('puts the whole thing in arrears when the player is broke', () => {
    const r = settleOverdue(1_000, 0);
    expect(r.fromCash).toBe(0);
    expect(r.toArrears).toBe(1_200);
  });

  it('never takes more than is owed, however rich the player is', () => {
    const r = settleOverdue(1_000, 1e15);
    expect(r.fromCash).toBe(1_200);
  });

  it('conserves the total: fromCash + toArrears === total, always', () => {
    for (const bill of [0, 1, 999, 1e6, 1e12]) {
      for (const cash of [0, 1, 500, 1e6, 1e15]) {
        const r = settleOverdue(bill, cash);
        expect(r.fromCash + r.toArrears).toBeCloseTo(r.total, 6);
      }
    }
  });

  it('is a no-op for a zero bill', () => {
    const r = settleOverdue(0, 10_000);
    expect(r).toEqual({ penalty: 0, total: 0, fromCash: 0, toArrears: 0, settledInFull: true });
  });

  it('tolerates junk input rather than producing NaN', () => {
    const r = settleOverdue(NaN, NaN);
    expect(r.total).toBe(0);
    expect(Number.isFinite(r.fromCash)).toBe(true);
    expect(Number.isFinite(r.toArrears)).toBe(true);
  });

  /**
   * ⚠️ THE COMPOUNDING RULE. The penalty is charged on the BILL, so carrying a
   * debt does not make the next late fee larger. Two consecutive missed bills
   * owe exactly 2 × (bill + 20%) — not (bill + 20%) × 1.2 on top of itself.
   */
  it('does not compound the penalty onto arrears already carrying one', () => {
    const first  = settleOverdue(1_000, 0);
    const second = settleOverdue(1_000, 0);
    const debt   = first.toArrears + second.toArrears;
    expect(debt).toBe(2_400);
    expect(debt).toBeLessThan(1_200 * 1.2 + 1_200);   // strictly not geometric
  });
});

describe('garnishment is a multiplier, never a subtraction', () => {
  it('scales income by 1 − rate while in arrears and leaves it alone when clear', () => {
    expect(garnishMultiplier(0)).toBe(1);
    expect(garnishMultiplier(1)).toBeCloseTo(1 - GARNISH_RATE, 10);
    expect(garnishMultiplier(1e12)).toBeCloseTo(1 - GARNISH_RATE, 10);
  });

  it('never takes income to zero — the debt stays payable at any scale', () => {
    for (const ips of [0.01, 1, 1e3, 1e9]) {
      expect(ips * garnishMultiplier(5_000)).toBeGreaterThan(0);
    }
    expect(GARNISH_RATE).toBeGreaterThan(0);
    expect(GARNISH_RATE).toBeLessThan(1);
  });

  it('does not deepen with the size of the debt', () => {
    // A debt-scaled rate is how you build a hole nobody climbs out of.
    expect(garnishMultiplier(100)).toBe(garnishMultiplier(1e15));
  });
});

describe('garnishFromNet', () => {
  it('inverts the multiplier exactly: gross × rate === net × rate/(1−rate)', () => {
    const gross = 1_000;
    const net = gross * garnishMultiplier(1);
    expect(garnishFromNet(net)).toBeCloseTo(gross * GARNISH_RATE, 6);
  });

  it('is zero for zero or nonsense income', () => {
    expect(garnishFromNet(0)).toBe(0);
    expect(garnishFromNet(-5)).toBe(0);
    expect(garnishFromNet(NaN)).toBe(0);
  });
});

describe('garnishStep', () => {
  it('takes nothing when there is no debt', () => {
    expect(garnishStep(0, 1_000, 60_000)).toBe(0);
  });

  it('takes the garnished rate over the elapsed window', () => {
    const net = 700;                         // 1000 gross × 0.7
    const perSec = garnishFromNet(net);      // == 300
    expect(garnishStep(1e9, net, 60_000)).toBeCloseTo(perSec * 60, 6);
  });

  it('never pays off more than is owed', () => {
    expect(garnishStep(50, 1e9, 60_000)).toBe(50);
  });

  it('clamps a long absence so offline time cannot settle the debt outright', () => {
    const net = 700;
    const eightHours = 8 * 60 * 60 * 1000;
    const capped = garnishStep(1e15, net, eightHours);
    expect(capped).toBeCloseTo(garnishFromNet(net) * (MAX_GARNISH_CATCHUP_MS / 1000), 6);
    expect(capped).toBeLessThan(garnishFromNet(net) * (eightHours / 1000));
  });

  it('takes nothing while income is zero', () => {
    expect(garnishStep(5_000, 0, 60_000)).toBe(0);
  });
});

describe('arrearsEtaMs', () => {
  it('is zero with no debt', () => {
    expect(arrearsEtaMs(0, 1_000)).toBe(0);
  });

  it('is finite for ANY positive income — the debt always ends', () => {
    for (const ips of [0.001, 1, 1e6, 1e12]) {
      const eta = arrearsEtaMs(1e9, ips);
      expect(Number.isFinite(eta)).toBe(true);
      expect(eta).toBeGreaterThan(0);
    }
  });

  it('shortens as income rises', () => {
    const slow = arrearsEtaMs(1e6, 100);
    const fast = arrearsEtaMs(1e6, 10_000);
    expect(fast).toBeLessThan(slow);
  });

  it('is Infinity only when nothing is coming in', () => {
    expect(arrearsEtaMs(1_000, 0)).toBe(Infinity);
  });

  it('agrees with garnishStep — stepping for the ETA clears the balance', () => {
    const arrears = 250_000;
    const net = 700;
    const eta = arrearsEtaMs(arrears, net);
    // Step in one-hour slices so the catch-up clamp never truncates a slice.
    let left = arrears;
    let elapsed = 0;
    while (left > 0.01 && elapsed < eta * 2) {
      left -= garnishStep(left, net, MAX_GARNISH_CATCHUP_MS);
      elapsed += MAX_GARNISH_CATCHUP_MS;
    }
    expect(left).toBeLessThanOrEqual(0.01);
    expect(elapsed).toBeLessThanOrEqual(eta + MAX_GARNISH_CATCHUP_MS);
  });
});

describe('the audit is the end of a slope, not the first response', () => {
  it('does not fire for a single missed bill', () => {
    const { toArrears } = settleOverdue(1_000, 0);
    expect(arrearsTriggerAudit(toArrears, 1_000)).toBe(false);
  });

  it('fires once the debt reaches the multiple of the hourly bill', () => {
    expect(arrearsTriggerAudit(1_000 * ARREARS_AUDIT_MULTIPLE, 1_000)).toBe(true);
    expect(arrearsTriggerAudit(1_000 * ARREARS_AUDIT_MULTIPLE - 1, 1_000)).toBe(false);
  });

  it('scales with the empire rather than an absolute figure', () => {
    // The same number of ignored cycles trips it at either scale.
    expect(arrearsTriggerAudit(6e12, 1e12)).toBe(true);
    expect(arrearsTriggerAudit(6e2, 1e2)).toBe(true);
  });

  it('can never fire for a player with no bill', () => {
    expect(arrearsTriggerAudit(1e9, 0)).toBe(false);
    expect(arrearsTriggerAudit(0, 1_000)).toBe(false);
  });

  it('takes several ignored cycles to reach', () => {
    let debt = 0;
    let cycles = 0;
    while (!arrearsTriggerAudit(debt, 1_000) && cycles < 100) {
      debt += settleOverdue(1_000, 0).toArrears;
      cycles++;
    }
    expect(cycles).toBeGreaterThan(1);
    expect(cycles).toBeLessThan(10);
  });
});

describe('taxStatus', () => {
  const base = { auditActive: false, arrears: 0, bill: 0, msUntilDue: 60_000 };

  it('reports the most urgent thing first', () => {
    expect(taxStatus({ ...base, auditActive: true, arrears: 5_000, bill: 900 })).toBe('audit');
    expect(taxStatus({ ...base, arrears: 5_000, bill: 900, msUntilDue: 60_000 })).toBe('arrears');
    expect(taxStatus({ ...base, bill: 900, msUntilDue: 0 })).toBe('overdue');
    expect(taxStatus({ ...base, bill: 900 })).toBe('due');
    expect(taxStatus(base)).toBe('clear');
  });

  it('calls a paid-up empire clear even with the deadline passed', () => {
    expect(taxStatus({ ...base, bill: 0, msUntilDue: -1 })).toBe('clear');
  });
});
