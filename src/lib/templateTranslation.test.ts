import { createTemplateMatcher } from '../i18n/templateTranslation';

it('matches dynamic UI copy without altering names, money or punctuation', () => {
  const match = createTemplateMatcher(['Bought {{v1}} for {{v2}}.', '{{v1}} remaining', 'Needs {{v1}} steel']);
  expect(match('Bought Central Plaza for $12.4M.')).toEqual({ key: 'Bought {{v1}} for {{v2}}.', values: { v1: 'Central Plaza', v2: '$12.4M' } });
  expect(match('2m 12s remaining')?.values.v1).toBe('2m 12s');
  expect(match('Needs 1,200 steel')?.values.v1).toBe('1,200');
});
it('escapes regular-expression characters and gives precise messages precedence', () => {
  const match = createTemplateMatcher(['Buy {{v1}}', 'Buy {{v1}} ({{v2}} left)', '+{{v1}} income/sec']);
  expect(match('Buy steel (10 left)')?.key).toBe('Buy {{v1}} ({{v2}} left)');
  expect(match('+1.25 income/sec')?.values.v1).toBe('1.25');
  expect(match('X1.25 income/sec')).toBeUndefined();
});
it('rejects catch-all counters, reserved option slots, mismatched repeated slots and unrelated names', () => {
  const match = createTemplateMatcher(['{{v1}} / {{v2}}', '{{v1}}', 'Hello {{lng}}', 'Level {{v1}} / Level {{v1}}']);
  expect(match('Anees')).toBeUndefined(); expect(match('12 / 34')).toBeUndefined();
  expect(match('Hello ar')).toBeUndefined(); expect(match('Level 2 / Level 3')).toBeUndefined();
  expect(match('Level 2 / Level 2')?.values.v1).toBe('2');
});
