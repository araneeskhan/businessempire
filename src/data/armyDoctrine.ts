import type { SideMods } from './combat';

export type AttackStance = 'balanced' | 'assault' | 'cautious';
export type DefensePosture = 'balanced' | 'fortified' | 'mobile';

export const ATTACK_STANCES: Record<AttackStance, {
  label: string; attack: number; defense: number; speed: number; travel: number;
}> = {
  balanced: { label: 'Balanced', attack: 1, defense: 1, speed: 1, travel: 1 },
  assault: { label: 'Assault', attack: 1.15, defense: 0.85, speed: 1, travel: 1 },
  cautious: { label: 'Cautious', attack: 0.9, defense: 1.2, speed: 1, travel: 1.2 },
};

export const DEFENSE_POSTURES: Record<DefensePosture, {
  label: string; attack: number; defense: number; speed: number;
}> = {
  balanced: { label: 'Balanced', attack: 1, defense: 1, speed: 1 },
  fortified: { label: 'Fortified', attack: 0.9, defense: 1.2, speed: 0.9 },
  mobile: { label: 'Mobile', attack: 1.1, defense: 0.9, speed: 1.15 },
};

function apply(mods: SideMods, rule: { attack: number; defense: number; speed: number }): SideMods {
  return { ...mods, attackMult: mods.attackMult * rule.attack,
    defenseMult: mods.defenseMult * rule.defense, speedMult: mods.speedMult * rule.speed };
}

export function attackStanceMods(mods: SideMods, stance: AttackStance): SideMods {
  return apply(mods, ATTACK_STANCES[stance]);
}

export function defensePostureMods(mods: SideMods, posture: DefensePosture): SideMods {
  return apply(mods, DEFENSE_POSTURES[posture]);
}

export function formatArmyModifier(multiplier: number): string {
  const percent = Math.round((multiplier - 1) * 100);
  return `${percent > 0 ? '+' : ''}${percent}%`;
}
