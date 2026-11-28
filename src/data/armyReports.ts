import type { WorldReport } from './world';

export type ArmyReportGroup = 'battle' | 'activity';
/** Recruitment, logistics and facility work are service records. */
export function armyReportGroup(report: Pick<WorldReport, 'kind'>): ArmyReportGroup {
  return ['train', 'heal', 'upgrade', 'transport', 'expedition'].includes(report.kind) ? 'activity' : 'battle';
}
export function latestArmyReportTime(reports: readonly WorldReport[], group: ArmyReportGroup): string {
  let latest = '';
  let time = -Infinity;
  for (const report of reports) {
    if (armyReportGroup(report) !== group) continue;
    const created = Date.parse(report.created_at);
    if (created > time) { latest = report.created_at; time = created; }
  }
  return latest;
}
export function reportIsUnread(report: Pick<WorldReport, 'kind' | 'created_at'>, battleMark: string, activityMark = battleMark): boolean {
  return Date.parse(report.created_at) > (Date.parse(armyReportGroup(report) === 'activity' ? activityMark : battleMark) || 0);
}
