import { WORLD_CAMPAIGN_UNITS, worldArmyCount, worldArmyPower, type WorldArmy, type WorldAccount, type WorldUnit } from './world';

export type ObjectiveKind = 'depot' | 'recon' | 'extraction' | 'escort' | 'sabotage';
// Matches the fixed objective titles in world_operations.sql; never player copy.
export const OBJECTIVE_TITLES: Record<ObjectiveKind, string> = {
  depot: 'Supply depot', recon: 'Signals reconnaissance', extraction: 'Civilian extraction',
  escort: 'Relief convoy escort', sabotage: 'Communications sabotage',
};
export const OBJECTIVE_RULES: Record<ObjectiveKind, { units: readonly WorldUnit[]; description: string; victoryLoss: number; defeatLoss: number }> = {
  depot: { units: ['infantry', 'armor', 'artillery'], description: 'Combat power with weapons research.', victoryLoss: 4, defeatLoss: 12 },
  extraction: { units: ['infantry', 'armor', 'artillery'], description: 'Secure an evacuation corridor with frontline power.', victoryLoss: 4, defeatLoss: 12 },
  recon: { units: ['spy'], description: 'Operatives contribute 3 support each. No combat casualties.', victoryLoss: 0, defeatLoss: 0 },
  escort: { units: ['infantry', 'armor', 'artillery'], description: 'Infantry 5, armor 10, artillery 2 support; logistics adds 5% per level. At least one infantry required.', victoryLoss: 2, defeatLoss: 10 },
  sabotage: { units: ['infantry', 'spy'], description: 'Operatives 8 and infantry 2 support. Both are required; weapons research does not apply.', victoryLoss: 6, defeatLoss: 16 },
};
export function objectiveUnitsFor(kind: ObjectiveKind, campaign = false): readonly WorldUnit[] {
  const units = OBJECTIVE_RULES[kind].units;
  return campaign && kind !== 'recon' && kind !== 'sabotage' ? [...units, ...WORLD_CAMPAIGN_UNITS] : units;
}
export function objectivePower(kind: ObjectiveKind, army: WorldArmy, account: WorldAccount) {
  if (kind === 'recon') return army.spy * 3;
  if (kind === 'escort') return Math.floor((army.infantry * 5 + army.armor * 10 + army.artillery * 2
    + (army.raider ?? 0) * 4 + (army.warden ?? 0) * 7) * (1 + account.logistics_level * 0.05));
  if (kind === 'sabotage') return army.spy * 8 + army.infantry * 2;
  return Math.floor(worldArmyPower(army) * (1 + account.weapons_level * 0.06));
}
export function objectiveFormationIssue(kind: ObjectiveKind, army: WorldArmy) {
  if (!worldArmyCount(army)) return 'Choose a formation';
  if (kind === 'escort' && !army.infantry) return 'Escort operations need Enforcers';
  if (kind === 'sabotage' && (!army.infantry || !army.spy)) return 'Sabotage needs Enforcers and Operatives';
  if ((Object.keys(army) as WorldUnit[]).some(unit => army[unit] && !objectiveUnitsFor(kind,true).includes(unit))) return 'This formation contains an unsupported unit';
  return null;
}
