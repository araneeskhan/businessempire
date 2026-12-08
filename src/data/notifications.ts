/**
 * The notification centre — what the game needs to tell you, ranked.
 *
 * ── Why this exists as its own module ──────────────────────────────────────
 * The bell panel used to be ~330 lines of `if (…) notifItems.push({…})` inline
 * in DashboardScreen's render body. Three things were wrong with that, and all
 * three were behavioural, not stylistic:
 *
 * 1. **Nothing was ranked.** Items appeared in SOURCE-CODE ORDER, so "Fleet
 *    Sitting Idle" could sit above "Tax Payment Overdue". One of those is a
 *    suggestion; the other is money leaving your account every minute.
 *
 * 2. **Dismiss meant "never again".** `dismissedNotifs` was a `Set<string>` in
 *    component state keyed on a stable id, so dismissing "Tax Payment Overdue"
 *    silenced it for the rest of the session while the penalty kept accruing.
 *    A warning you can permanently silence *without fixing the cause* is worse
 *    than no warning, because the player believes they have seen everything.
 *
 * 3. **It all ran every second.** The Dashboard re-renders on `useScreenNow()`,
 *    and the block included `contractMetrics(getState())` plus a pass over the
 *    stock catalogue — for a panel that is closed almost all of the time.
 *
 * ── The three rules ────────────────────────────────────────────────────────
 * · **Severity decides order, never declaration order.** `critical` is
 *   reserved for things ACTIVELY costing money or blocked on a forced choice.
 * · **Dismiss is SNOOZE.** Every dismissal expires (see `SNOOZE_MS`), and the
 *   snooze is shorter the more the condition costs. Critical conditions come
 *   back in fifteen minutes, every time, until they are actually resolved.
 * · **Pure.** No store, no React, no `Date.now()` — `now` is injected. That is
 *   what makes `notifications.test.ts` able to exercise a raid mid-audit with a
 *   snoozed tax bill without a running app, and it is the same discipline
 *   `combat.ts`, `ledger.ts` and `command.ts` already follow.
 */

// The only import here, and it is another pure module: the two tax numbers the
// copy quotes must come from the same constants the collection actually uses,
// or the bell will keep promising a rate the store stopped charging.
import { OVERDUE_PENALTY, GARNISH_RATE } from './tax';

/** Ranked, most urgent first. The numeric order lives in `SEVERITY_RANK`. */
export type NotifSeverity =
  /** Costing money right now, or a forced choice blocking progress. */
  | 'critical'
  /** Will cost money, or is degrading, if left alone. */
  | 'warn'
  /** Free value sitting uncollected — the whole idle-game hook. */
  | 'opportunity'
  /** Worth knowing; nothing to do. */
  | 'info';

export type NotifTab =
  | 'Dashboard' | 'Empire' | 'Portfolio' | 'HQ' | 'Crime' | 'Army' | 'Legal';

/**
 * The inner section of that tab — the "specific area", not just the screen.
 *
 * ⚠️ These are the SECTION IDS THE SCREENS ALREADY USE, copied as a literal
 * union rather than imported. The data layer may not reach into `screens/`
 * (same rule `NotifGlyph` follows against `components/ui3d`), so the coupling is
 * a name rather than a type — and `FOCUS_LABEL` below is exhaustive over this
 * union, so adding a value without also naming it is a compile error.
 *
 * A tab scopes its own ids: Legal's `overview` and Crime's `overview` are two
 * different panels and never collide, because a screen only ever consumes a
 * request that names its own tab.
 */
export type NotifFocus =
  // Empire sectors
  | 'city' | 'city_people' | 'properties' | 'transport' | 'industry' | 'blackmarket' | 'stocks' | 'contracts'
  | 'ventures' | 'mergers' | 'auction' | 'megaprojects'
  // Portfolio tabs
  | 'goals' | 'challenges' | 'stats' | 'ledger' | 'rivals'
  // HQ tabs
  | 'command' | 'economy' | 'advisors' | 'research' | 'upgrades' | 'legacy'
  // Legal tabs
  | 'overview' | 'vault' | 'alerts' | 'casework'
  // Crime tabs
  | 'crimes' | 'training' | 'crew' | 'operations' | 'loot'
  // Army sections (`reports` opens the War Room ON its Reports tab)
  | 'barracks' | 'hospital' | 'war' | 'reports' | 'heroes' | 'campaigns' | 'skirmishes' | 'wilds'
  | 'world_command' | 'world_training' | 'world_development' | 'world_medical'
  | 'world_treasury' | 'world_map' | 'world_reports' | 'world_activity_reports' | 'world_operations' | 'world_alliance' | 'world_inventory' | 'world_mines' | 'world_generals'
  | 'offline_barracks' | 'offline_hospital' | 'offline_reports' | 'offline_heroes';

