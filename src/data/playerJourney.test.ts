import { defaultsToGuided, journeyProgress, nextJourneyStep, nextTutorialStep, tutorialStepAvailable, type JourneyState } from './playerJourney';
import { getPropertyBaseNetPerSecond, PROPERTY_CATALOG, xpForLevel, type OwnedProperty } from './properties';
import { D } from '../lib/num';

const own = (patch: Partial<OwnedProperty> = {}): OwnedProperty => ({ id: 'apartment', count: 1,
  upgradeLevel: 0, hasManager: false, upgradeCost: 50, nextCost: 150, ...patch });
const fresh = (patch: Partial<JourneyState> = {}): JourneyState => ({ money: D(5000), xp: 0, prestigeCount: 0,
  ownedProperties: {}, ownedFleets: {}, facilities: {}, activeContracts: [], stockHoldings: {}, enterprises: [],
  pendingPropertyPurchases: {}, propertyUpgrades: {}, propertyRefurbishments: {}, ...patch });

it('does not resume the old advanced tutorial over the guided interface', () => {
  expect(tutorialStepAvailable(3, true)).toBe(true);
  expect(tutorialStepAvailable(4, true)).toBe(false);
  expect(tutorialStepAvailable(4, false)).toBe(true);
  expect(tutorialStepAvailable(9, false)).toBe(true);
  expect(tutorialStepAvailable(0, false)).toBe(false);
  expect(tutorialStepAvailable(10, false)).toBe(true);
  expect(tutorialStepAvailable(10, true)).toBe(true);
  expect(tutorialStepAvailable(11, false)).toBe(false);
});

it('starts beginners in guided view without inventing earned progress', () => {
  const state = fresh();
  expect(defaultsToGuided(state)).toBe(true);
  expect(journeyProgress(state)).toEqual({ count: 0, bought: false, improved: false, expanded: false });
  expect(nextJourneyStep(state)).toMatchObject({ kind: 'buy', propertyId: 'apartment', cost: 100, affordable: true });
  expect(state.money.toNumber()).toBe(5000);
  expect(state.ownedProperties).toEqual({});
});

it.each([
  { xp: xpForLevel(5) }, { prestigeCount: 1 }, { ownedProperties: { apartment: own({ count: 5 }) } },
  { stockHoldings: { tech: 1 } }, { enterprises: ['apartment'] },
] as Partial<JourneyState>[])('preserves full access by default for established progress %j', patch => {
  expect(defaultsToGuided(fresh(patch))).toBe(false);
});

it('does not treat zero holdings or an empty property as established', () => {
  expect(defaultsToGuided(fresh({ stockHoldings: { tech: 0 }, ownedProperties: { apartment: own({ count: 0 }) } }))).toBe(true);
});

it('recommends an affordable first upgrade using the real income formula', () => {
  const owned = own({ count: 2, condition: 50, hasManager: true, carePolicy: 'preventive' });
  const state = fresh({ ownedProperties: { apartment: owned }, enterprises: ['apartment'] });
  const step = nextJourneyStep(state, 0, 0.2);
  const def = PROPERTY_CATALOG[0];
  expect(step).toMatchObject({ kind: 'upgrade', cost: 40, affordable: true });
  expect(step.incomeGain).toBeCloseTo(getPropertyBaseNetPerSecond(def, { ...owned, upgradeLevel: 1 }, true)
    - getPropertyBaseNetPerSecond(def, owned, true));
});

it('offers saving or another business rather than a dead-end unaffordable upgrade', () => {
  const state = fresh({ money: D(80), ownedProperties: { apartment: own({ upgradeCost: 500 }) } });
  expect(nextJourneyStep(state)).toMatchObject({ kind: 'buy', cost: 150, affordable: false });
});

it('keeps an unfinished upgrade goal visible after the expansion goal', () => {
  expect(nextJourneyStep(fresh({ money: D(0), ownedProperties: { apartment: own({ count: 3 }) } })))
    .toMatchObject({ kind: 'upgrade', affordable: false });
});

it('finishes the starter journey from holdings, without resetting or awarding money', () => {
  const state = fresh({ ownedProperties: { apartment: own({ count: 3, upgradeLevel: 1 }) } });
  expect(nextJourneyStep(state).kind).toBe('expand');
  expect(state.money.toNumber()).toBe(5000);
});

it.each(['pendingPropertyPurchases', 'propertyUpgrades', 'propertyRefurbishments'] as const)(
  'directs the player to current work instead of suggesting conflicting spending: %s', key => {
    const state = fresh({ [key]: { apartment: { propertyId: 'apartment', cost: 100, startedAt: 1000, completesAt: 2000 } } } as Partial<JourneyState>);
    expect(nextJourneyStep(state)).toMatchObject({ kind: 'waiting', propertyId: 'apartment', cost: 0 });
  });

it('guides players to the earliest finishing property job and identifies its work', () => {
  const state = fresh({
    pendingPropertyPurchases: { apartment: { propertyId: 'apartment', completesAt: 3000 } },
    propertyUpgrades: { office: { propertyId: 'office', completesAt: 2000 } },
    propertyRefurbishments: { mall: { propertyId: 'mall', completesAt: 1000 } },
  } as unknown as Partial<JourneyState>);
  expect(nextJourneyStep(state)).toMatchObject({ kind: 'waiting', propertyId: 'mall', workKind: 'refurbishment' });
});

it('applies purchase discounts to the quote and its affordability', () => {
  expect(nextJourneyStep(fresh({ money: D(80) }), 0.25)).toMatchObject({ cost: 75, affordable: true });
});

it('does not recommend a purchase whose marginal income is negative after upkeep changes', () => {
  const state = fresh({ ownedProperties: { apartment: own({ count: 200, upgradeLevel: 100, nextCost: 1 }) } });
  expect(nextJourneyStep(state).incomeGain).toBeGreaterThanOrEqual(0);
});

it('makes skip end the tutorial and limits the guided tour to three steps', () => {
  expect(nextTutorialStep(1, true)).toBe(2);
  expect(nextTutorialStep(2, true)).toBe(2);
  expect(nextTutorialStep(2, false, true)).toBe(11);
  expect(nextTutorialStep(3, true)).toBe(10); // guided tour ends on the Boss's Order step
  expect(nextTutorialStep(1, false, true)).toBe(11);
  expect(nextTutorialStep(1, true, true)).toBe(11);
  expect(nextTutorialStep(3, false)).toBe(4);
  expect(nextTutorialStep(9, false)).toBe(10);
  expect(nextTutorialStep(10, true)).toBe(11);
  expect(nextTutorialStep(10, false)).toBe(11);
  expect(nextTutorialStep(11, false)).toBe(11);
});

test('the full tour skips the Crime preview while the Empire HQ keeps Crime locked', () => {
  expect(nextTutorialStep(8, false, false, true)).toBe(9);
  expect(nextTutorialStep(8, false, false, false)).toBe(10);
  expect(nextTutorialStep(7, false, false, false)).toBe(8);
});
