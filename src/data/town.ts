import type { CoachmarkKey } from '../context/CoachmarkContext';

export type TownRoute = 'Empire' | 'Portfolio' | 'HQ' | 'Crime' | 'Army' | 'Legal';
export type TownDestination = TownRoute | 'Overview';
export const TOWN_PURPOSES: Record<TownDestination, string> = {
  Empire: 'Income & assets', HQ: 'Research & upgrades', Portfolio: 'Goals & rewards',
  Crime: 'Jobs & crew', Legal: 'Taxes & protection', Army: 'Troops & defense', Overview: 'City & activities',
};
export interface TownBuilding {
  destination: TownDestination;
  label: string;
  detail: string;
  glyph: 'property' | 'portfolio' | 'hq' | 'crime' | 'army' | 'legal' | 'home';
  color: string;
  // Physical coordinates in the uncropped 1024 x 1536 illustration, never mirrored for RTL.
  x: number; y: number; width: number; height: number;
  coachmark?: CoachmarkKey;
}

export const TOWN_BUILDINGS: readonly TownBuilding[] = [
  { destination: 'HQ', label: 'HQ', detail: 'Research', glyph: 'hq', color: '#376CA9', x: .50, y: .17, width: .24, height: .18, coachmark: 'hq-tab' },
  { destination: 'Empire', label: 'Empire', detail: 'Properties', glyph: 'property', color: '#246F9D', x: .22, y: .31, width: .31, height: .17, coachmark: 'empire-tab' },
  { destination: 'Portfolio', label: 'Portfolio', detail: 'Goals', glyph: 'portfolio', color: '#187E72', x: .79, y: .31, width: .32, height: .17, coachmark: 'portfolio-tab' },
  { destination: 'Overview', label: 'Town square', detail: 'Overview', glyph: 'home', color: '#A15E21', x: .50, y: .45, width: .24, height: .16 },
  { destination: 'Crime', label: 'Crime', detail: 'Jobs', glyph: 'crime', color: '#86528E', x: .21, y: .59, width: .31, height: .16, coachmark: 'crime-tab' },
  { destination: 'Legal', label: 'Legal', detail: 'Taxes', glyph: 'legal', color: '#217E68', x: .81, y: .59, width: .31, height: .16 },
  { destination: 'Army', label: 'Army', detail: 'Troops', glyph: 'army', color: '#A74F40', x: .50, y: .75, width: .25, height: .18 },
];

export function townTutorialDestination(step: number): TownBuilding | undefined {
  const key = ({ 1: 'empire-tab', 5: 'portfolio-tab', 7: 'hq-tab', 9: 'crime-tab' } as Record<number, CoachmarkKey>)[step];
  return key ? TOWN_BUILDINGS.find(building => building.coachmark === key) : undefined;
}

export function townSceneWidth(available: number): number {
  return Math.min(720, Math.max(0, available));
}
