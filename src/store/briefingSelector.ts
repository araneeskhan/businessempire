import type { GameState } from './types';
import { selectNotifications } from './notificationSelector';
import { visibleNotifications, type NotifDef } from '../data/notifications';
import { getClaimableGoals } from '../data/goals';
import { goalProgressState } from './goalSelector';
import { selectAnalystBoard } from './analystSelector';
import type { NotifTab, NotifFocus } from '../data/notifications';
import type { GlyphName } from '../components/ui3d';

export interface BriefingItem {
  id: string;
  title: string;
  subtitle: string;
  glyph: GlyphName;
  material: 'red' | 'orange' | 'green' | 'blue' | 'purple' | 'slate';
  tab: string; // NotifTab or specific screen
  focus?: NotifFocus | string;
}

export function selectBriefingItems(s: GameState, now = Date.now()): BriefingItem[] {
  const items: BriefingItem[] = [];

  // 1. Most time-sensitive / severe notification
  const allNotifs = selectNotifications(s, now);
  const visibleNotifs = visibleNotifications(allNotifs, s.notifSnoozes, now);
  if (visibleNotifs.length > 0) {
    const topNotif = visibleNotifs[0]; // Already sorted by severity
    items.push({
      id: 'notif_' + topNotif.id,
      title: topNotif.title,
      subtitle: topNotif.body,
      glyph: topNotif.glyph as GlyphName,
      material: topNotif.severity === 'critical' ? 'red' : topNotif.severity === 'warn' ? 'orange' : 'slate',
      tab: topNotif.tab,
      focus: topNotif.focus,
    });
  }

  // 2. At-risk contract (if any)
  const atRiskContract = s.contractBoard?.find?.(c => c.poachedAt && c.poachedAt > now);
  if (atRiskContract) {
    const poacher = atRiskContract.poachedByRivalId ? atRiskContract.poachedByRivalId.toUpperCase() : 'RIVAL';
    items.push({
      id: 'contract_' + atRiskContract.id,
      title: 'Contract At Risk',
      subtitle: 'Poaching attempt by ' + poacher,
      glyph: 'warning',
      material: 'red',
      tab: 'Empire',
      focus: 'contracts',
    });
  }

  // 3. Top claimable goal
  const goalState = goalProgressState(s);
  const claimable = getClaimableGoals(s.claimedGoalIds || [], goalState);
  if (claimable.length > 0) {
    const topGoal = claimable[0];
    items.push({
      id: 'goal_' + topGoal.id,
      title: 'Goal Completed',
      subtitle: topGoal.title,
      glyph: 'star',
      material: 'green',
      tab: 'Portfolio',
      focus: 'goals',
    });
  }

  // 4. Top Analyst pick (if we have space)
  if (items.length < 3) {
    const analystBoard = selectAnalystBoard(s);
    if (analystBoard?.featured?.length > 0) {
      const topPick = analystBoard.featured[0];
      let tab = 'Empire';
      let focus = 'properties';
      if (topPick.category === 'fleet' || topPick.category === 'fleetUpgrade') focus = 'transport';
      if (topPick.category === 'advisor') { tab = 'HQ'; focus = 'advisors'; }
      
      items.push({
        id: 'analyst_' + topPick.id,
        title: 'Analyst Recommendation',
        subtitle: topPick.label,
        glyph: 'trending',
        material: 'blue',
        tab,
        focus,
      });
    }
  }

  return items.slice(0, 3);
}
