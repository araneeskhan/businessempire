import {
  SEASON_EPOCH, SEASON_MS, SEASON_TIERS, MAX_SEASON_HISTORY,
  seasonIdAt, seasonWindow, timeLeftMs, tierFor, nextTier, tierProgress,
  seasonScore, rewardsFor, claimableTiers, checkRollover, pushHistory,
  seasonDateLabel, simulateDivision, divisionBenchmark, mutatorForSeason, advanceSeasonLedger,
  type SeasonHistoryEntry,
} from './season';

describe('season windows', () => {
  it('starts season 1 at the epoch', () => {
    expect(seasonIdAt(SEASON_EPOCH)).toBe(1);
    expect(seasonWindow(1).startsAt).toBe(SEASON_EPOCH);
  });

  it('advances exactly one season per 7 days', () => {
    expect(seasonIdAt(SEASON_EPOCH + SEASON_MS - 1)).toBe(1);
    expect(seasonIdAt(SEASON_EPOCH + SEASON_MS)).toBe(2);
    expect(seasonIdAt(SEASON_EPOCH + SEASON_MS * 51)).toBe(52);
  });

  it('never returns a season before 1, even for a broken clock', () => {
    expect(seasonIdAt(0)).toBe(1);
    expect(seasonIdAt(-1e12)).toBe(1);
    expect(seasonIdAt(NaN)).toBe(1);
  });

  it('produces contiguous, non-overlapping windows', () => {
    for (let id = 1; id < 20; id++) {
      expect(seasonWindow(id).endsAt).toBe(seasonWindow(id + 1).startsAt);
    }
  });

  it('every window is exactly one week long', () => {
    const w = seasonWindow(37);
    expect(w.endsAt - w.startsAt).toBe(SEASON_MS);
  });

  // The whole reason the window is derived rather than stored.
  it('agrees with itself for any moment inside a window', () => {
    const w = seasonWindow(9);
    for (const t of [w.startsAt, w.startsAt + 1, w.startsAt + SEASON_MS / 2, w.endsAt - 1]) {
      expect(seasonIdAt(t)).toBe(9);
    }
    expect(seasonIdAt(w.endsAt)).toBe(10);
  });

  it('counts down to the close and never goes negative', () => {
    const w = seasonWindow(5);
    expect(timeLeftMs(w.startsAt)).toBe(SEASON_MS);
    expect(timeLeftMs(w.endsAt - 1000)).toBe(1000);
    expect(timeLeftMs(w.endsAt)).toBe(SEASON_MS); // already rolled into the next
  });

  it('shows a UTC week instead of the internal epoch counter', () => {
    expect(seasonDateLabel(1)).toBe('Jan 1 - 7, 2024');
    expect(seasonDateLabel(5)).toBe('Jan 29 - Feb 4, 2024');
  });

  it('normalizes malformed windows, themes and countdowns', () => {
    expect(seasonWindow(NaN)).toEqual(seasonWindow(1));
    expect(mutatorForSeason(NaN)).toEqual(mutatorForSeason(1));
    expect(timeLeftMs(NaN)).toBe(SEASON_MS);
    expect(tierProgress(NaN)).toBe(0);
  });
});

describe('tiers', () => {
  it('starts unranked at zero', () => {
    expect(tierFor(0).id).toBe('unranked');
    expect(tierFor(-500).id).toBe('unranked');
    expect(tierFor(NaN).id).toBe('unranked');
  });

  it('climbs through every tier in order', () => {
    expect(tierFor(1e5).id).toBe('bronze');
    expect(tierFor(1e7).id).toBe('silver');
    expect(tierFor(1e9).id).toBe('gold');
    expect(tierFor(1e11).id).toBe('platinum');
    expect(tierFor(1e13).id).toBe('diamond');
    expect(tierFor(1e30).id).toBe('diamond');
  });

  it('has strictly ascending thresholds', () => {
    const mins = SEASON_TIERS.map(t => t.min);
    expect(mins).toEqual([...mins].sort((a, b) => a - b));
    expect(new Set(mins).size).toBe(mins.length);
  });

  it('reports the next tier, and null at the top', () => {
    expect(nextTier(0)?.id).toBe('bronze');
    expect(nextTier(1e13)).toBeNull();
  });

  it('reports progress toward the next tier, clamped', () => {
    expect(tierProgress(0)).toBe(0);
    expect(tierProgress(1e13)).toBe(1);
    const p = tierProgress(5e5);
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThan(1);
  });
});

describe('seasonScore', () => {
  // Ranking on lifetime total would freeze the ladder in install order.
  it('measures the season delta, not the lifetime total', () => {
    expect(seasonScore(1_000, 400)).toBe(600);
  });

  it('never goes negative — a prestige wipe must not produce a negative rank', () => {
    expect(seasonScore(100, 5_000)).toBe(0);
  });

  it('survives garbage inputs', () => {
    expect(seasonScore(NaN, 0)).toBe(0);
    expect(seasonScore(500, NaN)).toBe(500);
  });
});

