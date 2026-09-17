/**
 * The only file that knows WHERE each notification's number lives.
 *
 * `data/notifications.ts` is pure and takes a flat snapshot; this walks the
 * store to fill that snapshot in. Same split as `ledgerSelector` /
 * `commandSelector`, and for the same reason: when a system moves house, one
 * file changes.
 *
 * ⚠️ `selectNotifications()` builds a fresh array on every call, so
 * `useGameStore(selectNotifications)` is an infinite render loop — zustand
 * compares snapshots by reference. Read it imperatively from `getState()`,
 * which is what `NotificationsPanel` does.
 */
import type { GameState } from './types';
import { buildNotifications, type NotifDef, type NotifSnapshot } from '../data/notifications';
import { getClaimableGoals } from '../data/goals';
import { goalProgressState } from './goalSelector';
import { VENTURE_CATALOG } from '../data/ventures';
import { STOCK_CATALOG } from '../data/stocks';
import { contractProgress } from '../data/contracts';
import { contractMetrics } from './slices/mergersContractsSlice';
import { claimableTiers, seasonScore } from '../data/season';
import { COMBAT_CLASSES } from '../data/troops';

/** Contracts this close to expiry are worth warning about. */
const CONTRACT_WARN_WINDOW_MS = 30 * 60_000;
/** Below this the tax reminder is noise; above it, it is a deadline. */
const STOCK_MOVE_THRESHOLD_PCT = 15;

function num(v: unknown): number {
  return typeof v === 'number' ? v : (v as any)?.toNumber?.() ?? 0;
}

export function buildNotifSnapshot(s: GameState, now = Date.now()): NotifSnapshot {
  // ── Contracts: only ones actually BEHIND are worth an alert. One already at
  // 100% pays out on the next tick, and warning about it would train the
  // player to ignore the banner.
  const expiring = (s.activeContracts ?? []).filter(c => {
    const left = c.acceptedAt + c.durationMs - now;
    return left > 0 && left < CONTRACT_WARN_WINDOW_MS;
  });
  const metrics = expiring.length > 0 ? contractMetrics(s) : null;
  const atRiskContracts = metrics
    ? expiring
        .filter(c => contractProgress(c, metrics) < c.target)
        .map(c => ({ title: c.title, expiresAt: c.acceptedAt + c.durationMs }))
    : [];

  // ── Stocks: the biggest mover among positions the player actually HOLDS.
  // A crash in something they do not own is not their problem.
  let bigMover: { ticker: string; pct: number } | null = null;
  for (const [id, qty] of Object.entries(s.stockHoldings ?? {})) {
    if (qty <= 0) continue;
    const sp = s.stockPrices?.[id];
    if (!sp || sp.history.length < 2) continue;
    const pct = ((sp.price - sp.history[0]) / sp.history[0]) * 100;
    if (!bigMover || Math.abs(pct) > Math.abs(bigMover.pct)) {
      bigMover = { ticker: STOCK_CATALOG.find(x => x.id === id)?.ticker ?? id, pct };
    }
  }
  if (bigMover && Math.abs(bigMover.pct) < STOCK_MOVE_THRESHOLD_PCT) bigMover = null;

  const progress = goalProgressState(s);
  // The bell, the tab badge and the Goals list all count the same array —
  // a notification promising N claims has to land on N claim buttons.
  const claimableGoalCount = getClaimableGoals(s.claimedGoalIds ?? [], progress).length;

  const completedVentureCount = (s.activeVentures ?? []).filter(v => {
    const def = VENTURE_CATALOG.find(x => x.id === v.ventureId);
    return def ? v.investedAt + def.durationHours * 3_600_000 <= now : false;
  }).length;

  const synergyExpiry = Object.values(s.activeSynergies ?? {}).filter(e => e > now);

  const surges = (s.activeSurges ?? []).filter(x => x.expiresAt > now);

  const latestLegal = (s.legalNotifications ?? []).find(
    n => !n.read && n.type !== 'tax_paid' && n.type !== 'vault_interest',
  );

  return {
    now,

    dailyBonusReady: s.isDailyBonusReady?.() ?? false,
    dailyStreak: s.dailyStreak ?? 0,
    ceoEventTitle: s.activeCeoEvent?.title ?? null,
    surgeMult: surges.length > 0 ? Math.max(...surges.map(x => x.mult)) : 1,
    surgeExpiresAt: surges.length > 0 ? Math.max(...surges.map(x => x.expiresAt)) : 0,
    economicPhase: s.economicPhase,
    economicPhaseEndsAt: s.economicPhaseEndsAt,
    prestigeTokens: s.prestigeTokens ?? 0,

    auctionName: s.activeAuction?.name ?? null,
    auctionEndsAt: s.activeAuction?.endsAt ?? 0,
    auctionNpcLeading: s.activeAuction?.bidLeader === 'npc',
    blackMarketDealCount: (s.blackMarketDeals ?? []).length,
    atRiskContracts,
    completedVentureCount,
    fleetCount: Object.values(s.ownedFleets ?? {}).reduce((n, f) => n + f.count, 0),
    activeRouteCount: (s.activeRoutes ?? []).length,

    researchCompletesAt: s.activeResearch?.completesAt ?? null,
    completedOpCount: (s.activeOperations ?? []).filter(op => op.completesAt <= now).length,

    loanCount: (s.loans ?? []).length,
    loanTotalDue: (s.loans ?? []).reduce((t, l) => t + l.totalDue, 0),
    claimableGoalCount,
    claimableChallengeCount: (s.activeChallenges ?? []).filter(c => !c.claimed).length,
    claimableSeasonTiers: claimableTiers(
      seasonScore(num(s.totalEarned), s.seasonAnchorEarned),
      s.seasonClaimedTiers ?? [],
    ).length,
    bigMover,
    activeSynergyExpiresAt: synergyExpiry.length > 0 ? Math.max(...synergyExpiry) : null,

    auditActive: s.auditActive,
    auditEndsAt: s.auditEndsAt,
    taxBillAmount: s.taxBillAmount,
    taxDueAt: s.taxDueAt,
    taxArrears: s.taxArrears,
    suspicionPoints: s.suspicionPoints,
    govTrust: s.govTrust,
    unreadLegalAlert: latestLegal
      ? { id: latestLegal.id, title: latestLegal.title, body: latestLegal.body }
      : null,
    authorityInvestigationEndsAt: s.authorityInvestigationEndsAt,

    wantedLevel: s.wantedLevel,
    idleCrewCount: (s.hiredCrew ?? []).filter(id => !(s.assignedCrew ?? {})[id]).length,

    supplyNetPerSec: (typeof s.suppliesPerSec === 'function' ? s.suppliesPerSec() : 0) - (typeof s.armyUpkeepPerSec === 'function' ? s.armyUpkeepPerSec() : 0),
    supplies: s.supplies,
    readyTrainingBatches: (s.trainingQueue ?? []).filter(b => b.completesAt <= now).length,
    woundedTroops: COMBAT_CLASSES.reduce((n, id) => n + (s.hospital?.[id] ?? 0), 0),
    unreadBattleReports: (s.battleReports ?? []).filter(r => !r.read).length,

    nemesisUnread: s.nemesisIntroduced && typeof s.nemesisUnreadCount === 'function' ? s.nemesisUnreadCount() : 0,
    nemesisName: 'Cassian Vale',
  };
}

/** The full, severity-sorted list. Fresh array per call — read imperatively. */
export function selectNotifications(s: GameState, now = Date.now()): NotifDef[] {
  return buildNotifications(buildNotifSnapshot(s, now));
}
