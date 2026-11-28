import { TOWN_BUILDINGS, townDestinationRoute, townSceneWidth, townTutorialDestination } from './town';

it('opens business places directly and retains direct access to major districts', () => {
  expect(townDestinationRoute('Empire')).toEqual({ tab: 'Empire', focus: 'properties' });
  expect(townDestinationRoute('Industry')).toEqual({ tab: 'Empire', focus: 'industry' });
  expect(townDestinationRoute('Transport')).toEqual({ tab: 'Empire', focus: 'transport' });
  expect(townDestinationRoute('Markets')).toEqual({ tab: 'Empire', focus: 'stocks' });
  for (const district of ['Army', 'Crime', 'Legal'] as const) expect(townDestinationRoute(district)).toEqual({ tab: district });
});

it('keeps every existing hub plus the full overview reachable through a distinct landmark', () => {
  expect(TOWN_BUILDINGS.map(b => b.destination).sort()).toEqual(['Army','Crime','Empire','HQ','Industry','Legal','Markets','Overview','Portfolio','Transport']);
  expect(new Set(TOWN_BUILDINGS.map(b => b.destination)).size).toBe(10);
});

it.each([280, 320, 430, 768, 1440])('keeps uncropped building hit areas in bounds and separate at width %i', available => {
  const width = townSceneWidth(available);
  expect(width).toBeLessThanOrEqual(available);
  for (const a of TOWN_BUILDINGS) {
    expect(width * a.width).toBeGreaterThanOrEqual(44);
    expect(width * 1.5 * a.height).toBeGreaterThanOrEqual(44);
    expect(a.x - a.width / 2).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width / 2).toBeLessThanOrEqual(1);
    expect(a.y - a.height / 2).toBeGreaterThanOrEqual(0);
    expect(a.y + a.height / 2).toBeLessThanOrEqual(1);
    for (const b of TOWN_BUILDINGS.filter(b => b !== a)) {
      expect(Math.abs(a.x - b.x) >= (a.width + b.width) / 2 || Math.abs(a.y - b.y) >= (a.height + b.height) / 2).toBe(true);
    }
  }
});

it('retains the tutorial destination sequence after removing the visible tab strip', () => {
  expect([1,5,7,9].map(step => townTutorialDestination(step)?.destination)).toEqual(['Empire','Portfolio','HQ','Crime']);
  expect(townTutorialDestination(10)).toBeUndefined();
});
