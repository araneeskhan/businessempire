import { MAIN_TABS, ROUTE_TAB, mainTabDef, mainTabForRoute } from './mainTabs';

describe('the one bottom bar', () => {
  it('has exactly five tabs in the agreed order', () => {
    expect(MAIN_TABS.map(t => t.label)).toEqual(['Home', 'Business', 'Army', 'Alliance', 'Underworld']);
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
    expect(mainTabForRoute('Portfolio')).toBe('home');
    expect(mainTabForRoute('Legal')).toBe('underworld');
    expect(mainTabForRoute('Unknown')).toBe('home');
  });
  it('gates Army and Underworld on the HQ, Alliance on sign-in', () => {
    expect(mainTabDef('army').feature).toBe('army');
    expect(mainTabDef('underworld').feature).toBe('crime');
    expect(mainTabDef('alliance').signedIn).toBe(true);
    expect(mainTabDef('home').feature).toBeUndefined();
  });
});
