import { ARMY_HOME, armyDestination, armyFocus, offlineArmySection, scopeArmyNotifications,
  type ArmyCommandSection, type ArmyCommandTab } from './armyNavigation';
import type { NotifDef } from '../data/notifications';

describe('canonical Army destinations', () => {
  it.each<ArmyCommandSection>(['command', 'training', 'development', 'medical', 'treasury','inventory','mines','generals'])('round trips the %s section', section => {
    expect(armyDestination(armyFocus('forces', section))).toEqual({ tab: 'forces', section });
  });
  it.each<ArmyCommandTab>(['map', 'reports', 'activity', 'operations', 'alliance'])('round trips the %s tab', tab => {
    expect(armyDestination(armyFocus(tab))).toEqual({ ...ARMY_HOME, tab });
  });
  it('maps old entry points to the verified console', () => {
    expect(armyDestination('barracks').section).toBe('training');
    expect(armyDestination('hospital').section).toBe('medical');
    expect(armyDestination('reports').tab).toBe('reports');
    expect(armyDestination('war')).toEqual(ARMY_HOME);
  });
  const rows: NotifDef[] = [
    { id: 'battle_reports', severity: 'info', glyph: 'ledger', tab: 'Army', focus: 'reports', title: 'New reports', body: 'Open reports' },
    { id: 'world', severity: 'info', glyph: 'army', tab: 'Army', focus: 'world_training', title: 'Training', body: 'Verified' },
    { id: 'tax', severity: 'warn', glyph: 'legal', tab: 'Legal', title: 'Tax due', body: 'Pay tax' },
  ];
  it('preserves offline notifications for guests', () => {
    expect(scopeArmyNotifications(rows, false)).toBe(rows);
  });
  it('leaves every row alone now that there is one online army', () => {
    expect(scopeArmyNotifications(rows, true)).toBe(rows);
  });
  it('sends old home-army destinations to the World army', () => {
    expect(armyDestination('campaigns').tab).toBe('map');
    expect(armyDestination('wilds').tab).toBe('map');
    expect(armyDestination('heroes').section).toBe('generals');
    expect(armyDestination('offline_reports').tab).toBe('reports');
  });
  it('does not mistake verified destinations for offline ones', () => {
    expect(offlineArmySection('world_reports')).toBeUndefined();
    expect(offlineArmySection('offline_barracks')).toBe('barracks');
    expect(offlineArmySection('offline_hospital')).toBe('hospital');
    expect(offlineArmySection('offline_heroes')).toBe('heroes');
  });
});
