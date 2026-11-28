import { emptyWorldArmy, worldArmyCount, type WorldAccount, type WorldEstate } from '../../data/world';
import { affordableMarchSuggestion, formationUnitLimit, marchFormationIssue, missionQuote } from '../../data/worldMilitary';
import { suggestedRaidArmy } from '../../data/worldGenerals';
import { reserveIssue } from '../../data/worldTactics';

const estate = { x: 55, y: 47 } as WorldEstate;
const account = {
  x: 48, y: 48, credits: 58, supplies: 10, weapons_level: 0, logistics_level: 0, campaign_version: 2,
  troops: { infantry: 25, armor: 15, artillery: 14, spy: 4, raider: 30 }, defense_reserve: { ...emptyWorldArmy(), infantry: 12 },
} as WorldAccount;

it('suggests an affordable combat march without moving reserved troops', () => {
  const initial = suggestedRaidArmy(account);
  const army = affordableMarchSuggestion(account, estate, initial, 'raid', 'balanced');
  const quote = missionQuote(account, estate, army, 'raid', 'balanced');
  expect(worldArmyCount(army)).toBeGreaterThan(0);
  expect(worldArmyCount(army)).toBeLessThan(worldArmyCount(initial));
  expect(quote.credits).toBeLessThanOrEqual(account.credits);
  expect(quote.supplies).toBeLessThanOrEqual(account.supplies);
  expect(reserveIssue(account, army)).toBeNull();
  expect(marchFormationIssue(account, army, 'raid')).toBeNull();
});

it('keeps the minimum visible when the player cannot afford a single scout', () => {
  const poor = { ...account, supplies: 0 };
  const army = affordableMarchSuggestion(poor, estate, { ...emptyWorldArmy(), spy: 3 }, 'spy', 'balanced');
  expect(army.spy).toBe(1);
  expect(missionQuote(poor, estate, army, 'spy', 'balanced').supplies).toBeGreaterThan(0);
});

it('keeps an affordable choice and preserves a zero roster', () => {
  const initial = { ...emptyWorldArmy(), spy: 1 };
  expect(affordableMarchSuggestion(account, estate, initial, 'spy', 'balanced')).toBe(initial);
  expect(affordableMarchSuggestion(account, estate, emptyWorldArmy(), 'raid', 'balanced')).toEqual(emptyWorldArmy());
});


it('caps a formation edit by unreserved troops and the slots left by other troop types', () => {
  const available = { ...emptyWorldArmy(), infantry: 400, armor: 30 };
  expect(formationUnitLimit({ ...emptyWorldArmy(), infantry: 210, armor: 22 }, available, 'infantry', 250)).toBe(228);
  expect(formationUnitLimit({ ...emptyWorldArmy(), infantry: 210, armor: 22 }, available, 'armor', 250)).toBe(30);
  expect(formationUnitLimit({ ...emptyWorldArmy(), infantry: 255 }, available, 'armor', 250)).toBe(0);
});

it('keeps scout supply costs and retains raid mobilization credits under the new travel rules', () => {
  const army = { ...emptyWorldArmy(), infantry: 3 };
  expect(missionQuote(account, estate, army, 'raid', 'balanced', true)).toMatchObject({ credits: 21, supplies: 0 });
  expect(missionQuote(account, estate, army, 'duel', 'balanced', true).supplies).toBe(0);
  expect(missionQuote(account, estate, { ...emptyWorldArmy(), spy: 2 }, 'spy', 'balanced', true).supplies).toBeGreaterThan(0);
});
