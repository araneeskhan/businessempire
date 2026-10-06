/**
 * Tab badge counts.
 *
 * ── Why this polls instead of subscribing ───────────────────────────────────
 * This hook lives in the tab bar, which is mounted for the entire session. It
 * used to take ~25 `useGameStore` selectors — including `money`, which changes
 * every tick — so the whole tab bar (seven items, each a Surface3D) re-rendered
 * once a second, recomputing 30 goals and the property catalog each time.
 *
 * Several of the badges are time-based (`completesAt <= now`), so they can't be
 * derived purely from a subscription anyway. Instead we read state imperatively
 * on an interval and bail out when nothing changed — so the tab bar re-renders
 * only when a badge count actually moves.
 */
import { useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useGameStore, PROPERTY_CATALOG, CARD_DRAW_INTERVAL_SEC, type GameState } from '../store/gameStore';
import { getClaimableGoals } from '../data/goals';
import { goalProgressState } from '../store/goalSelector';
import { CONTRACT_SLOTS } from '../data/contracts';
import { useAuthStore } from '../store/authStore';
import { useWorldInbox, worldUnreadCount } from '../store/worldStore';

export interface TabBadges {
  Dashboard: number;
  Empire:    number;
  Portfolio: number;
  HQ:        number;
  Crime:     number;
  Army:      number;
  Legal:     number;
}

const EMPTY: TabBadges = {
  Dashboard: 0, Empire: 0, Portfolio: 0, HQ: 0, Crime: 0, Army: 0, Legal: 0,
};

/** Badges are cheap ints; a shallow compare is all that's needed to bail out. */
function sameBadges(a: TabBadges, b: TabBadges): boolean {
  return a.Dashboard === b.Dashboard
    && a.Empire === b.Empire
    && a.Portfolio === b.Portfolio
    && a.HQ === b.HQ
    && a.Crime === b.Crime
    && a.Army === b.Army
    && a.Legal === b.Legal;
}

function num(v: unknown): number {
  return typeof v === 'number' ? v : (v as any)?.toNumber?.() ?? 0;
}

function computeBadges(s: GameState): TabBadges {
  const now = Date.now();

  // ── Dashboard ──────────────────────────────────────────────────────────────
  let Dashboard = 0;
  if (s.isDailyBonusReady())                          Dashboard++;
  if (s.powerCardActiveSec >= CARD_DRAW_INTERVAL_SEC) Dashboard++;
  if (s.activeCeoEvent)                               Dashboard++;

  // ── Empire: affordable unowned properties + open contract slots ────────────
  let Empire = 0;
  const numMoney = num(s.money);
  for (const def of PROPERTY_CATALOG) {
    if (!s.ownedProperties[def.id] && numMoney >= def.cost) Empire++;
  }
  const openSlots = CONTRACT_SLOTS - s.activeContracts.length;
  if (openSlots > 0) Empire += Math.min(s.contractBoard.length, openSlots);

  // ── Portfolio: unclaimed goals ─────────────────────────────────────────────
  // ⚠️ Through getClaimableGoals, never a second loop of its own: this number
  // and the rows GoalsTab draws have to be the same set, or the badge points at
  // goals the player cannot find. See getClaimableGoals().
  const progressState = goalProgressState(s as never);
  const Portfolio = getClaimableGoals(s.claimedGoalIds, progressState).length;

  // ── HQ: completed research or operations ──────────────────────────────────
  let HQ = 0;
  if (s.activeResearch && s.activeResearch.completesAt <= now) HQ++;
  for (const op of s.activeOperations) {
    if (op.completesAt <= now) HQ++;
  }

  // ── Crime: witnesses pending + bust served + training done ────────────────
  let Crime = 0;
  if (s.witnessCount > 0 && s.witnessWindow > now)            Crime++;
  if (s.bustUntil > 0 && s.bustUntil <= now)                  Crime++;
  if (s.activeTraining && s.activeTraining.completesAt <= now) Crime++;

  // ── Legal: tax overdue + audit + high suspicion + unread alerts ───────────
  let Legal = 0;
  if (s.auditActive)                             Legal++;
  if (s.taxBillAmount > 0 && now >= s.taxDueAt)  Legal++;
  if (s.suspicionPoints >= 70)                   Legal++;
  Legal += s.legalNotifications.filter(n => !n.read).length;

  // ── Army: finished training/healing, returned marches & spies, new reports ─
  let Army = 0;
  for (const b of s.trainingQueue) if (b.completesAt <= now) Army++;
  for (const b of s.activeHealing) if (b.readyAt <= now) Army++;
  for (const m of s.spyMissions)   if (m.returnsAt <= now) Army++;
  if (s.activeMarch && s.activeMarch.returnsAt <= now) Army++;
  Army += s.battleReports.filter(r => !r.read).length;

  return { Dashboard, Empire, Portfolio, HQ, Crime, Army, Legal };
}

/** How often badges are re-evaluated. Nothing here needs sub-second accuracy. */
const POLL_MS = 6_000;

export function useTabBadges(): TabBadges {
  const [badges, setBadges] = useState<TabBadges>(EMPTY);

  useEffect(() => {
    let t: ReturnType<typeof setInterval> | null = null;

    const refresh = () => {
      const next = computeBadges(useGameStore.getState());
      const userId = useAuthStore.getState().user?.id;
      if (userId) {
        const inbox = useWorldInbox.getState();
        next.Army = worldUnreadCount(userId) + (inbox.userId === userId ? inbox.snapshot?.incoming.length ?? 0 : 0);
      }
      // Returning the previous object when nothing moved means React skips the
      // re-render entirely — which is the whole point of polling here.
      setBadges(prev => (sameBadges(prev, next) ? prev : next));
    };

    const start = () => {
      if (t) return;
      // Refresh FIRST, then start the clock. On resume every time-based badge
      // (`completesAt <= now`) may have come due while we were away, and waiting
      // out a poll would show a stale bar for the first two seconds back.
      refresh();
      t = setInterval(refresh, POLL_MS);
    };

    const stop = () => {
      if (!t) return;
      clearInterval(t);
      t = null;
    };

    start();

    /**
     * ⚠️ THE POLL MUST PAUSE WITH THE APP.
     *
     * `computeBadges` walks all 30 goals, the property catalog, both contract
     * boards and six queues. `useGameLoop` already stops on background — this
     * ran on regardless, so a backgrounded game spent 30 catalog walks a minute
     * recomputing counts for a tab bar nobody could see. `sameBadges` only ever
     * skipped the RENDER; the computation happened either way.
     */
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'active') start();
      else stop();
    });

    return () => {
      stop();
      sub.remove();
    };
  }, []);

  return badges;
}
