import type { TroopClassId } from './troops';

export type TrainingDoctrine = 'balanced' | 'raid' | 'hold' | 'recon';

const TARGET_SHARE: Record<TrainingDoctrine, Record<TroopClassId, number>> = {
  balanced: { infantry: .24, ranged: .22, raider: .19, guard: .15, heavy: .12, air: .08, spy: 0 },
  raid:     { infantry: .15, ranged: .20, raider: .32, guard: .05, heavy: .18, air: .10, spy: 0 },
  hold:     { infantry: .23, ranged: .24, raider: .10, guard: .27, heavy: .12, air: .04, spy: 0 },
  recon:    { infantry: .10, ranged: .10, raider: .18, guard: .06, heavy: .05, air: .01, spy: .50 },
};

export const TRAINING_DOCTRINES: { key: TrainingDoctrine; label: string; purpose: string }[] = [
  { key: 'balanced', label: 'Balanced', purpose: 'Round out the force for varied opponents.' },
  { key: 'raid', label: 'Raid', purpose: 'Favor mobile troops and offensive pressure.' },
  { key: 'hold', label: 'Hold', purpose: 'Strengthen the home garrison and defensive line.' },
  { key: 'recon', label: 'Recon', purpose: 'Build the operatives needed to scout targets.' },
];

export function recommendTraining(
  troops: Record<TroopClassId, number>,
  unlocked: readonly TroopClassId[],
  doctrine: TrainingDoctrine,
  batchSize: number,
): { classId: TroopClassId; deficit: number } | null {
  const available = unlocked.filter(id => TARGET_SHARE[doctrine][id] > 0);
  if (available.length === 0) return null;
  const rosterSize = Object.values(troops).reduce((sum, n) => sum + Math.max(0, n || 0), 0);
  const targetSize = rosterSize + Math.max(1, batchSize);
  const ranked = available.map(classId => ({
    classId,
    deficit: targetSize * TARGET_SHARE[doctrine][classId] - Math.max(0, troops[classId] || 0),
  })).sort((a, b) => b.deficit - a.deficit);
  return ranked[0];
}
