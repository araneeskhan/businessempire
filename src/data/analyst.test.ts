import {
  rankMoves, featuredMoves, applyOutcome, weightFor, affinityOf,
  paybackSec, waitSec, explain, shortDuration, edgeOverMedian,
  AFFINITY_START, LEARN_RATE, IGNORE_RATE, WEIGHT_MIN, WEIGHT_MAX,
  MIN_LIFT, MAX_PER_CATEGORY, MOVE_CATEGORIES, CATEGORY_LABEL,
  type Candidate, type Move, type MoveCategory, type Affinity,
} from './analyst';

// ── helpers ──────────────────────────────────────────────────────────────────

let seq = 0;
function cand(over: Partial<Candidate> = {}): Candidate {
  seq += 1;
  return {
    id: `c${seq}`,
    category: 'property',
    label: 'Buy Thing',
    target: 'Thing',
    cost: 1000,
    gain: 10,
    where: 'Empire',
    ...over,
  };
}

const snap = (candidates: Candidate[], over: Partial<{ cash: number; incomePerSec: number; affinity: Affinity }> = {}) => ({
  cash: 1e9,
  incomePerSec: 100,
  affinity: {} as Affinity,
  candidates,
  ...over,
});

// ── the arithmetic ───────────────────────────────────────────────────────────

describe('payback and wait', () => {
  it('payback is cost over gain', () => {
    expect(paybackSec(1000, 10)).toBe(100);
  });

  it('a move that adds nothing never pays back', () => {
    expect(paybackSec(1000, 0)).toBe(Infinity);
    expect(paybackSec(1000, -5)).toBe(Infinity);
  });

  it('an affordable move has zero wait', () => {
    expect(waitSec(500, 1000, 10)).toBe(0);
    expect(waitSec(1000, 1000, 10)).toBe(0);
  });

  it('wait is the shortfall over income', () => {
    expect(waitSec(1000, 400, 10)).toBe(60);
  });

  it('with no income an unaffordable move is never reachable', () => {
    expect(waitSec(1000, 400, 0)).toBe(Infinity);
  });
});

// ── ranking ──────────────────────────────────────────────────────────────────

describe('rankMoves', () => {
  it('includes completion time rather than recommending delayed yield as instant', () => {
    const [move] = rankMoves(snap([cand({ cost: 1000, gain: 10, activationDelaySec: 75 })]));
    expect(move.paybackSec).toBe(100);
    expect(move.timeToValue).toBe(175);
    expect(explain(move)).toContain('yield starts after');
  });
  it('ranks by time-to-value, not by raw cost', () => {
    // The cheap one is the WORSE buy: it takes 500s to repay, the dear one 50s.
    const cheap = cand({ id: 'cheap', cost: 1_000, gain: 2 });
    const dear = cand({ id: 'dear', cost: 100_000, gain: 2_000 });
    const [first] = rankMoves(snap([cheap, dear]));
    expect(first.id).toBe('dear');
  });

  it('counts the saving time, so an unreachable bargain loses to a buyable move', () => {
    // Bargain: 10s payback, but 100k short at $100/s = 1000s of saving.
    const bargain = cand({ id: 'bargain', cost: 100_000, gain: 10_000 });
    // Ordinary: affordable now, 200s payback.
    const ordinary = cand({ id: 'ordinary', cost: 2_000, gain: 10 });
    const out = rankMoves(snap([bargain, ordinary], { cash: 2_000 }));
    expect(out[0].id).toBe('ordinary');
    expect(out.find(m => m.id === 'bargain')!.waitSec).toBeCloseTo(980, 5);
  });

  it('drops moves that can never pay for themselves', () => {
    const dud = cand({ id: 'dud', gain: 0 });
    const bad = cand({ id: 'bad', gain: -3 });
    const ok = cand({ id: 'ok', gain: 10 });
    const ids = rankMoves(snap([dud, bad, ok])).map(m => m.id);
    expect(ids).toEqual(['ok']);
  });

  it('drops moves below the noise floor', () => {
    // ips 100 → a gain of 0.05/s is 0.05% lift, under MIN_LIFT (0.1%).
    const noise = cand({ id: 'noise', cost: 1, gain: 0.05 });
    const real = cand({ id: 'real', cost: 1000, gain: 10 });
    const ids = rankMoves(snap([noise, real])).map(m => m.id);
    expect(ids).toEqual(['real']);
  });

  it('keeps a tiny move when it IS the empire (no income yet)', () => {
    // A brand new player: ips 0, so every gain is infinite lift by definition.
    const first = cand({ id: 'first', cost: 100, gain: 1 });
    const out = rankMoves(snap([first], { cash: 100, incomePerSec: 0 }));
    expect(out).toHaveLength(1);
    expect(out[0].lift).toBe(1);
  });

  it('drops the unreachable rather than ranking it last', () => {
    // No income and not enough cash — waitSec is Infinity, so time-to-value is
    // not a number and the row would have nothing truthful to print.
    const out = rankMoves(snap([cand({ cost: 1e6, gain: 1e5 })], { cash: 10, incomePerSec: 0 }));
    expect(out).toHaveLength(0);
  });

  it('breaks a tie toward the cheaper commitment', () => {
    const small = cand({ id: 'small', cost: 1_000, gain: 10 });
    const large = cand({ id: 'large', cost: 10_000, gain: 100 });
    const out = rankMoves(snap([large, small]));
    expect(out[0].timeToValue).toBeCloseTo(out[1].timeToValue, 9);
    expect(out[0].id).toBe('small');
  });

  it('reports affordability and lift alongside the ranking', () => {
    const out = rankMoves(snap([cand({ cost: 5_000, gain: 25 })], { cash: 1_000, incomePerSec: 100 }));
    expect(out[0].affordable).toBe(false);
    expect(out[0].waitSec).toBe(40);
    expect(out[0].lift).toBeCloseTo(0.25, 9);
  });

  it('survives a snapshot full of garbage', () => {
    const junk = [
      { ...cand(), cost: NaN },
      { ...cand(), gain: Infinity },
      { ...cand(), cost: undefined as unknown as number },
    ];
    expect(() => rankMoves(snap(junk))).not.toThrow();
    for (const m of rankMoves(snap(junk))) {
      expect(Number.isFinite(m.score)).toBe(true);
    }
  });
});

