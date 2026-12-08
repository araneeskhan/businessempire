import { MAIN_TABS, ROUTE_TAB, mainTabDef, mainTabForRoute } from './mainTabs';

describe('the one bottom bar', () => {
  it('has exactly five tabs in the agreed order', () => {
    expect(MAIN_TABS.map(t => t.label)).toEqual(['City', 'Business', 'Army', 'Quests', 'Alliance']);
  });
  it('every existing screen belongs to one tab', () => {
    for (const route of ['Dashboard', 'Empire', 'Portfolio', 'HQ', 'Crime', 'Army', 'Legal', 'Alliance'])
      expect(ROUTE_TAB[route]).toBeDefined();
  });
  it('each tab opens a route that belongs to it', () => {
    for (const tab of MAIN_TABS) expect(mainTabForRoute(tab.route)).toBe(tab.id);
  });
  it('groups the spine and goals under Home, legal with crime', () => {
    expect(mainTabForRoute('HQ')).toBe('home');
    expect(mainTabForRoute('Portfolio')).toBe('quests');
    expect(mainTabForRoute('Legal')).toBe('home');
    expect(mainTabForRoute('Crime')).toBe('home');
    expect(mainTabForRoute('Unknown')).toBe('home');
  });
  it('gates Army and Underworld on the HQ, Alliance on sign-in', () => {
    expect(mainTabDef('army').feature).toBe('army');
    expect(mainTabDef('army').feature).toBe('army');
    expect(mainTabDef('alliance').signedIn).toBe(true);
    expect(mainTabDef('home').feature).toBeUndefined();
  });
});
