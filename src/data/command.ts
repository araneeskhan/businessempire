/**
 * command — the cross-system operations board.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 * The Ledger answers "where is my money?". This answers the other question the
 * game never surfaced: "what is actually RUNNING, and what is sitting idle?"
 *
 * Right now, finding out whether your research lab is empty, your barracks
 * queues are free, your hospital is full, a contract is about to expire or a
 * tax bill is overdue means visiting six different screens. Idle capacity is
 * the single most common way a player loses progress in an idle game, and
 * nothing anywhere told them about it.
 *
 * ── Pure and store-free ────────────────────────────────────────────────────
 * Same discipline as `ledger.ts` / `combat.ts` / `nemesis.ts`. Plain numbers
 * in, structured rows out — no zustand, no React, no clock. `now` is passed in
 * so the "expires in" logic is testable without waiting.
 *
 * ── The rule: every row is ACTIONABLE ──────────────────────────────────────
 * A row exists only if the player can do something about it. `status` says
 * what is happening, `hint` says where to go. A read-only statistic belongs in
 * the Ledger or the Stats tab, not here — otherwise this becomes another wall
 * of numbers, which is the problem it was built to solve.
 */

export type CommandGlyph =
  | 'research' | 'army' | 'contract' | 'plane' | 'crime' | 'legal'
  | 'property' | 'rocket' | 'store' | 'clock';

/**
 * `idle` is deliberately its own state and NOT a synonym for `ok`.
 *
 * An empty research lab is not "fine" — it is unspent throughput, and it is
 * the thing this board exists to catch. It sorts alongside `warn` so it cannot
 * be lost under a list of healthy rows.
 */
export type CommandState = 'active' | 'idle' | 'warn' | 'bad';

export interface CommandRow {
  id: string;
  label: string;
  glyph: CommandGlyph;
  state: CommandState;
  /** What is happening right now, in words. */
  status: string;
  /** Where to go to act on it. */
  hint: string;
  /** 0–1 when the row has a meaningful fill (queues, capacity). */
  fill?: number;
}

export interface CommandSnapshot {
  now: number;

  // R&D
  researchActive: boolean;
  researchEndsAt: number;
  researchDoneCount: number;

  // Military research
  milResearchActive: boolean;
  milResearchEndsAt: number;

  // Barracks / hospital
  trainingBusy: number;
  trainingSlots: number;
  woundedCount: number;
  /** Wilderness tiles held / allowed by the HQ (optional for older callers). */
  wildHeld?: number;
  wildLimit?: number;
  hospitalCapacity: number;
  armyUnlocked: boolean;

  // Contracts / ventures / operations
  contractsActive: number;
  contractSlots: number;
  venturesActive: number;
  ventureSlots: number;
  operationsActive: number;

  // Transport
  fleetCount: number;
  routesActive: number;

  // Crime
  crimeUnlocked: boolean;
  crimeEnergy: number;
  crimeMaxEnergy: number;
  bustUntil: number;
  trainingCrimeActive: boolean;

  // Legal
  taxBill: number;
  taxDueAt: number;
  taxAutoPay?: boolean;
  taxCashCovered?: boolean;
  auditActive: boolean;
  caseDeadlineAt?: number;
  legalDebt?: number;
  fieldOperationPhase?: 'recon' | 'decision' | 'extraction';
  complianceEndsAt?: number;

  // Properties
  propertyCount: number;
  propertiesWithoutManager: number;
}

const n = (x: number) => (Number.isFinite(x) ? x : 0);

/**
 * Fills feed a progress bar, which uses `scaleX` — an unclamped value does not
 * merely look wrong, it scales the bar clean off the panel. Ratios here divide
 * live counters by capacities that can legitimately be exceeded (a roster
 * trimmed by a facility downgrade, wounded past hospital capacity), so every
 * fill goes through this.
 */
const fill01 = (a: number, b: number) => (b > 0 ? Math.min(1, Math.max(0, n(a) / b)) : 0);