// ── the learned weighting ────────────────────────────────────────────────────

describe('the preference model', () => {
  it('starts every category neutral', () => {
    for (const c of MOVE_CATEGORIES) expect(affinityOf({}, c)).toBe(AFFINITY_START);
  });

  it('an accept raises that category, an ignore lowers the rest', () => {
    const a = applyOutcome({}, 'fleet', ['fleet', 'property']);
    expect(a.fleet!).toBeGreaterThan(AFFINITY_START);
    expect(a.property!).toBeLessThan(AFFINITY_START);
  });

  it('leaves untouched categories alone — the model only moves on evidence', () => {
    const a = applyOutcome({}, 'fleet', ['fleet']);
    expect(a.advisor).toBeUndefined();
    expect(affinityOf(a, 'advisor')).toBe(AFFINITY_START);
  });

  it('an ignore is weaker evidence than an accept', () => {
    expect(IGNORE_RATE).toBeLessThan(LEARN_RATE);
    const up = applyOutcome({}, 'fleet', ['fleet']).fleet! - AFFINITY_START;
    const down = AFFINITY_START - applyOutcome({}, null, ['fleet']).fleet!;
    expect(up).toBeGreaterThan(down);
  });

  it('affinity stays inside [0,1] however long it is hammered', () => {
    let a: Affinity = {};
    for (let i = 0; i < 500; i++) a = applyOutcome(a, 'fleet', ['fleet', 'property']);
    expect(a.fleet!).toBeLessThanOrEqual(1);
    expect(a.fleet!).toBeGreaterThanOrEqual(0);
    expect(a.property!).toBeGreaterThanOrEqual(0);
  });

  it('higher affinity means a better (lower) score multiplier', () => {
    expect(weightFor({ fleet: 1 }, 'fleet')).toBeCloseTo(WEIGHT_MIN, 9);
    expect(weightFor({ fleet: 0 }, 'fleet')).toBeCloseTo(WEIGHT_MAX, 9);
    expect(weightFor({}, 'fleet')).toBeGreaterThan(WEIGHT_MIN);
    expect(weightFor({}, 'fleet')).toBeLessThan(WEIGHT_MAX);
  });

  /**
   * ⚠️ THE STARVATION TEST — the reason WEIGHT_MIN/MAX exist.
   *
   * A category the player has ignored 500 times in a row must still be able to
   * win when its move is genuinely better, or it can never be shown again, can
   * never be taken again, and is permanently dead.
   */
  it('a maximally-ignored category still wins with a genuinely better move', () => {
    let a: Affinity = {};
    for (let i = 0; i < 500; i++) a = applyOutcome(a, 'property', ['property', 'fleet']);
    expect(a.fleet!).toBeLessThan(0.01);   // as starved as the model gets

    // The hated fleet move repays in 100s; the loved property move in 160s.
    const out = rankMoves(snap([
      cand({ id: 'hated', category: 'fleet', cost: 1_000, gain: 10 }),
      cand({ id: 'loved', category: 'property', cost: 1_600, gain: 10 }),
    ], { affinity: a }));
    expect(out[0].id).toBe('hated');
  });

  it('the weighting can only reorder near-ties', () => {
    // Worst case: fully-loved vs fully-hated is WEIGHT_MAX / WEIGHT_MIN.
    const maxSwing = WEIGHT_MAX / WEIGHT_MIN;
    expect(maxSwing).toBeLessThan(1.6);
    const a: Affinity = { property: 1, fleet: 0 };
    // A fleet move 60% better than the property move survives the penalty.
    const out = rankMoves(snap([
      cand({ id: 'p', category: 'property', cost: 1_600, gain: 10 }),
      cand({ id: 'f', category: 'fleet', cost: 1_000, gain: 10 }),
    ], { affinity: a }));
    expect(out[0].id).toBe('f');
  });

  it('is a pure function — the input affinity is never mutated', () => {
    const a: Affinity = { fleet: 0.5 };
    applyOutcome(a, 'fleet', ['fleet', 'property']);
    expect(a).toEqual({ fleet: 0.5 });
  });
});

