import { raidBlockReason } from './worldRaidEligibility';
import type { WorldAccount, WorldEstate } from './world';

const account = { raids: true, shield_until: '', army_expansion_version: 7 } as WorldAccount;
const target = { raids: true, shield_until: '', power: 200 } as WorldEstate;
const now = Date.parse('2026-01-01T00:00:00Z');

test('allows weaker armies to challenge stronger opponents on updated servers', () => {
  expect(raidBlockReason(account, target, 10, now)).toBeNull();
  expect(raidBlockReason(account, target, 401, now)).toMatch(/weaker/);
  expect(raidBlockReason({ ...account, army_expansion_version: 4 }, target, 10, now)).toMatch(/protection range/);
});

test('explains opt-in, alliance and shield restrictions', () => {
  expect(raidBlockReason({ ...account, raids: false }, target, 100, now)).toMatch(/Enable/);
  expect(raidBlockReason(account, { ...target, raids: false }, 100, now)).toMatch(/not enabled/);
  expect(raidBlockReason(account, { ...target, ally: true }, 100, now)).toMatch(/alliance/);
  expect(raidBlockReason({ ...account, shield_until: '2026-01-02T00:00:00Z' }, target, 100, now)).toMatch(/Your peace shield/);
  expect(raidBlockReason(account, { ...target, shield_until: '2026-01-02T00:00:00Z' }, 100, now)).toMatch(/player has an active/);
});

test('explains target restrictions before suggesting that the player enable raids', () => {
  const protectedAccount = { ...account, raids: false };
  expect(raidBlockReason(protectedAccount, { ...target, raids: false }, 100, now)).toMatch(/not enabled/);
  expect(raidBlockReason(protectedAccount, { ...target, shield_until: '2026-01-02T00:00:00Z' }, 100, now)).toMatch(/active peace shield/);
  expect(raidBlockReason(protectedAccount, target, 401, now)).toMatch(/weaker/);
});