describe('rewards', () => {
  // The one hard rule. This type must never gain a field that carries power.
  it('grants nothing but a title and a frame', () => {
    const r = rewardsFor('gold')!;
    expect(Object.keys(r).sort()).toEqual(['material', 'tier', 'title']);
    expect(typeof r.title).toBe('string');
  });

  it('has no reward for unranked', () => {
    expect(rewardsFor('unranked')).toBeNull();
  });

  it('offers every reached tier that has not been claimed', () => {
    expect(claimableTiers(1e9, [])).toEqual(['bronze', 'silver', 'gold']);
    expect(claimableTiers(1e9, ['bronze', 'silver'])).toEqual(['gold']);
    expect(claimableTiers(1e9, ['bronze', 'silver', 'gold'])).toEqual([]);
  });

  it('offers nothing below the first threshold', () => {
    expect(claimableTiers(10, [])).toEqual([]);
  });
});

describe('rollover', () => {
  it('does nothing while the season is current', () => {
    const now = seasonWindow(12).startsAt + 1000;
    expect(checkRollover(12, now, 5e6, 3)).toEqual({ rolled: false, newSeasonId: 12, archive: null });
  });

  it('rolls and archives when the stored season is stale', () => {
    const now = seasonWindow(13).startsAt + 1000;
    const d = checkRollover(12, now, 5e6, 3);
    expect(d.rolled).toBe(true);
    expect(d.newSeasonId).toBe(13);
    // 5e6 is bronze — silver starts at 1e7.
    expect(d.archive).toEqual({ seasonId: 12, score: 5e6, tier: 'bronze', rank: 3 });
  });

  // A player gone a month skips several weeks; inventing empty rows for the
  // ones they missed would bury the season they actually played.
  it('archives only the season the player was in, not every skipped week', () => {
    const now = seasonWindow(20).startsAt + 1;
    const d = checkRollover(12, now, 1e8, null);
    expect(d.newSeasonId).toBe(20);
    expect(d.archive?.seasonId).toBe(12);
  });

  it('clamps a negative carried score when archiving', () => {
    const d = checkRollover(1, seasonWindow(2).startsAt, -50, null);
    expect(d.archive?.score).toBe(0);
  });

  it('cannot reopen older weeks after moving the clock backwards', () => {
    expect(checkRollover(20, seasonWindow(19).startsAt, 1e9, 2))
      .toEqual({ rolled: false, newSeasonId: 20, archive: null });
  });

  it('initializes invalid stored weeks without archiving invented results', () => {
    expect(checkRollover(0, seasonWindow(20).startsAt, 1e9, 2).archive).toBeNull();
    expect(checkRollover(2.5, seasonWindow(2).startsAt, 1e9, 2).archive).toBeNull();
  });
});

describe('NPC season division', () => {
  it('does not make opponents richer just because the player earns a new tier', () => {
    const now = seasonWindow(20).startsAt + SEASON_MS / 2;
    const benchmark = divisionBenchmark(1e7);
    const rivals = (score: number) => simulateDivision(20, score, now, benchmark)
      .filter(entry => !entry.isPlayer).map(entry => [entry.id, entry.score]).sort();
    expect(rivals(1e5)).toEqual(rivals(1e13));
  });

  it('starts competitors at zero and advances them deterministically', () => {
    const start = seasonWindow(20).startsAt;
    expect(simulateDivision(20, 0, start).every(entry => entry.score === 0)).toBe(true);
    expect(simulateDivision(20, 0, start)).toEqual(simulateDivision(20, 0, start));
    expect(simulateDivision(20, 0, start + SEASON_MS).some(entry => entry.score > 0)).toBe(true);
  });
});

describe('season earnings ledger', () => {
  it('splits an offline credit at the boundary without mutating the saved ledger', () => {
    const ledger = { seasonId: 12, seasonAnchorEarned: 400, seasonClaimedTiers: [] as const,
      seasonBestRank: 2, seasonHistory: [] };
    const state = { ...ledger, seasonClaimedTiers: [] };
    const patch = advanceSeasonLedger(state, 1000, seasonWindow(13).startsAt + 1000, 100)!;
    expect(patch.seasonHistory?.[0].score).toBe(700);
    expect(patch.seasonAnchorEarned).toBe(1100);
    // Of a 300 credit, 100 belongs to last week and 200 belongs to this one.
    expect(seasonScore(1000 + 300, patch.seasonAnchorEarned!)).toBe(200);
    expect(state.seasonHistory).toEqual([]);
    expect(state.seasonAnchorEarned).toBe(400);
  });

  it('does not modify a live week and anchors a new player at current earnings', () => {
    const ledger = { seasonId: 13, seasonAnchorEarned: 400, seasonClaimedTiers: [], seasonBestRank: null, seasonHistory: [] };
    expect(advanceSeasonLedger(ledger, 1000, seasonWindow(13).startsAt)).toBeNull();
    expect(advanceSeasonLedger({ ...ledger, seasonId: 0 }, 1e15, seasonWindow(13).startsAt)?.seasonAnchorEarned).toBe(1e15);
  });
});

describe('history', () => {
  const mk = (id: number): SeasonHistoryEntry =>
    ({ seasonId: id, score: id * 1000, tier: 'bronze', rank: null });

  it('de-duplicates by season so a double rollover cannot double-log', () => {
    const once = pushHistory([], mk(4));
    expect(pushHistory(once, mk(4))).toBe(once);
  });

  it('caps history so a long-lived save stays bounded', () => {
    let h: SeasonHistoryEntry[] = [];
    for (let i = 1; i <= MAX_SEASON_HISTORY * 2; i++) h = pushHistory(h, mk(i));
    expect(h).toHaveLength(MAX_SEASON_HISTORY);
    expect(h[0].seasonId).toBe(MAX_SEASON_HISTORY * 2); // newest first
  });
});
