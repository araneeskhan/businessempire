import type { WorldReport } from './world';

export type ArmyReportGroup = 'battle' | 'activity';
/** Recruitment and facility work are service records, never battle results. */
export function armyReportGroup(report: Pick<WorldReport, 'kind'>): ArmyReportGroup {
  return ['train', 'heal', 'upgrade'].includes(report.kind) ? 'activity' : 'battle';
}
export function reportIsUnread(report: Pick<WorldReport, 'kind' | 'created_at'>, battleMark: string, activityMark = battleMark): boolean {
  return Date.parse(report.created_at) > (Date.parse(armyReportGroup(report) === 'activity' ? activityMark : battleMark) || 0);
}