/** What the row prints after the tab name. Exhaustive — see the note above. */
export const FOCUS_LABEL: Record<NotifFocus, string> = {
  city: 'Living City',
  city_people: 'People',
  properties: 'Properties', transport: 'Transport', industry: 'Heavy Industry', blackmarket: 'Black Market',
  stocks: 'Stocks', contracts: 'Contracts', ventures: 'Ventures',
  mergers: 'Mergers', auction: 'Auction', megaprojects: 'Mega-Projects',

  goals: 'Goals', challenges: 'Challenges', stats: 'Stats',
  ledger: 'Ledger', rivals: 'Rivals',

  command: 'Command', economy: 'Economy', advisors: 'C-Suite',
  research: 'R&D', upgrades: 'Upgrades', legacy: 'Legacy',

  overview: 'Overview', vault: 'Vault', alerts: 'Alerts',
  casework: 'Casework', operations: 'Operations',

  crimes: 'Crimes', training: 'Training', crew: 'Crew', loot: 'Loot',

  barracks: 'Barracks', hospital: 'Field Hospital', war: 'War Room',
  reports: 'Battle Reports', heroes: 'Commanders', campaigns: 'Campaign', skirmishes: 'Skirmishes', wilds: 'Wilderness',
  world_command: 'Army Command', world_training: 'Troop Training', world_development: 'Military Development',
  world_medical: 'Army Hospital', world_treasury: 'Military Treasury', world_map: 'World Map', world_inventory: 'Inventory', world_mines: 'Expeditions',world_generals:'Generals',
  world_reports: 'Battle Reports', world_activity_reports: 'Army Activity', world_operations: 'Joint Operations', world_alliance: 'Alliance',
  offline_barracks: 'Offline Barracks', offline_hospital: 'Offline Hospital',
  offline_reports: 'Offline Reports', offline_heroes: 'Offline Commanders',
};

/**
 * The glyphs this module may name.
 *
 * A local literal union rather than importing `GlyphName` from
 * `components/ui3d`, so the data layer keeps pointing at the theme and never at
 * a component — same shape as `CommandGlyph` and `LedgerGlyph`.
 */
export type NotifGlyph =
  | 'warning' | 'locked' | 'money' | 'coins' | 'trending' | 'clock' | 'star'
  | 'crown' | 'gem' | 'trophy' | 'sparkle' | 'research' | 'contract' | 'truck'
  | 'crime' | 'legal' | 'army' | 'user' | 'globe' | 'rocket' | 'bolt' | 'spy'
  | 'target' | 'ledger' | 'property' | 'store' | 'upgrade' | 'eye';

/**
 * What tapping the row does beyond navigating.
 *
 * Kept as a NAME rather than a closure so this module stays free of store and
 * navigation imports; the panel maps the name to the actual behaviour.
 */
export type NotifIntent = 'navigate' | 'claimDaily' | 'openCeoEvent' | 'openDeliveries' | 'openStories' | 'openTenants' | 'openOperationsRecord' | 'openControlSites' | 'openControlRivals' | 'openWorldVenues';

export interface NotifDef {
  id: string;
  severity: NotifSeverity;
  glyph: NotifGlyph;
  title: string;
  /** One line. The panel gives it two at most. */
  body: string;
  /** Where the player goes to act on it. */
  tab: NotifTab;
  /**
   * Which panel INSIDE that tab. Omitted only where the tab has no inner
   * sections to choose between (Dashboard) or where the row opens a modal
   * instead (`intent`).
   */
  focus?: NotifFocus;
  intent?: NotifIntent;
}

export const SEVERITY_RANK: Record<NotifSeverity, number> = {
  critical: 0, warn: 1, opportunity: 2, info: 3,
};

