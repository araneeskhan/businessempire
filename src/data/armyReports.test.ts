import { armyReportGroup, latestArmyReportTime, reportIsUnread } from './armyReports';
import type { WorldReport } from './world';

it.each<WorldReport['kind']>(['train','heal','upgrade','transport','expedition'])('keeps %s out of battle reports',kind=>{
  expect(armyReportGroup({kind})).toBe('activity');
});

it('advances the read marker through the newest visible report in the selected archive', () => {
  const battleTime = '2026-10-25T12:00:00Z';
  const later = '2026-10-25T12:05:00Z';
  const reports = [
    { kind: 'expedition', created_at: later } as WorldReport,
    { kind: 'raid', created_at: battleTime } as WorldReport,
  ];
  expect(latestArmyReportTime(reports, 'battle')).toBe(battleTime);
  expect(latestArmyReportTime(reports, 'activity')).toBe(later);
  expect(latestArmyReportTime(reports.slice(0, 1), 'battle')).toBe('');
  expect(reportIsUnread({ kind: 'raid', created_at: '2026-10-25T12:04:00Z' }, battleTime, later)).toBe(true);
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
