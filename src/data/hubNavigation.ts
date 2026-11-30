export interface HubPlace {
  id: string;
  title: string;
  description: string;
  value?: string;
  label?: string;
  attention?: number;
  /** What the attention is about, already translated; the shortcut prints it instead of a bare "Needs attention". */
  attentionText?: string;
  working?: boolean;
  finishAt?: number;
  group?: string;
}

export type HubUtilityIcon = 'history' | 'report' | 'chart' | 'ledger' | 'target' | 'calendar' | 'strategy' | 'people' | 'trophy' | 'crown' | 'bell' | 'gift' | 'map' | 'inventory' | 'mining' | 'general';
const UTILITIES: Readonly<Record<string, HubUtilityIcon>> = {
  'Empire:history': 'history',
  'Portfolio:stats': 'chart', 'Portfolio:ledger': 'ledger', 'Portfolio:chronicle': 'history',
  'HQ:economy': 'chart', 'HQ:legacy': 'crown',
  'Army:reports': 'report', 'Army:activity': 'history', 'Army:gate': 'map',
  'Army:inventory': 'inventory', 'Army:mines': 'mining','Army:generals':'general',
  'Legal:alerts': 'bell',
  'City:people': 'people', 'City:legacy': 'ledger',
  'Square:chronicle': 'history', 'Square:noticeboard': 'bell', 'Square:rewards': 'gift',
};
/** Shared by geometry and labels so informational screens never get a fake building. */
export function hubUtility(scope: string, id: string): HubUtilityIcon | undefined {
  return UTILITIES[`${scope}:${id}`];
}

const hasAttention = (place: HubPlace) => Number.isFinite(place.attention) && (place.attention ?? 0) > 0;

/** Presentation only: priority is a real alert, never a claim of affordability or profit. */
export function hubShortcut(places: readonly HubPlace[], preferredId?: string): HubPlace | undefined {
  return places.find(hasAttention) ?? places.find(place => place.id === preferredId) ?? places[0];
}

export function hubPlaceStatus(place: HubPlace, now: number): 'Needs attention' | 'Ready now' | 'In progress' | null {
  if (hasAttention(place)) return 'Needs attention';
  if (Number.isFinite(place.finishAt) && (place.finishAt ?? 0) > 0) return place.finishAt! <= now ? 'Ready now' : 'In progress';
  return place.working ? 'In progress' : null;
}

export function filterHubPlaces(places: readonly HubPlace[], query: string, translate: (text: string) => string) {
  const needle = query.trim().toLocaleLowerCase();
  return needle ? places.filter(place => [place.title, place.description, place.group ?? '']
    .some(text => translate(text).toLocaleLowerCase().includes(needle))) : [...places];
}