export const SEVERITY_LABEL: Record<NotifSeverity, string> = {
  critical: 'NEEDS YOU NOW',
  warn: 'GETTING WORSE',
  opportunity: 'FREE TO COLLECT',
  info: 'GOOD TO KNOW',
};

/**
 * How long a dismissal holds, per severity.
 *
 * Deliberately finite for every level. The player is allowed to say "not now"
 * about anything; they are not allowed to permanently mute a condition that is
 * still draining their account, because they would then be looking at an empty
 * bell while losing money. Fifteen minutes is long enough to finish what you
 * were doing and short enough that you cannot forget.
 */
export const SNOOZE_MS: Record<NotifSeverity, number> = {
  critical: 15 * 60_000,
  warn: 60 * 60_000,
  opportunity: 6 * 3_600_000,
  info: 24 * 3_600_000,
};

/** Everything `buildNotifications` reads. All optional — a missing system is
 *  simply a system with nothing to say. */
export interface NotifSnapshot {
  controlPressureCount?: number;
  controlLowStockCount?: number;
  caseDeadlineAt?: number;
  legalDebt?: number;
  operationDecisionAt?: number;
  now: number;

  // Dashboard / meta
  dailyBonusReady?: boolean;
  dailyStreak?: number;
  ceoEventTitle?: string | null;
  ceoEventExpiresAt?: number;
  surgeMult?: number;
  surgeExpiresAt?: number;
  economicPhase?: string;
  economicPhaseEndsAt?: number;
  prestigeTokens?: number;

  // Empire
  auctionName?: string | null;
  auctionEndsAt?: number;
  auctionNpcLeading?: boolean;
  blackMarketDealCount?: number;
  /** Contracts that are BEHIND and expiring — already filtered by the caller. */
  atRiskContracts?: { title: string; expiresAt: number }[];
  completedVentureCount?: number;
  fleetCount?: number;
  fuelFraction?: number;
  affectedFleetCount?: number;
  wornPropertyTypes?: number;
  activeRouteCount?: number;
  blockedIndustryCount?: number;
  readyProjectCount?: number;
  blockedProjectCount?: number;
  districtRequests?: { name: string; metric: string; expiresAt: number }[];

  // HQ
  researchCompletesAt?: number | null;
  completedOpCount?: number;

  // Portfolio
  loanCount?: number;
  loanOverdueCount?: number;
  loanTotalDue?: number;
  claimableGoalCount?: number;
  claimableChallengeCount?: number;
  claimableSeasonTiers?: number;
  bigMover?: { ticker: string; pct: number } | null;
  activeSynergyExpiresAt?: number | null;

  // Legal
  auditActive?: boolean;
  auditEndsAt?: number;
  taxBillAmount?: number;
  taxDueAt?: number;
  taxAutoPay?: boolean;
  taxCashCovered?: boolean;
  taxArrears?: number;
  suspicionPoints?: number;
  govTrust?: number;
  unreadLegalAlert?: { id: string; title: string; body: string } | null;
  authorityInvestigationEndsAt?: number;

  // Crime
  wantedLevel?: number;
  idleCrewCount?: number;

  // Army
  /** Net supplies per second. Negative means troops are deserting NOW. */
  supplyNetPerSec?: number;
  supplies?: number;
  readyTrainingBatches?: number;
  woundedTroops?: number;
  unreadBattleReports?: number;
  /** Wilderness tiles the HQ lets you hold but you don't yet (data/wilderness.ts). */
  wildSlotsFree?: number;
  hospitalOccupiedBeds?: number;
  hospitalBedCapacity?: number;
  commanderOpportunities?: number;

  // Nemesis
  nemesisUnread?: number;
  nemesisName?: string;
}