// ── the featured list ────────────────────────────────────────────────────────

describe('featuredMoves', () => {
  it('never shows one category more than MAX_PER_CATEGORY times', () => {
    const many = Array.from({ length: 10 }, (_, i) =>
      cand({ id: `p${i}`, category: 'property', cost: 1000 + i, gain: 10 }));
    const out = featuredMoves(rankMoves(snap(many)), 5);
    expect(out).toHaveLength(MAX_PER_CATEGORY);
  });

  it('makes room for other kinds of spending instead of repeating the best line', () => {
    const cands: Candidate[] = [];
    // Five property moves, all better than anything else.
    for (let i = 0; i < 5; i++) cands.push(cand({ id: `p${i}`, category: 'property', cost: 100, gain: 10 + i }));
    cands.push(cand({ id: 'f', category: 'fleet', cost: 10_000, gain: 10 }));
    cands.push(cand({ id: 'a', category: 'advisor', cost: 20_000, gain: 10 }));
    const cats = featuredMoves(rankMoves(snap(cands)), 4).map(m => m.category);
    expect(new Set(cats).size).toBeGreaterThan(1);
  });

  it('respects the limit', () => {
    const cands = MOVE_CATEGORIES.map((c, i) =>
      cand({ id: `x${i}`, category: c, cost: 1000, gain: 10 }));
    expect(featuredMoves(rankMoves(snap(cands)), 3)).toHaveLength(3);
  });
});

// ── wording ──────────────────────────────────────────────────────────────────

describe('wording', () => {
  it('every category has a label', () => {
    for (const c of MOVE_CATEGORIES) expect(CATEGORY_LABEL[c]).toBeTruthy();
  });

  it('durations read in sensible units', () => {
    expect(shortDuration(0.4)).toBe('instant');
    expect(shortDuration(45)).toBe('45s');
    expect(shortDuration(600)).toBe('10m');
    expect(shortDuration(7200)).toBe('2.0h');
    expect(shortDuration(172800)).toBe('2.0d');
    expect(shortDuration(Infinity)).toBe('never');
  });

  /**
   * `shortDuration` returns the ADVERB 'instant' for a sub-second payback, so
   * inlining it printed "pays for itself in instant" on a live save where a
   * global upgrade repaid in well under a second.
   */
  it('never reads "in instant" for a sub-second payback', () => {
    const [m] = rankMoves(snap([cand({ cost: 1, gain: 1000 })], { cash: 1e6 }));
    expect(m.paybackSec).toBeLessThan(1);
    expect(explain(m)).toContain('instantly');
    expect(explain(m)).not.toContain('in instant');
  });

  it('an affordable move says so; an unaffordable one names the wait', () => {
    const [now] = rankMoves(snap([cand({ cost: 1000, gain: 10 })], { cash: 1e6 }));
    expect(explain(now)).toMatch(/^Affordable now/);

    const [later] = rankMoves(snap([cand({ cost: 10_000, gain: 100 })], { cash: 0, incomePerSec: 100 }));
    expect(explain(later)).toMatch(/^Save /);
  });

  /** The `unknown`-is-a-real-verdict rule: no comparison, no claim. */
  it('the edge figure is null when there is nothing to compare against', () => {
    expect(edgeOverMedian([])).toBeNull();
    expect(edgeOverMedian(rankMoves(snap([cand()])))).toBeNull();
  });

  it('the edge figure is how much sooner the best move returns its money', () => {
    const out = rankMoves(snap([
      cand({ id: 'a', cost: 100, gain: 10 }),     // 10s
      cand({ id: 'b', cost: 1000, gain: 10 }),    // 100s
      cand({ id: 'c', cost: 2000, gain: 10 }),    // 200s
    ]));
    expect(edgeOverMedian(out)).toBeCloseTo(10, 6);
  });
});
