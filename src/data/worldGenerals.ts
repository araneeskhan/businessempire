import { HERO_BY_ID } from './heroes';
import { emptyWorldArmy, worldUnitsFor, worldUnitCount, type WorldAccount, type WorldArmy, type WorldSnapshot } from './world';
/**
 * One commander cast (Phase B): each World general IS one of the home heroes —
 * same name, same portrait (data/heroes.ts). Before this the three generals wore
 * three heroes' faces under three other names, and "Lina Vale" shared a surname
 * with the nemesis. Server ids (quartermaster / vanguard / pathfinder) and the
 * rank/XP progression are unchanged; merging the two progressions needs the
 * server (Phase C).
 */
export const GENERAL_HERO = { quartermaster: 'okafor', vanguard: 'twotime', pathfinder: 'ironmarta' } as const;
const heroName = (id: string) => HERO_BY_ID[id]?.name ?? id;
export const WORLD_GENERALS = {
  quartermaster: { hero: GENERAL_HERO.quartermaster, name: heroName(GENERAL_HERO.quartermaster), role: 'Quartermaster', portrait: GENERAL_HERO.quartermaster, material: 'teal', effect: 'Faster training', perRank: 5 },
  vanguard: { hero: GENERAL_HERO.vanguard, name: heroName(GENERAL_HERO.vanguard), role: 'Vanguard', portrait: GENERAL_HERO.vanguard, material: 'red', effect: 'Stronger attacks', perRank: 4 },
  pathfinder: { hero: GENERAL_HERO.pathfinder, name: heroName(GENERAL_HERO.pathfinder), role: 'Pathfinder', portrait: GENERAL_HERO.pathfinder, material: 'blue', effect: 'Faster marches and more expedition silver', perRank: 5 },
} as const;
/** The World general a home hero also serves as, if any. */
export function generalForHero(heroId: string): WorldGeneralId | null {
  const hit = (Object.keys(GENERAL_HERO) as WorldGeneralId[]).find(g => GENERAL_HERO[g] === heroId);
  return hit ?? null;
}
export type WorldGeneralId = keyof typeof WORLD_GENERALS;
export interface GeneralCommand { ranks: Partial<Record<WorldGeneralId, number>>; xp: Partial<Record<WorldGeneralId, number>>; active: WorldGeneralId | null; change_at: string | null; }
export type MissionGeneral = WorldGeneralId | null | undefined;
export function planMissionGeneral(account: WorldAccount, snapshot: Pick<WorldSnapshot, 'generals' | 'jobs' | 'mining_missions'> | undefined, choice: MissionGeneral) {
  const generals = snapshot?.generals;
  const active = generals?.active ?? null;
  const busy = new Set<WorldGeneralId>();
  for (const mission of [...(snapshot?.jobs ?? []), ...(snapshot?.mining_missions ?? [])]) {
    if (mission.general_id) busy.add(mission.general_id);
  }
  const selected = choice === undefined ? active && !busy.has(active) ? active : null : choice;
  const rank = selected ? generals?.ranks[selected] ?? 0 : 0;
  const issue = selected && !rank ? 'Recruit this general first.' : selected && busy.has(selected) ? 'This general is already leading a mission.' : null;
  if (!account.campaign_version) return { account, selected: active, busy, issue: null };
  const homeAttack = active === 'vanguard' ? 1 + 0.04 * (generals?.ranks.vanguard ?? 0) : 1;
  return { selected, busy, issue, account: { ...account,
    command_attack_multiplier: (account.command_attack_multiplier ?? 1) / homeAttack * (selected === 'vanguard' ? 1 + 0.04 * rank : 1),
    command_march_factor: selected === 'pathfinder' ? 1 - 0.05 * rank : 1,
    command_loot_multiplier: selected === 'pathfinder' ? 1 + 0.05 * rank : 1,
  } };
}
export const generalUpgrade = (rank: number) => ({ silver: 5000 * rank, seals: 2 * rank, xp: 100 * rank });
/** Composition choice is a convenience; no private enemy garrison is invented. */
export function suggestedRaidArmy(account: WorldAccount, style: 'balanced' | 'infantry' | 'armor' | 'artillery' = 'balanced'): WorldArmy {
  const result = emptyWorldArmy();
  const units = style==='balanced'?['infantry','armor','artillery'] as const:[style,...(['infantry','armor','artillery'] as const).filter(unit=>unit!==style)];
  let remaining=250;
  for(const [index,unit] of units.entries()){
    const available=Math.max(0,Math.floor(account.troops[unit]-(account.defense_reserve?.[unit]??0)));
    const quota=style==='balanced'?Math.ceil(remaining/(3-index)):remaining;
    const count=Math.min(available,Math.max(0,quota),remaining);result[unit]=count;remaining-=count;
  }
  // Fill unused shares without exceeding the formation cap or reserve orders.
  for(const unit of worldUnitsFor(account)){
    if (unit === 'spy' || remaining <= 0) continue;
    const extra=Math.min(remaining,Math.max(0,worldUnitCount(account.troops,unit)-(account.defense_reserve?.[unit]??0)-worldUnitCount(result,unit)));
    if (extra > 0) result[unit]=worldUnitCount(result,unit)+extra;
    remaining-=extra;
  }
  return result;
}