/** `12m` / `3h 20m` / `2d 4h` — compact, never seconds above a minute. */
function dur(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d ${h % 24}h`;
}

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

/**
 * Build the full list, already sorted.
 *
 * Ordering is `severity`, then the order pushed WITHIN a severity — which is
 * why the pushes below are grouped by how much they cost rather than by which
 * screen they came from.
 */
export function buildNotifications(s: NotifSnapshot): NotifDef[] {
  const out: NotifDef[] = [];
  const now = s.now;
  const push = (n: NotifDef) => out.push(n);
  if (s.controlPressureCount) push({ id: 'control_pressure', severity: 'warn', glyph: 'spy', tab: 'Dashboard', intent: 'openControlRivals',
    title: 'Regional organization pressure', body: `${s.controlPressureCount} site response${s.controlPressureCount > 1 ? 's' : ''} pending. Patrol, negotiate or concede access.` });
  if (s.controlLowStockCount) push({ id: 'control_stock', severity: 'warn', glyph: 'truck', tab: 'Dashboard', intent: 'openControlSites',
    title: 'Command sites need supplies', body: `${s.controlLowStockCount} site${s.controlLowStockCount > 1 ? 's' : ''} below 10 supplies. Review your supply lines.` });

  if (s.caseDeadlineAt) push({ id: 'legal_case', severity: s.caseDeadlineAt - now < 5 * 60_000 ? 'critical' : 'warn', glyph: 'legal', tab: 'Legal', focus: 'casework', title: 'Inquiry needs a response', body: `Filing deadline in ${dur(s.caseDeadlineAt - now)}. Prepare evidence or agree a settlement.` });
  if ((s.legalDebt ?? 0) > 0) push({ id: 'legal_judgment', severity: 'critical', glyph: 'warning', tab: 'Legal', focus: 'casework', title: 'Unpaid legal judgment', body: `$${Math.round(s.legalDebt!).toLocaleString()} outstanding. Open Casework to make a payment.` });
  if (s.operationDecisionAt) push({ id: 'operation_choice', severity: 'critical', glyph: 'spy', tab: 'Crime', focus: 'operations', title: 'Field decision required', body: `Extraction window closes in ${dur(s.operationDecisionAt - now)}. Unanswered jobs withdraw without a haul.` });
  if ((s.affectedFleetCount ?? 0)>0 && Number.isFinite(s.fuelFraction) && s.fuelFraction! < .2) push({
    id:'transport_fuel', severity:s.fuelFraction!<=0?'critical':'warn', glyph:'truck', tab:'Empire', focus:'transport',
    title:s.fuelFraction!<=0?'Out of fuel':'Low fuel', body:'Open transport to refuel your fleet.',
  });
  if ((s.wornPropertyTypes ?? 0)>0) push({id:'property_condition',severity:'warn',glyph:'warning',tab:'Empire',focus:'properties',
    title:'Properties need refurbishment',body:'Properties below 50% condition need refurbishment.'});

  // ── CRITICAL — money is moving in the wrong direction right now ───────────

  if ((s.blockedIndustryCount ?? 0) > 0) push({
    id: 'industry_blocked', severity: 'warn', glyph: 'warning', tab: 'Empire', focus: 'industry',
    title: 'Production lines blocked', body: `${s.blockedIndustryCount} active ${plural(s.blockedIndustryCount!, 'line')} waiting for inputs or warehouse space.`,
  });

  if (s.ceoEventTitle) {
    push({
      id: 'ceo', severity: s.ceoEventExpiresAt && s.ceoEventExpiresAt - s.now < 120_000 ? 'warn' : 'opportunity', glyph: 'contract', tab: 'Dashboard',
      intent: 'openCeoEvent',
      title: 'Decision required',
      body: s.ceoEventTitle,
    });
  }

  if (s.auditActive) {
    // Existing audits remain independent from evidence-based casework.
    push({
      id: 'audit', severity: 'critical', glyph: 'locked', tab: 'Legal', focus: 'vault',
      title: 'Accounts under audit',
      body: `Vault frozen. Resolves in ${dur((s.auditEndsAt ?? now) - now)}.`,
    });
  }

  // The garnishment is the most expensive ongoing state in the legal system and
  // it lived only on the Legal screen — a player could watch income fall by a
  // third with nothing anywhere telling them why. `critical` because it is
  // actively costing money every second, which is what that level is for.
  if ((s.taxArrears ?? 0) > 0) {
    push({
      id: 'tax_arrears', severity: 'critical', glyph: 'warning', tab: 'Legal', focus: 'overview',
      title: 'Income garnished for tax debt',
      body: `Up to ${Math.round(GARNISH_RATE * 100)}% of operating income is going to a $${Math.round(s.taxArrears ?? 0).toLocaleString()} debt. Settle it to lift the garnishment.`,
    });
  }

  if ((s.taxBillAmount ?? 0) > 0 && now >= (s.taxDueAt ?? 0)) {
    push({
      id: 'tax_overdue', severity: 'critical', glyph: 'warning', tab: 'Legal', focus: 'overview',
      title: 'Tax overdue',
      body: s.taxAutoPay === true ? 'Automatic filing is settling from cash. Uncovered tax attracts a one-time late fee and becomes debt.'
        : `Being collected with a ${Math.round(OVERDUE_PENALTY * 100)}% late fee. Short cash becomes tax debt.`,
    });
  }

  // Troops desert at a % of the roster per minute while the stockpile is dry.
  // This is the single most expensive thing that can be happening and it had
  // no notification at all — it lived only on the Barracks screen.
  if ((s.supplyNetPerSec ?? 0) < 0) {
    const empty = (s.supplies ?? 0) > 0
      ? `Stockpile empty in ${dur(((s.supplies ?? 0) / -(s.supplyNetPerSec ?? 1)) * 1000)}.`
      : 'Stockpile empty — troops are deserting now.';
    push({
      id: 'supply_crisis', severity: 'critical', glyph: 'warning', tab: 'Army', focus: 'barracks',
      title: 'Army out of supply',
      body: empty,
    });
  }

  if ((s.wantedLevel ?? 0) >= 3) {
    push({
      id: 'wanted', severity: 'critical', glyph: 'crime', tab: 'Crime', focus: 'overview',
      title: `${s.wantedLevel}★ wanted level`,
      body: 'Police pressure is draining money. Lay low or bribe an official.',
    });
  }

  if ((s.authorityInvestigationEndsAt ?? 0) > now) {
    push({
      id: 'authority_investigation', severity: 'critical', glyph: 'locked', tab: 'Legal', focus: 'overview',
      title: 'Property income frozen',
      body: `Under investigation for ${dur((s.authorityInvestigationEndsAt ?? now) - now)} more.`,
    });
  }

  // ── WARN — will cost you if ignored ───────────────────────────────────────

  if ((s.taxBillAmount ?? 0) > 0 && now < (s.taxDueAt ?? 0)
      && (s.taxDueAt ?? 0) - now < 4 * 3_600_000) {
    push({
      id: 'tax_due_soon', severity: s.taxAutoPay && s.taxCashCovered ? 'info' : 'warn', glyph: 'legal', tab: 'Legal', focus: 'overview',
      title: s.taxAutoPay && s.taxCashCovered ? 'Tax filing scheduled' : s.taxAutoPay ? 'Tax filing needs cash' : 'Tax due soon',
      body: `${s.taxAutoPay === true ? 'Automatic filing' : 'Manual payment due'} in ${dur((s.taxDueAt ?? 0) - now)}.`,
    });
  }

  if ((s.suspicionPoints ?? 0) >= 70 && !s.auditActive) {
    push({
      id: 'suspicion_high', severity: 'warn', glyph: 'eye', tab: 'Legal', focus: 'overview',
      title: 'Audit risk critical',
      body: `Suspicion at ${Math.round(s.suspicionPoints ?? 0)}%.`,
    });
  }

  if ((s.govTrust ?? 100) < 20 && !s.auditActive) {
    push({
      id: 'trust_low', severity: 'warn', glyph: 'legal', tab: 'Legal', focus: 'overview',
      title: 'Trust score critical',
      body: `Trust at ${s.govTrust}/100 — tax surcharges are active.`,
    });
  }

  if (s.atRiskContracts && s.atRiskContracts.length > 0) {
    const first = s.atRiskContracts[0];
    const n = s.atRiskContracts.length;
    push({
      id: 'contracts_at_risk', severity: 'warn', glyph: 'contract', tab: 'Empire', focus: 'contracts',
      title: `${n} ${plural(n, 'contract')} at risk`,
      body: `"${first.title}" is behind and expires in ${dur(first.expiresAt - now)}.`,
    });
  }

  if (s.districtRequests?.length) {
    const first = s.districtRequests.reduce((earliest, request) => request.expiresAt < earliest.expiresAt ? request : earliest);
    push({
      id: 'district_requests', severity: 'warn', glyph: 'property', tab: 'Empire', focus: 'properties',
      title: `${s.districtRequests.length} district ${plural(s.districtRequests.length, 'request')}`,
      body: `${first.name}: ${first.metric} needs a response in ${dur(first.expiresAt - now)}.`,
    });
  }

  if (s.auctionNpcLeading && s.auctionName) {
    push({
      id: 'auction_outbid', severity: 'warn', glyph: 'crown', tab: 'Empire', focus: 'auction',
      title: 'Outbid at auction',
      body: `A rival leads on "${s.auctionName}" — ${dur((s.auctionEndsAt ?? now) - now)} left.`,
    });
  }

  if ((s.loanCount ?? 0) > 0) {
    push({
      id: 'loans', severity: (s.loanOverdueCount ?? 0) > 0 ? 'critical' : 'warn', glyph: 'warning', tab: 'Portfolio', focus: 'ledger',
      title: (s.loanOverdueCount ?? 0) > 0
        ? `${s.loanOverdueCount} overdue ${plural(s.loanOverdueCount ?? 0, 'loan')}`
        : `${s.loanCount} active ${plural(s.loanCount ?? 0, 'loan')}`,
      body: (s.loanOverdueCount ?? 0) > 0
        ? '30% of your income goes to the lender until it is paid.'
        : 'Collected from your cash on the due date. Repay early to borrow again.',
    });
  }

  if ((s.nemesisUnread ?? 0) > 0) {
    push({
      id: 'nemesis', severity: 'warn', glyph: 'spy', tab: 'Dashboard',
      title: `${s.nemesisUnread} unread from ${s.nemesisName ?? 'your rival'}`,
      body: 'He only writes when he has taken something.',
    });
  }

  if (s.unreadLegalAlert && !s.auditActive) {
    push({
      id: `legal_${s.unreadLegalAlert.id}`, severity: 'warn', glyph: 'legal', tab: 'Legal', focus: 'alerts',
      title: s.unreadLegalAlert.title,
      body: s.unreadLegalAlert.body,
    });
  }

  if (s.bigMover && s.bigMover.pct <= -15) {
    push({
      id: 'stock_crash', severity: 'warn', glyph: 'trending', tab: 'Empire', focus: 'stocks',
      title: `${s.bigMover.ticker.toUpperCase()} is crashing`,
      body: `${s.bigMover.pct.toFixed(1)}% on a position you hold.`,
    });
  }

  if ((s.blockedProjectCount ?? 0) > 0) {
    push({ id: 'megaprojects_blocked', severity: 'warn', glyph: 'warning', tab: 'Empire', focus: 'megaprojects',
      title: `${s.blockedProjectCount} construction ${plural(s.blockedProjectCount ?? 0, 'blockade')}`,
      body: 'Project progress is paused. Review settlement options or wait for access to resume.' });
  }

  // ── OPPORTUNITY — free value sitting uncollected ──────────────────────────

  if ((s.readyProjectCount ?? 0) > 0) {
    push({ id: 'megaprojects_ready', severity: 'opportunity', glyph: 'crown', tab: 'Empire', focus: 'megaprojects',
      title: `${s.readyProjectCount} project ${plural(s.readyProjectCount ?? 0, 'phase')} ready`,
      body: 'Commission completed phases to activate the next operational benefits.' });
  }

  if (s.dailyBonusReady) {
    push({
      id: 'daily_bonus', severity: 'opportunity', glyph: 'gem', tab: 'Dashboard',
      intent: 'claimDaily',
      title: 'Daily bonus ready',
      body: `Day ${(s.dailyStreak ?? 0) + 1} of your streak — tap to claim.`,
    });
  }

  if ((s.claimableGoalCount ?? 0) > 0) {
    const n = s.claimableGoalCount ?? 0;
    push({
      id: 'goals_claimable', severity: 'opportunity', glyph: 'target', tab: 'Portfolio', focus: 'goals',
      title: `${n} ${plural(n, 'goal')} ready to claim`,
      body: 'Finished, but not collected.',
    });
  }

  if ((s.claimableChallengeCount ?? 0) > 0) {
    const n = s.claimableChallengeCount ?? 0;
    push({
      id: 'challenges_claimable', severity: 'opportunity', glyph: 'trophy', tab: 'Portfolio', focus: 'challenges',
      title: `${n} daily ${plural(n, 'challenge')} complete`,
      body: 'Claim before the day rolls over.',
    });
  }

  if ((s.claimableSeasonTiers ?? 0) > 0) {
    const n = s.claimableSeasonTiers ?? 0;
    push({
      id: 'season_rewards', severity: 'opportunity', glyph: 'star', tab: 'Dashboard',
      title: `${n} season ${plural(n, 'reward')} unclaimed`,
      body: 'Titles reset when the week does.',
    });
  }

  if ((s.researchCompletesAt ?? Infinity) <= now) {
    push({
      id: 'research_done', severity: 'opportunity', glyph: 'research', tab: 'HQ', focus: 'research',
      title: 'Research complete',
      body: 'The lab is idle until you start the next project.',
    });
  }

  if ((s.completedOpCount ?? 0) > 0) {
    const n = s.completedOpCount ?? 0;
    push({
      id: 'ops_done', severity: 'opportunity', glyph: 'rocket', tab: 'Empire', focus: 'transport',
      title: `${n} ${plural(n, 'operation')} complete`,
      body: 'Collect the results.',
    });
  }

  if ((s.completedVentureCount ?? 0) > 0) {
    const n = s.completedVentureCount ?? 0;
    push({
      id: 'ventures_done', severity: 'opportunity', glyph: 'rocket', tab: 'Empire', focus: 'ventures',
      title: `${n} ${plural(n, 'venture')} matured`,
      body: 'Your returns are waiting.',
    });
  }

  if ((s.readyTrainingBatches ?? 0) > 0) {
    const n = s.readyTrainingBatches ?? 0;
    push({
      id: 'troops_ready', severity: 'opportunity', glyph: 'army', tab: 'Army', focus: 'barracks',
      title: `${n} training ${plural(n, 'batch', 'batches')} finished`,
      body: 'They are standing in the yard.',
    });
  }

  if ((s.woundedTroops ?? 0) > 0) {
    push({
      id: 'wounded', severity: 'opportunity', glyph: 'user', tab: 'Army', focus: 'hospital',
      title: `${s.woundedTroops} wounded in the hospital`,
      body: 'Treat them to get them back on the roster.',
    });
  }

  if ((s.hospitalBedCapacity ?? 0) > 0 && (s.hospitalOccupiedBeds ?? 0) >= (s.hospitalBedCapacity ?? 0)) {
    push({ id: 'hospital_full', severity: 'warn', glyph: 'user', tab: 'Army', focus: 'hospital',
      title: 'Hospital beds are full', body: 'Complete treatment or expand the hospital before another battle.' });
  }
  if ((s.commanderOpportunities ?? 0) > 0) {
    push({ id: 'commanders_ready', severity: 'opportunity', glyph: 'army', tab: 'Army', focus: 'heroes',
      title: 'Commander recruitment ready', body: 'A free draw or a recruitable commander is waiting.' });
  }

  if ((s.blackMarketDealCount ?? 0) > 0) {
    const n = s.blackMarketDealCount ?? 0;
    push({
      id: 'blackmarket', severity: 'opportunity', glyph: 'spy', tab: 'Empire', focus: 'blackmarket',
      title: `${n} black-market ${plural(n, 'deal')} open`,
      body: 'Contacts do not hold an offer for long.',
    });
  }

  if ((s.idleCrewCount ?? 0) > 0) {
    const n = s.idleCrewCount ?? 0;
    push({
      id: 'crew_idle', severity: 'opportunity', glyph: 'user', tab: 'Crime', focus: 'crew',
      title: `${n} crew ${plural(n, 'member')} idle`,
      body: 'Assigned crew earn while you are away.',
    });
  }

  if ((s.fleetCount ?? 0) > 0 && (s.activeRouteCount ?? 0) === 0) {
    push({
      id: 'fleet_idle', severity: 'opportunity', glyph: 'truck', tab: 'Empire', focus: 'transport',
      title: 'Fleet sitting idle',
      body: 'Vehicles earn nothing until a route is running.',
    });
  }

  if ((s.prestigeTokens ?? 0) >= 3) {
    push({
      id: 'prestige_tokens', severity: 'opportunity', glyph: 'crown', tab: 'HQ', focus: 'legacy',
      title: `${s.prestigeTokens} prestige tokens banked`,
      body: 'They buy permanent upgrades.',
    });
  }

  if ((s.wildSlotsFree ?? 0) > 0) {
    const n = s.wildSlotsFree ?? 0;
    push({
      id: 'wild_slots', severity: 'opportunity', glyph: 'globe', tab: 'Army', focus: 'wilds',
      title: `Wilderness tiles to take: ${n}`,
      body: 'Held tiles raise food, materials or fuel production.',
    });
  }

  if (s.bigMover && s.bigMover.pct >= 15) {
    push({
      id: 'stock_surge', severity: 'opportunity', glyph: 'trending', tab: 'Empire', focus: 'stocks',
      title: `${s.bigMover.ticker.toUpperCase()} is up ${s.bigMover.pct.toFixed(1)}%`,
      body: 'A position you hold — consider taking the profit.',
    });
  }

  // ── INFO — worth knowing, nothing to do ───────────────────────────────────

  if ((s.surgeMult ?? 1) > 1 && (s.surgeExpiresAt ?? 0) > now) {
    push({
      id: 'surge', severity: 'info', glyph: 'bolt', tab: 'Dashboard',
      title: `${(s.surgeMult ?? 1).toFixed(1)}× income surge`,
      body: `Expires in ${dur((s.surgeExpiresAt ?? now) - now)}.`,
    });
  }

  if ((s.activeSynergyExpiresAt ?? 0) > now) {
    push({
      id: 'synergy', severity: 'info', glyph: 'sparkle', tab: 'Portfolio', focus: 'stats',
      title: 'Synergy bonus running',
      body: `Expires in ${dur((s.activeSynergyExpiresAt ?? now) - now)}.`,
    });
  }

  if (s.economicPhase === 'contraction' || s.economicPhase === 'trough') {
    push({
      id: `econ_${s.economicPhase}`, severity: 'info', glyph: 'trending', tab: 'Dashboard',
      title: s.economicPhase === 'trough' ? 'Recession — property is cheap' : 'Economy contracting',
      body: s.economicPhase === 'trough'
        ? 'Income is suppressed, but so are prices.'
        : `Downturn for another ${dur((s.economicPhaseEndsAt ?? now) - now)}.`,
    });
  }

  if ((s.unreadBattleReports ?? 0) > 0) {
    const n = s.unreadBattleReports ?? 0;
    push({
      id: 'battle_reports', severity: 'info', glyph: 'ledger', tab: 'Army', focus: 'reports',
      title: `${n} unread battle ${plural(n, 'report')}`,
      body: 'See what came home and what did not.',
    });
  }

  return out.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}

/** Snoozes, as `id → the timestamp it becomes visible again`. */
export type SnoozeMap = Record<string, number>;

/** The moment `id` should reappear if it is still firing. */
export function snoozeUntil(severity: NotifSeverity, now: number): number {
  return now + SNOOZE_MS[severity];
}

/** What the bell should show: everything not currently snoozed. */
export function visibleNotifications(all: NotifDef[], snoozed: SnoozeMap, now: number): NotifDef[] {
  return all.filter(n => (snoozed[n.id] ?? 0) <= now);
}

/**
 * Drop snooze entries that can no longer suppress anything.
 *
 * Two reasons an entry dies: it expired, or the condition stopped firing. The
 * second matters more than it looks — without it, a player who snoozes "tax
 * due soon", pays the bill, and gets a NEW bill inside the hour would have the
 * new warning silently eaten by the old snooze.
 */
export function pruneSnoozes(snoozed: SnoozeMap, all: NotifDef[], now: number): SnoozeMap {
  const live = new Set(all.map(n => n.id));
  const out: SnoozeMap = {};
  for (const [id, until] of Object.entries(snoozed)) {
    if (until > now && live.has(id)) out[id] = until;
  }
  return out;
}

/** Counts per severity, for the bell badge and the panel's summary strip. */
export function severityCounts(list: NotifDef[]): Record<NotifSeverity, number> {
  const counts: Record<NotifSeverity, number> = { critical: 0, warn: 0, opportunity: 0, info: 0 };
  for (const n of list) counts[n.severity]++;
  return counts;
}

/**
 * The bell badge counts only `critical` rows: things actively costing money
 * (an overdue bill, an overdue loan, troops deserting) or a forced choice.
 *
 * It used to count every non-info row, so a mid-game empire wore a permanent
 * 5-9 on the bell from idle fleets, claimable goals and a ready daily bonus —
 * each of which already has its own badge or prompt elsewhere. A number that is
 * always there is a number nobody reads. Warn and opportunity rows still sit in
 * the panel, ranked; they just do not ring the bell.
 */
export function urgentCount(list: NotifDef[]): number {
  return list.filter(n => n.severity === 'critical').length;
}
