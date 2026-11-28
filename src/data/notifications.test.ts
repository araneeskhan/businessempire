import {
  buildNotifications, visibleNotifications, pruneSnoozes, snoozeUntil,
  severityCounts, actionableCount, SEVERITY_RANK, SNOOZE_MS, FOCUS_LABEL,
  type NotifSnapshot, type NotifDef, type SnoozeMap,
} from './notifications';

const NOW = 1_700_000_000_000;

/** A snapshot with nothing wrong and nothing waiting. */
function quiet(over: Partial<NotifSnapshot> = {}): NotifSnapshot {
  return { now: NOW, govTrust: 100, ...over };
}

describe('buildNotifications — nothing invented', () => {
  it('groups low-condition properties and fuel into actionable warnings', () => {
    const rows = buildNotifications(quiet({wornPropertyTypes:2,affectedFleetCount:1,fuelFraction:.1}));
    expect(rows.find(row=>row.id==='property_condition')).toMatchObject({severity:'warn',focus:'properties'});
    expect(rows.find(row=>row.id==='transport_fuel')).toMatchObject({severity:'warn',focus:'transport'});
    expect(buildNotifications(quiet({affectedFleetCount:1,fuelFraction:0})).find(row=>row.id==='transport_fuel')?.severity).toBe('critical');
    expect(buildNotifications(quiet({affectedFleetCount:0,fuelFraction:0})).find(row=>row.id==='transport_fuel')).toBeUndefined();
    expect(buildNotifications(quiet({affectedFleetCount:1,fuelFraction:.2})).find(row=>row.id==='transport_fuel')).toBeUndefined();
  });
  it('links construction blockades and commissioned-phase opportunities to Mega-Projects', () => {
    const rows = buildNotifications(quiet({ blockedProjectCount: 1, readyProjectCount: 2 }));
    expect(rows.find(row => row.id === 'megaprojects_blocked')).toMatchObject({ severity: 'warn', tab: 'Empire', focus: 'megaprojects' });
    expect(rows.find(row => row.id === 'megaprojects_ready')).toMatchObject({ severity: 'opportunity', tab: 'Empire', focus: 'megaprojects' });
    expect(buildNotifications(quiet({ blockedProjectCount: 0, readyProjectCount: 0 }))).toEqual([]);
  });
  it('links blocked factory notifications directly to Heavy Industry', () => {
    const notification = buildNotifications(quiet({ blockedIndustryCount: 2 })).find(n => n.id === 'industry_blocked');
    expect(notification).toMatchObject({ severity: 'warn', tab: 'Empire', focus: 'industry' });
    expect(buildNotifications(quiet({ blockedIndustryCount: 0 }))).toEqual([]);
  });
  it('says nothing about a game with nothing happening', () => {
    expect(buildNotifications(quiet())).toEqual([]);
  });

  it('treats every field as optional — a snapshot of just `now` cannot throw', () => {
    // govTrust defaults to 100 inside the builder for exactly this reason: a
    // missing system must read as "fine", never as "critical".
    expect(() => buildNotifications({ now: NOW })).not.toThrow();
    expect(buildNotifications({ now: NOW })).toEqual([]);
  });

  it('never emits duplicate ids, which would break snoozing', () => {
    const busy = buildNotifications(quiet({
      auditActive: true, taxBillAmount: 5000, taxDueAt: NOW - 1,
      wantedLevel: 4, supplyNetPerSec: -2, supplies: 100,
      dailyBonusReady: true, claimableGoalCount: 3, loanCount: 2,
      fleetCount: 5, activeRouteCount: 0, prestigeTokens: 9,
      woundedTroops: 4, readyTrainingBatches: 2, idleCrewCount: 1,
      bigMover: { ticker: 'xbit', pct: 22 },
    }));
    const ids = busy.map(n => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('severity ordering', () => {
  /**
   * The defect this replaced: items appeared in source-code order, so
   * "Fleet Sitting Idle" could render above "Tax Payment Overdue".
   */
  it('always sorts critical above opportunity, regardless of push order', () => {
    const list = buildNotifications(quiet({
      // Pushed in the builder AFTER the money-losing ones on purpose.
      fleetCount: 12, activeRouteCount: 0,
      prestigeTokens: 5,
      // …and this one is losing money right now.
      taxBillAmount: 900_000, taxDueAt: NOW - 60_000,
    }));
    expect(list[0].id).toBe('tax_overdue');
    expect(list[0].severity).toBe('critical');
    const ranks = list.map(n => SEVERITY_RANK[n.severity]);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  it('keeps the whole list monotonically ordered by severity', () => {
    const list = buildNotifications(quiet({
      auditActive: true, auditEndsAt: NOW + 60_000,
      surgeMult: 2, surgeExpiresAt: NOW + 60_000,
      dailyBonusReady: true,
      loanCount: 1,
    }));
    const ranks = list.map(n => SEVERITY_RANK[n.severity]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('reserves `critical` for things actively costing money or blocking', () => {
    const list = buildNotifications(quiet({
      ceoEventTitle: 'Board Approves Bonus',
      auditActive: true, auditEndsAt: NOW + 1,
      taxBillAmount: 10, taxDueAt: NOW - 1,
      supplyNetPerSec: -1, supplies: 0,
      wantedLevel: 5,
      authorityInvestigationEndsAt: NOW + 1,
      // None of these may be critical.
      dailyBonusReady: true, prestigeTokens: 99, surgeMult: 3, surgeExpiresAt: NOW + 1,
    }));
    const critical = list.filter(n => n.severity === 'critical').map(n => n.id).sort();
    expect(critical).toEqual([
      'audit', 'authority_investigation', 'supply_crisis', 'tax_overdue', 'wanted',
    ]);
    expect(list.find(n => n.id === 'ceo')?.severity).toBe('opportunity');
  });
});

describe('the army supply crisis', () => {
  // Troops desert while the stockpile is dry. It is the most expensive thing
  // that can silently be happening and it previously had NO notification —
  // it existed only on the Barracks screen.
  it('fires the moment net supply goes negative', () => {
    const list = buildNotifications(quiet({ supplyNetPerSec: -0.5, supplies: 600 }));
    const crisis = list.find(n => n.id === 'supply_crisis')!;
    expect(crisis.severity).toBe('critical');
    expect(crisis.tab).toBe('Army');
    expect(crisis.body).toContain('Stockpile empty in');
  });

  it('switches to the present tense once the stockpile is actually empty', () => {
    const list = buildNotifications(quiet({ supplyNetPerSec: -2, supplies: 0 }));
    expect(list.find(n => n.id === 'supply_crisis')!.body).toContain('deserting now');
  });

  it('stays silent while supply is merely break-even', () => {
    expect(buildNotifications(quiet({ supplyNetPerSec: 0, supplies: 0 })).map(n => n.id))
      .not.toContain('supply_crisis');
  });
});

describe('tax states are mutually exclusive', () => {
  it('reports overdue, not "due soon", once the deadline has passed', () => {
    const ids = buildNotifications(quiet({ taxBillAmount: 100, taxDueAt: NOW - 1 })).map(n => n.id);
    expect(ids).toContain('tax_overdue');
    expect(ids).not.toContain('tax_due_soon');
  });

  it('reports "due soon" only inside the four-hour window', () => {
    const soon = buildNotifications(quiet({ taxBillAmount: 100, taxDueAt: NOW + 3_600_000 }));
    expect(soon.map(n => n.id)).toContain('tax_due_soon');
    const later = buildNotifications(quiet({ taxBillAmount: 100, taxDueAt: NOW + 20 * 3_600_000 }));
    expect(later.map(n => n.id)).not.toContain('tax_due_soon');
  });

  it('says nothing at all when there is no bill', () => {
    const ids = buildNotifications(quiet({ taxBillAmount: 0, taxDueAt: NOW - 999 })).map(n => n.id);
    expect(ids).not.toContain('tax_overdue');
    expect(ids).not.toContain('tax_due_soon');
    expect(ids).not.toContain('tax_arrears');
  });

  // The garnishment is a live income drain, so it has to reach the bell — it
  // used to be visible only on the Legal screen.
  it('raises the garnishment as CRITICAL and names the debt', () => {
    const n = buildNotifications(quiet({ taxArrears: 4_200 })).find(x => x.id === 'tax_arrears')!;
    expect(n).toBeDefined();
    expect(n.severity).toBe('critical');
    expect(n.tab).toBe('Legal');
    expect(n.body).toContain('4,200');
  });

  it('drops the garnishment notice the moment the debt clears', () => {
    const ids = buildNotifications(quiet({ taxArrears: 0 })).map(n => n.id);
    expect(ids).not.toContain('tax_arrears');
  });
});

describe('a stock move picks a side', () => {
  it('is a WARNING when a held position is crashing', () => {
    const n = buildNotifications(quiet({ bigMover: { ticker: 'strs', pct: -22.5 } }))
      .find(x => x.id === 'stock_crash')!;
    expect(n.severity).toBe('warn');
  });

  it('is an OPPORTUNITY when a held position is surging', () => {
    const n = buildNotifications(quiet({ bigMover: { ticker: 'strs', pct: 31 } }))
      .find(x => x.id === 'stock_surge')!;
    expect(n.severity).toBe('opportunity');
  });

  it('ignores noise under the 15% threshold in both directions', () => {
    const ids = (pct: number) =>
      buildNotifications(quiet({ bigMover: { ticker: 'x', pct } })).map(n => n.id);
    expect(ids(14.9)).not.toContain('stock_surge');
    expect(ids(-14.9)).not.toContain('stock_crash');
  });
});

describe('dismiss is SNOOZE, never mute', () => {
  /**
   * The original bug in one test: `dismissedNotifs` was a Set keyed on a stable
   * id, so dismissing an overdue tax bill silenced it for the whole session
   * while the penalty kept accruing.
   */
  const overdue = () => buildNotifications(quiet({ taxBillAmount: 5_000, taxDueAt: NOW - 1 }));

  it('hides a notification for exactly its severity window', () => {
    const all = overdue();
    const snoozed: SnoozeMap = { tax_overdue: snoozeUntil('critical', NOW) };

    expect(visibleNotifications(all, snoozed, NOW).map(n => n.id)).not.toContain('tax_overdue');
    // One millisecond before it lapses: still hidden.
    expect(visibleNotifications(all, snoozed, NOW + SNOOZE_MS.critical - 1).map(n => n.id))
      .not.toContain('tax_overdue');
    // The moment it lapses: back, because the bill is still unpaid.
    expect(visibleNotifications(all, snoozed, NOW + SNOOZE_MS.critical).map(n => n.id))
      .toContain('tax_overdue');
  });

  it('gives a critical condition a far shorter reprieve than an idle fleet', () => {
    expect(SNOOZE_MS.critical).toBeLessThan(SNOOZE_MS.warn);
    expect(SNOOZE_MS.warn).toBeLessThan(SNOOZE_MS.opportunity);
    expect(SNOOZE_MS.opportunity).toBeLessThan(SNOOZE_MS.info);
  });

  it('leaves everything else visible', () => {
    const all = buildNotifications(quiet({
      taxBillAmount: 5_000, taxDueAt: NOW - 1, dailyBonusReady: true,
    }));
    const visible = visibleNotifications(all, { tax_overdue: NOW + 1000 }, NOW);
    expect(visible.map(n => n.id)).toEqual(['daily_bonus']);
  });
});

describe('pruneSnoozes', () => {
  it('drops entries that have expired', () => {
    const all = buildNotifications(quiet({ dailyBonusReady: true }));
    const pruned = pruneSnoozes({ daily_bonus: NOW - 1 }, all, NOW);
    expect(pruned).toEqual({});
  });

  /**
   * Without this, paying a tax bill and receiving a NEW one inside the snooze
   * window would have the new warning silently eaten by the old snooze.
   */
  it('drops entries whose condition stopped firing', () => {
    const nothingWrong = buildNotifications(quiet());
    const pruned = pruneSnoozes({ tax_overdue: NOW + 999_999 }, nothingWrong, NOW);
    expect(pruned).toEqual({});
  });

  it('keeps a live, unexpired snooze untouched', () => {
    const all = buildNotifications(quiet({ dailyBonusReady: true }));
    const snoozed = { daily_bonus: NOW + 60_000 };
    expect(pruneSnoozes(snoozed, all, NOW)).toEqual(snoozed);
  });
});

describe('the bell badge', () => {
  /**
   * A badge is a call to action. A permanent "2" from an income surge and a
   * recession — neither actionable — teaches the player to ignore the bell,
   * which makes every other notification useless.
   */
  it('excludes info-only items', () => {
    const infoOnly = buildNotifications(quiet({
      surgeMult: 2, surgeExpiresAt: NOW + 60_000,
      economicPhase: 'trough', economicPhaseEndsAt: NOW + 60_000,
    }));
    expect(infoOnly.length).toBeGreaterThan(0);
    expect(actionableCount(infoOnly)).toBe(0);
  });

  it('counts critical, warn and opportunity', () => {
    const list = buildNotifications(quiet({
      taxBillAmount: 1, taxDueAt: NOW - 1,   // critical
      loanCount: 1,                           // warn
      dailyBonusReady: true,                  // opportunity
      surgeMult: 2, surgeExpiresAt: NOW + 1,  // info — excluded
    }));
    expect(actionableCount(list)).toBe(3);
    expect(severityCounts(list)).toEqual({ critical: 1, warn: 1, opportunity: 1, info: 1 });
  });
});

describe('every notification is actionable', () => {
  const everything: NotifDef[] = buildNotifications({
    now: NOW,
    ceoEventTitle: 'A choice', auditActive: false,
    taxBillAmount: 100, taxDueAt: NOW - 1,
    supplyNetPerSec: -1, supplies: 50,
    wantedLevel: 4, authorityInvestigationEndsAt: NOW + 1,
    suspicionPoints: 80, govTrust: 10,
    atRiskContracts: [{ title: 'Deliver', expiresAt: NOW + 60_000 }],
    auctionNpcLeading: true, auctionName: 'Villa', auctionEndsAt: NOW + 30_000,
    loanCount: 2, nemesisUnread: 3, nemesisName: 'Vale',
    unreadLegalAlert: { id: 'a1', title: 'Notice', body: 'Something' },
    bigMover: { ticker: 'x', pct: -20 },
    dailyBonusReady: true, claimableGoalCount: 1, claimableChallengeCount: 2,
    claimableSeasonTiers: 1, researchCompletesAt: NOW - 1, completedOpCount: 1,
    completedVentureCount: 1, readyTrainingBatches: 1, woundedTroops: 3,
    blackMarketDealCount: 2, idleCrewCount: 1, fleetCount: 4, activeRouteCount: 0,
    prestigeTokens: 4,
    surgeMult: 2, surgeExpiresAt: NOW + 1,
    activeSynergyExpiresAt: NOW + 1,
    economicPhase: 'trough', economicPhaseEndsAt: NOW + 1,
    unreadBattleReports: 2,
  });

  it('names a destination tab for every single row', () => {
    for (const n of everything) {
      expect(n.tab).toBeTruthy();
    }
  });

  /**
   * The row prints its destination ("Tap to open · Legal › Vault"), so a focus
   * with no label would render `undefined` at the player.
   */
  it('gives every focus a printable label', () => {
    for (const n of everything) {
      if (!n.focus) continue;
      expect(FOCUS_LABEL[n.focus]).toBeTruthy();
    }
  });

  /**
   * ⚠️ A row that lands on a tab hub and makes the player hunt for the panel is
   * the defect `navFocus.ts` exists to close. Dashboard is the one tab with no
   * inner sections to choose between, so it is the only exemption — and rows
   * that open a MODAL instead of navigating (`intent`) all live there anyway.
   */
  it('names an inner section for every row outside the Dashboard', () => {
    for (const n of everything) {
      if (n.tab === 'Dashboard') continue;
      expect(n.focus).toBeTruthy();
    }
  });

  it('gives every row a non-empty title and body', () => {
    for (const n of everything) {
      expect(n.title.length).toBeGreaterThan(0);
      expect(n.body.length).toBeGreaterThan(0);
    }
  });

  it('produces every severity when every system has something to say', () => {
    const counts = severityCounts(everything);
    expect(counts.critical).toBeGreaterThan(0);
    expect(counts.warn).toBeGreaterThan(0);
    expect(counts.opportunity).toBeGreaterThan(0);
    expect(counts.info).toBeGreaterThan(0);
  });
});
