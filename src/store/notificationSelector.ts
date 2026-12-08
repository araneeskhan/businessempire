import { wildFreeSlots } from '../data/wilderness';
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
import { claimableTiers, seasonScore, seasonIdAt } from '../data/season';
import { COMBAT_CLASSES } from '../data/troops';
import { LIVING_DISTRICTS } from '../data/livingDistricts';
import { HERO_CATALOG, RECRUIT_SHARD_COST } from '../data/heroes';
import { siteStockAt } from '../data/controlNetwork';
import { INDUSTRY_FACILITIES } from '../data/industry';
import { facilityStatus } from '../data/industryPlanning';
import { MEGA_PROJECTS_LIST } from '../data/megaProjects';
import { projectConstruction } from '../data/megaProjectPlanning';
import { fleetUpgradeLabel } from '../data/fleetWork';
import { FLEET_CATALOG } from '../data/transportation';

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
  const industryCapacity = s.getWarehouseCapacity?.() ?? 0, industryItems = s.getWarehouseTotalItems?.() ?? 0;
  const projectSchedules = MEGA_PROJECTS_LIST.map(def => projectConstruction(def, s.megaProjects?.[def.id], now));

  return {
    controlPressureCount: Object.values(s.controlRivals ?? {}).filter(r => r.pressure && r.pressure.deadlineAt > now).length,
    controlLowStockCount: Object.values(s.controlSites ?? {}).filter(site => site && siteStockAt(site, now) < 10).length,
    now,
    caseDeadlineAt: s.activeLegalCase?.deadlineAt,
    legalDebt: s.legalDebt,
    operationDecisionAt: s.plannedOperation && (s.plannedOperation.phase === 'decision' || s.plannedOperation.phase === 'recon' && s.plannedOperation.stageEndsAt <= now) ? s.plannedOperation.decisionEndsAt : undefined,

    dailyBonusReady: s.isDailyBonusReady?.() ?? false,
    dailyStreak: s.dailyStreak ?? 0,
    ceoEventTitle: s.activeCeoEvent && (!s.ceoEventExpiresAt || s.ceoEventExpiresAt > now) ? s.activeCeoEvent.title : null,
    ceoEventExpiresAt: s.ceoEventExpiresAt,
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
    affectedFleetCount: Object.entries(s.ownedFleets ?? {}).reduce((n, [id,f]) => n + ((s.seizedFleets ?? []).includes(id) ? 0 : (f?.count ?? 0)), 0),
    fuelFraction: s.fuelReserve <= 0 ? 0 : s.fuelCapacity > 0 ? s.fuelReserve / s.fuelCapacity : undefined,
    wornPropertyTypes: Object.entries(s.ownedProperties ?? {}).filter(([id,property]) => (property?.count ?? 0) > 0 && (property?.condition ?? 100) < 50 && !s.propertyRefurbishments?.[id]).length,
    activeRouteCount: (s.activeRoutes ?? []).length,
    blockedIndustryCount: INDUSTRY_FACILITIES.filter(def => {
      const status = facilityStatus(def, s.facilities?.[def.id], s.warehouseStock ?? {}, industryCapacity, industryItems);
      return status === 'inputs' || status === 'storage';
    }).length,
    readyProjectCount: projectSchedules.filter(schedule => schedule.ready).length,
    blockedProjectCount: projectSchedules.filter(schedule => schedule.paused).length,
    districtRequests: LIVING_DISTRICTS.flatMap(d => {
      const incident = s.livingDistricts?.[d.id]?.incident;
      return incident && incident.expiresAt > now
        ? [{ name: d.name, metric: incident.metric, expiresAt: incident.expiresAt }]
        : [];
    }),

    researchCompletesAt: s.activeResearch?.completesAt ?? null,
    completedOpCount: (s.activeOperations ?? []).filter(op => op.completesAt <= now).length,

    loanCount: (s.loans ?? []).length,
    loanOverdueCount: (s.loans ?? []).filter(l => l.overdue).length,
    loanTotalDue: (s.loans ?? []).reduce((t, l) => t + l.totalDue, 0),
    claimableGoalCount,
    claimableChallengeCount: (s.activeChallenges ?? []).filter(c => !c.claimed).length,
    claimableSeasonTiers: s.seasonId === seasonIdAt(now) ? claimableTiers(
      seasonScore(num(s.totalEarned), s.seasonAnchorEarned),
      s.seasonClaimedTiers ?? [],
    ).length : 0,
    bigMover,
    activeSynergyExpiresAt: synergyExpiry.length > 0 ? Math.max(...synergyExpiry) : null,

    auditActive: s.auditActive,
    auditEndsAt: s.auditEndsAt,
    taxBillAmount: s.taxBillAmount,
    taxDueAt: s.taxDueAt,
    taxAutoPay: s.taxAutoPay,
    taxCashCovered: s.money.gte(s.taxBillAmount),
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
    wildSlotsFree: wildFreeSlots(s.wildTiles, s.hqLevel ?? 1,
      [s.activeMarch, ...(s.additionalMarches ?? [])].filter(m => m?.targetKind === 'wild').length),
    hospitalOccupiedBeds: COMBAT_CLASSES.reduce((sum, id) => sum + (s.hospital?.[id] ?? 0), 0)
      + (s.activeHealing ?? []).reduce((sum, batch) => sum + batch.count, 0),
    hospitalBedCapacity: typeof s.hospitalCapacity === 'function' ? s.hospitalCapacity() : 0,
    commanderOpportunities: s.armyIntroSeen ? HERO_CATALOG.filter(hero => !s.ownedHeroes?.[hero.id]
      && (s.heroShards?.[hero.id] ?? 0) >= RECRUIT_SHARD_COST).length
      + Number((s.nextFreeRecruitAt?.standard ?? Infinity) <= now)
      + Number((s.nextFreeRecruitAt?.premium ?? Infinity) <= now) : 0,

    nemesisUnread: s.nemesisIntroduced && typeof s.nemesisUnreadCount === 'function' ? s.nemesisUnreadCount() : 0,
    nemesisName: 'Cassian Vale',
  };
}

