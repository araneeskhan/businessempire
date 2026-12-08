import type { NotifDef, NotifFocus } from '../data/notifications';

export type ArmyCommandTab = 'map' | 'forces' | 'reports' | 'activity' | 'operations' | 'alliance';
export type ArmyCommandSection = 'command' | 'training' | 'development' | 'medical' | 'treasury' | 'inventory' | 'mines' | 'generals';
export interface ArmyDestination { tab: ArmyCommandTab; section: ArmyCommandSection; }
export const ARMY_HOME: ArmyDestination = { tab: 'forces', section: 'command' };

const OFFLINE_SECTIONS = { offline_barracks: 'barracks', offline_hospital: 'hospital',
  offline_reports: 'reports', offline_heroes: 'heroes' } as const;
export function offlineArmySection(focus: NotifFocus): NotifFocus | undefined {
  return OFFLINE_SECTIONS[focus as keyof typeof OFFLINE_SECTIONS];
}
/** Kept for callers; home-army rows are already dropped in `selectNotifications`. */
export function scopeArmyNotifications(rows: NotifDef[], _verified: boolean): NotifDef[] {
  return rows;
}

export function armyDestination(focus: NotifFocus): ArmyDestination {
  switch (focus) {
    // One army (Dec 2026): the old home-army destinations land on the World army.
    // Camps, warlords and wilds are World-map sites now.
    case 'world_map': case 'campaigns': case 'skirmishes': case 'wilds': return { ...ARMY_HOME, tab: 'map' };
    case 'offline_reports': return { ...ARMY_HOME, tab: 'reports' };
    case 'offline_barracks': return { ...ARMY_HOME, section: 'training' };
    case 'offline_hospital': return { ...ARMY_HOME, section: 'medical' };
    case 'heroes': case 'offline_heroes': return { ...ARMY_HOME, section: 'generals' };
    case 'world_reports': case 'reports': return { ...ARMY_HOME, tab: 'reports' };
    case 'world_activity_reports': return { ...ARMY_HOME, tab: 'activity' };
    case 'world_operations': return { ...ARMY_HOME, tab: 'operations' };
    case 'world_alliance': return { ...ARMY_HOME, tab: 'alliance' };
    case 'world_training': case 'barracks': return { ...ARMY_HOME, section: 'training' };
    case 'world_medical': case 'hospital': return { ...ARMY_HOME, section: 'medical' };
    case 'world_development': case 'research': return { ...ARMY_HOME, section: 'development' };
    case 'world_treasury': return { ...ARMY_HOME, section: 'treasury' };
    case 'world_inventory': return { ...ARMY_HOME, section: 'inventory' };
    case 'world_mines': return { ...ARMY_HOME, section: 'mines' };
    case 'world_generals': return { ...ARMY_HOME, section: 'generals' };
    default: return ARMY_HOME;
  }
}
export function armyFocus(tab: ArmyCommandTab, section: ArmyCommandSection = 'command'): NotifFocus {
  if (tab === 'map') return 'world_map';
  if (tab === 'reports') return 'world_reports';
  if (tab === 'activity') return 'world_activity_reports';
  if (tab === 'operations') return 'world_operations';
  if (tab === 'alliance') return 'world_alliance';
  return ({ command: 'world_command', training: 'world_training', development: 'world_development',
    medical: 'world_medical', treasury: 'world_treasury', inventory: 'world_inventory', mines: 'world_mines', generals:'world_generals' } as const)[section];
}
