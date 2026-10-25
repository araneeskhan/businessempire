import { filterHubPlaces, hubPlaceStatus, hubShortcut, hubUtility, type HubPlace } from './hubNavigation';
import { HUB_NAVIGATION_TRANSLATIONS } from '../i18n/hubNavigationCatalog';

const places: HubPlace[] = [
  { id: 'barracks', title: 'Barracks', description: 'Recruit troops', value: '2/3', label: 'Queues' },
  { id: 'hospital', title: 'Field Hospital', description: 'Treat wounded', attention: 4 },
  { id: 'research', title: 'Research', description: 'Research & upgrades', working: true, finishAt: 2000 },
];

it('uses appropriate utility icons without replacing physical businesses or military facilities', () => {
  expect(hubUtility('Empire', 'history')).toBe('history');
  expect(hubUtility('Army', 'reports')).toBe('report'); expect(hubUtility('Army', 'gate')).toBe('map');
  expect(hubUtility('Army', 'activity')).toBe('history');
  expect(hubUtility('Legal', 'alerts')).toBe('bell'); expect(hubUtility('HQ', 'economy')).toBe('chart');
  for (const id of ['stats', 'ledger', 'chronicle']) expect(hubUtility('Portfolio', id)).toBeDefined();
  for (const id of ['goals', 'challenges', 'strategy', 'rivals', 'achievements']) expect(hubUtility('Portfolio', id)).toBeUndefined();
  for (const id of ['properties', 'industry', 'transport', 'stocks']) expect(hubUtility('Empire', id)).toBeUndefined();
  for (const id of ['barracks', 'hospital', 'command', 'research', 'walls']) expect(hubUtility('Army', id)).toBeUndefined();
  expect(hubUtility('unknown', 'history')).toBeUndefined();
});

it('prioritizes real attention, then a preferred destination, without mutating input', () => {
  const snapshot = JSON.stringify(places);
  expect(hubShortcut(places, 'barracks')?.id).toBe('hospital');
  expect(hubShortcut(places.filter(place => !place.attention), 'research')?.id).toBe('research');
  expect(hubShortcut(places.slice(0, 1), 'missing')?.id).toBe('barracks');
  expect(hubShortcut([])).toBeUndefined();
  expect(JSON.stringify(places)).toBe(snapshot);
});
it.each([NaN, Infinity, -1, 0])('ignores invalid or empty attention %s', attention => {
  expect(hubShortcut([{ ...places[1], attention }, places[0]], 'barracks')?.id).toBe('barracks');
});
it('uses explicit timestamps and flags without inferring affordability or readiness from formatted values', () => {
  expect(hubPlaceStatus(places[1], 1000)).toBe('Needs attention');
  expect(hubPlaceStatus(places[2], 1000)).toBe('In progress');
  expect(hubPlaceStatus(places[2], 2000)).toBe('Ready now');
  expect(hubPlaceStatus(places[0], 1000)).toBeNull();
  expect(hubPlaceStatus({ ...places[0], finishAt: Infinity }, 1000)).toBeNull();
});
it('searches localized purpose and group labels, without hiding entries on a blank query', () => {
  const translate = (text: string) => text === 'Barracks' ? 'Caserne' : text;
  expect(filterHubPlaces(places, ' CASERNE ', translate).map(place => place.id)).toEqual(['barracks']);
  expect(filterHubPlaces(places, 'wounded', translate).map(place => place.id)).toEqual(['hospital']);
  expect(filterHubPlaces([{ ...places[0], group: 'Army' }], 'army', translate)).toHaveLength(1);
  expect(filterHubPlaces(places, '', translate)).toHaveLength(3);
  expect(filterHubPlaces(places, 'missing', translate)).toEqual([]);
});
it('includes all ten languages for every new navigation phrase', () => {
  for (const row of HUB_NAVIGATION_TRANSLATIONS) {
    expect(row).toHaveLength(10);
    expect(row.every(text => !!text.trim())).toBe(true);
  }
});