function mins(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function buildCommandBoard(s: CommandSnapshot): CommandRow[] {
  const rows: CommandRow[] = [];
  const now = n(s.now);
  if (s.caseDeadlineAt) rows.push({ id: 'casework', label: 'Legal casework', glyph: 'legal', state: s.caseDeadlineAt - now < 300_000 ? 'bad' : 'warn', status: `Response due in ${mins(s.caseDeadlineAt - now)}`, hint: 'Legal / Casework' });
  if ((s.legalDebt ?? 0) > 0) rows.push({ id: 'judgment', label: 'Legal judgment', glyph: 'legal', state: 'bad', status: 'Payment available in Casework', hint: 'Legal / Casework' });
  if (s.fieldOperationPhase) rows.push({ id: 'fieldoperation', label: 'Field operation', glyph: 'crime', state: s.fieldOperationPhase === 'decision' ? 'bad' : 'active', status: s.fieldOperationPhase === 'decision' ? 'Extraction decision required' : s.fieldOperationPhase === 'recon' ? 'Reconnaissance underway' : 'Extraction committed', hint: 'Crime / Operations' });
  if (s.complianceEndsAt) rows.push({ id: 'compliance', label: 'Compliance review', glyph: 'legal', state: 'active', status: `Records review completes in ${mins(s.complianceEndsAt - now)}`, hint: 'Legal / Casework' });

  // ── R&D ───────────────────────────────────────────────────────────────────
  rows.push(s.researchActive
    ? { id: 'research', label: 'R&D lab', glyph: 'research', state: 'active',
        status: `Project completes in ${mins(n(s.researchEndsAt) - now)}`, hint: 'HQ → R&D' }
    : { id: 'research', label: 'R&D lab', glyph: 'research', state: 'idle',
        status: 'Empty — no project running', hint: 'HQ → R&D' });

  // ── Military research ─────────────────────────────────────────────────────
  if (s.armyUnlocked) {
    rows.push(s.milResearchActive
      ? { id: 'milresearch', label: 'Military research', glyph: 'army', state: 'active',
          status: `Completes in ${mins(n(s.milResearchEndsAt) - now)}`, hint: 'Army → Research' }
      : { id: 'milresearch', label: 'Military research', glyph: 'army', state: 'idle',
          status: 'No project running', hint: 'Army → Research' });

    // ── Barracks ────────────────────────────────────────────────────────────
    const slots = Math.max(0, n(s.trainingSlots));
    const busy = Math.max(0, n(s.trainingBusy));
    rows.push({
      id: 'barracks', label: 'Barracks', glyph: 'army',
      state: slots === 0 ? 'warn' : busy === 0 ? 'idle' : 'active',
      status: slots === 0 ? 'No queues available'
        : busy >= slots ? `All ${slots} queues busy`
        : `${busy}/${slots} queues in use`,
      hint: 'Army → Barracks',
      fill: fill01(busy, slots),
    });

    // ── Wilderness ──────────────────────────────────────────────────────────
    const wildLimit = Math.max(0, n(s.wildLimit ?? 0));
    if (wildLimit > 0) {
      const held = Math.min(wildLimit, Math.max(0, n(s.wildHeld ?? 0)));
      rows.push({
        id: 'wilds', label: 'Wilderness', glyph: 'army',
        state: held < wildLimit ? 'idle' : 'active',
        status: held < wildLimit ? `${held}/${wildLimit} tiles held — ${wildLimit - held} free` : `All ${wildLimit} tiles held`,
        hint: 'Army → War Room → Wilderness',
        fill: fill01(held, wildLimit),
      });
    }

    // ── Hospital ────────────────────────────────────────────────────────────
    if (n(s.woundedCount) > 0) {
      const cap = Math.max(1, n(s.hospitalCapacity));
      const full = n(s.woundedCount) >= cap;
      rows.push({
        id: 'hospital', label: 'Field hospital', glyph: 'army',
        state: full ? 'bad' : 'warn',
        status: full
          ? `FULL — ${n(s.woundedCount)}/${cap} wounded, further casualties die`
          : `${n(s.woundedCount)}/${cap} wounded recovering`,
        hint: 'Army → Hospital',
        fill: fill01(n(s.woundedCount), cap),
      });
    }
  }

  // ── Contracts ─────────────────────────────────────────────────────────────
  const cSlots = Math.max(0, n(s.contractSlots));
  const cActive = Math.max(0, n(s.contractsActive));
  rows.push({
    id: 'contracts', label: 'Contracts', glyph: 'contract',
    state: cActive === 0 ? 'idle' : 'active',
    status: cActive === 0 ? 'No contracts signed' : `${cActive}/${cSlots} running`,
    hint: 'Empire → Contracts',
    fill: fill01(cActive, cSlots),
  });

  // ── Ventures ──────────────────────────────────────────────────────────────
  const vSlots = Math.max(0, n(s.ventureSlots));
  const vActive = Math.max(0, n(s.venturesActive));
  if (vSlots > 0) {
    rows.push({
      id: 'ventures', label: 'Ventures', glyph: 'rocket',
      state: vActive === 0 ? 'idle' : 'active',
      status: vActive === 0 ? 'No capital deployed' : `${vActive}/${vSlots} active`,
      hint: 'Empire → Ventures',
      fill: fill01(vActive, vSlots),
    });
  }

  // ── Special operations ────────────────────────────────────────────────────
  rows.push({
    id: 'operations', label: 'Special operations', glyph: 'clock',
    state: n(s.operationsActive) === 0 ? 'idle' : 'active',
    status: n(s.operationsActive) === 0 ? 'None running' : `${n(s.operationsActive)} in progress`,
    hint: 'HQ → Economy',
  });

  // ── Transport ─────────────────────────────────────────────────────────────
  if (n(s.fleetCount) > 0) {
    rows.push({
      id: 'routes', label: 'Transport routes', glyph: 'plane',
      state: n(s.routesActive) === 0 ? 'idle' : 'active',
      status: n(s.routesActive) === 0
        ? `${n(s.fleetCount)} vehicles idle — no route activated`
        : `${n(s.routesActive)} routes running`,
      hint: 'Empire → Transportation',
    });
  }

  // ── Properties ────────────────────────────────────────────────────────────
  // Managers double a property's income, so an unmanaged property is the
  // cheapest un-taken upgrade in the game and the easiest thing to forget.
  if (n(s.propertiesWithoutManager) > 0) {
    rows.push({
      id: 'managers', label: 'Unmanaged properties', glyph: 'property', state: 'warn',
      status: `${n(s.propertiesWithoutManager)} without a manager — each doubles income`,
      hint: 'Empire → Real Estate',
    });
  }

  // ── Crime ─────────────────────────────────────────────────────────────────
  if (s.crimeUnlocked) {
    if (n(s.bustUntil) > now) {
      rows.push({
        id: 'crime', label: 'Busted', glyph: 'crime', state: 'bad',
        status: `Out for ${mins(n(s.bustUntil) - now)} — post bail to move sooner`,
        hint: 'Crime → Status',
      });
    } else {
      const cap = Math.max(1, n(s.crimeMaxEnergy));
      const e = Math.min(cap, Math.max(0, n(s.crimeEnergy)));
      rows.push({
        id: 'crime', label: 'Crime energy', glyph: 'crime',
        state: e >= cap ? 'idle' : 'active',
        status: e >= cap ? `Full (${e}/${cap}) — regenerating nothing` : `${e}/${cap} regenerating`,
        hint: 'Crime → Jobs',
        fill: fill01(e, cap),
      });
    }
    if (!s.trainingCrimeActive) {
      rows.push({
        id: 'crimetrain', label: 'Crime training', glyph: 'crime', state: 'idle',
        status: 'No course running', hint: 'Crime → Training',
      });
    }
  }

  // ── Legal ─────────────────────────────────────────────────────────────────
  if (s.auditActive) {
    rows.push({
      id: 'audit', label: 'Audit in progress', glyph: 'legal', state: 'bad',
      status: 'Vault frozen; tax debt payments remain available', hint: 'Legal',
    });
  } else if (n(s.taxBill) > 0) {
    const overdue = n(s.taxDueAt) <= now;
    rows.push({
      id: 'tax', label: overdue ? 'Tax OVERDUE' : 'Tax due', glyph: 'legal',
      state: overdue ? 'bad' : s.taxAutoPay && s.taxCashCovered ? 'active' : 'warn',
      status: overdue ? 'Filing is closing; uncovered tax becomes debt' : `${s.taxAutoPay ? 'Automatic filing' : 'Payment due'} in ${mins(n(s.taxDueAt) - now)}`,
      hint: 'Legal → Tax',
    });
  }

  return rows;
}

/** Rows that need the player, most urgent first. Drives the tab badge. */
export function needsAttention(rows: CommandRow[]): CommandRow[] {
  const RANK: Record<CommandState, number> = { bad: 0, warn: 1, idle: 2, active: 3 };
  return rows
    .filter(r => r.state !== 'active')
    .sort((a, b) => RANK[a.state] - RANK[b.state]);
}
