import { WORLD_ALL_UNITS, worldArmyCount, type WorldArmy, type WorldReport, type WorldUnit } from './world';
import { WORLD_TERRAIN } from './worldTactics';

/** Read recorded losses by type. Older reports may omit a field entirely. */
export function battleLossBreakdown(report: WorldReport) {
  const read = (army: WorldArmy | undefined, unit: WorldUnit): number | null => {
    const value = army?.[unit];
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
  };
  return WORLD_ALL_UNITS.map(unit => {
    const casualties = read(report.army, unit), wounded = read(report.wounded, unit);
    const recordedLost = read(report.killed, unit);
    const lost = recordedLost ?? (casualties !== null && wounded !== null ? Math.max(0, casualties - wounded) : null);
    const returned = read(report.returned_army, unit);
    return { unit, wounded, lost, returned };
  }).filter(row => (row.wounded ?? 0) > 0 || (row.lost ?? 0) > 0 || (row.returned ?? 0) > 0);
}

export function intelFreshness(report: WorldReport, now: number) {
  const captured = Date.parse(report.captured_at ?? report.created_at), expires = Date.parse(report.expires_at ?? '');
  const age = Number.isFinite(captured) ? Math.max(0, Math.floor((now - captured) / 1000)) : null;
  const remaining = Number.isFinite(expires) ? Math.max(0, Math.floor((expires - now) / 1000)) : 0;
  const label = !remaining ? 'Expired' : age !== null && age <= 60 ? 'Fresh' : 'Aging';
  return { age, remaining, label, confidence: !remaining ? 'No current estimate' : label === 'Fresh' ? 'Recent observation; changes remain possible' : 'Lower confidence; garrison may have changed' };
}
export function battleDebrief(report: WorldReport) {
  if (!['raid', 'duel', 'objective'].includes(report.kind) || report.attack_power == null || report.defense_power == null) return null;
  const attack = report.attack_power, defense = report.defense_power;
  const ratio = attack / Math.max(1, defense), casualties = report.army ? worldArmyCount(report.army) : 0;
  const wounded = report.wounded ? worldArmyCount(report.wounded) : 0;
  const killed = report.killed ? worldArmyCount(report.killed) : Math.max(0, casualties - wounded);
  const summary = report.kind === 'objective'
    ? `Team support ${attack >= defense ? 'met' : 'fell below'} the ${defense} objective requirement.`
    : attack === defense ? `Rounded powers were level. Recorded result: ${report.outcome}${report.perspective ? ` for the ${report.perspective}` : ''}.`
      : `Recorded attack was ${ratio > 1 ? `${Math.round((ratio - 1) * 100)}% above` : `${Math.round((1 - ratio) * 100)}% below`} recorded defense.${report.perspective ? ` You were the ${report.perspective}.` : ''}`;
  const factors = [
    report.terrain ? `${WORLD_TERRAIN[report.terrain].name}: formation base power x${(report.terrain_attack ?? 1).toFixed(2)} attacking / x${(report.terrain_defense ?? 1).toFixed(2)} defending. Cover is included in the defense modifier.` : null,
    report.attack_base != null ? `Attacking formation: ${report.attack_base} base power, +${(report.attack_counter ?? 0).toFixed(1)} from unit counters.` : null,
    report.defense_base != null ? `Defending formation: ${report.defense_base} base power, +${(report.defense_counter ?? 0).toFixed(1)} from unit counters.` : null,
    report.attack_multiplier != null ? `Recorded attack modifier x${report.attack_multiplier.toFixed(2)}${report.stance ? ` with ${report.stance} stance` : ''}.` : null,
    report.defense_multiplier != null ? `Recorded defense modifier x${report.defense_multiplier.toFixed(2)}${report.defense_posture ? ` with ${report.defense_posture} posture` : ''}.` : null,
  ].filter((v): v is string => !!v);
  return { summary, factors, attack, defense, casualties, wounded, killed,
    returned: report.returned_army ? worldArmyCount(report.returned_army) : null,
    advice: report.kind === 'objective' ? 'Coordinate committed support before the enrollment window closes.'
      : (report.perspective === 'defender' ? (report.attack_counter ?? 0) > (report.defense_counter ?? 0) : (report.defense_counter ?? 0) > (report.attack_counter ?? 0)) ? 'Enemy counters contributed more power. Review the formation mix before redeploying.'
      : killed > wounded ? 'Permanent losses exceeded admissions. Review hospital capacity before another operation.'
      : 'Compare fresh intelligence, stance and available recovery capacity before the next deployment.' };
}