/** The full, severity-sorted list. Fresh array per call — read imperatively. */
/** Rows about the retired home army (one online army since Dec 2026). The World army's own alerts come from the World inbox. */
export const HOME_ARMY_NOTIFS: ReadonlySet<string> = new Set(['supply_crisis', 'troops_ready', 'wounded', 'hospital_full', 'commanders_ready', 'wild_slots', 'battle_reports']);

export function selectNotifications(s: GameState, now = Date.now()): NotifDef[] {
  const rows = buildNotifications(buildNotifSnapshot(s, now)).filter(row => !HOME_ARMY_NOTIFS.has(row.id));
  const rival = s.rivalStrategy?.plan;
  if (rival && rival.deadlineAt > now) rows.push({ id: `rival_strategy_${rival.id}`, severity: 'warn', glyph: 'trending',
    title: 'Rival strategy announced', body: 'A competitor is moving into your district. Open Competitive intelligence on the dashboard to respond.', tab: 'Dashboard', intent: 'navigate' });
  const tenantDecisions = Object.values(s.tenantLeases).filter(l => l.expiresAt > now
    && (!l.renewed && l.expiresAt - now <= 600_000 || !l.requestResolved && now >= l.signedAt + 300_000));
  if (tenantDecisions.length) rows.push({ id: 'tenant_decisions', severity: 'opportunity', glyph: 'property', title: 'Tenant desk',
    body: `${tenantDecisions.length} leases have an optional service or renewal decision.`, tab: 'Dashboard', intent: 'openTenants' });
  const recentActivities = (s.engagementReports ?? []).filter(r => now >= r.at && now - r.at < 15 * 60_000);
  if (recentActivities.length) rows.push({ id: `engagement_${recentActivities[0].id}`, severity: 'info', glyph: 'contract',
    title: `${recentActivities.length} activity update${recentActivities.length === 1 ? '' : 's'}`, body: recentActivities[0].title,
    tab: 'Dashboard', intent: 'openOperationsRecord' });
  const fleetReport = s.fleetUpgradeReports?.[0];
  if (fleetReport && now >= fleetReport.at && now - fleetReport.at < 15 * 60_000) {
    const name = FLEET_CATALOG.find(fleet => fleet.id === fleetReport.fleetId)?.name ?? 'Fleet';
    rows.push({ id: `fleet_refit_${fleetReport.id}`, severity: 'info', glyph: 'truck',
      title: 'Fleet refit complete', body: `${name}: ${fleetUpgradeLabel(fleetReport)} now active.`, tab: 'Empire', focus: 'transport' });
  }
  if (s.storyArc && s.storyArc.dueAt > now) rows.push({ id: s.storyArc.id, severity: 'warn', glyph: 'contract',
    title: 'Negotiation awaiting a response', body: 'Your current chapter has an open decision.', tab: 'Dashboard', intent: 'openStories' });
  const disrupted = s.deliveryJobs.filter(j => j.phase === 'disrupted' && j.decisionEndsAt > now);
  if (disrupted.length) rows.push({ id: 'freight_disruption_' + disrupted[0].id, severity: 'critical', glyph: 'truck',
    title: 'Freight route interrupted', body: `${disrupted.length} shipment decisions pending.`, tab: 'Dashboard', intent: 'openDeliveries' });
  const latestDelivery = s.deliveryResults[0];
  if (latestDelivery && now - latestDelivery.at < 15 * 60_000) rows.push({ id: 'freight_result_' + latestDelivery.id, severity: 'info', glyph: 'truck',
    title: 'Freight settlement recorded', body: 'Cargo outcome and payment are available in Operations.', tab: 'Dashboard', intent: 'openDeliveries' });
  const venueReport = s.venueReports[0];
  if (venueReport && now - venueReport.at >= 0 && now - venueReport.at < 15 * 60_000) rows.push({
    id: `venue_report_${venueReport.id}`, severity: 'info', glyph: 'globe', title: venueReport.title,
    body: venueReport.detail, tab: 'Dashboard', intent: 'openWorldVenues' });
  return rows.sort((a, b) => ['critical', 'warn', 'opportunity', 'info'].indexOf(a.severity) - ['critical', 'warn', 'opportunity', 'info'].indexOf(b.severity));
}
