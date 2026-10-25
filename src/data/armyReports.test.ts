import { armyReportGroup, reportIsUnread } from './armyReports';
import type { WorldReport } from './world';

it.each<WorldReport['kind']>(['train','heal','upgrade'])('keeps %s out of battle reports',kind=>{
  expect(armyReportGroup({kind})).toBe('activity');
});
it.each<WorldReport['kind']>(['raid','duel','spy','objective'])('keeps %s in battle reports',kind=>{
  expect(armyReportGroup({kind})).toBe('battle');
});
it('uses only the matching archive marker, including reports created at the same time',()=>{
  const created_at='2026-10-25T12:00:00Z';
  expect(reportIsUnread({kind:'raid',created_at},created_at,'')).toBe(false);
  expect(reportIsUnread({kind:'train',created_at},created_at,'')).toBe(true);
  expect(reportIsUnread({kind:'train',created_at},'',created_at)).toBe(false);
  expect(reportIsUnread({kind:'raid',created_at},'',created_at)).toBe(true);
});
