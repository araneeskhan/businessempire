import type { FacilityDef } from './industry';
import { facilityStatus, type IndustryFacility } from './industryPlanning';

export type IndustryStatus = ReturnType<typeof facilityStatus> | 'locked' | 'warehouse' | 'projects';
export interface IndustryLot {
  id:string; name:string; kind:'factory'|'warehouse'|'projects'; status:IndustryStatus;
  level:number; progressMs:number; cycleMs:number; snapshotAt:number;
  occupied?:number; capacity?:number; projectsBuilding?:number;
}
export const INDUSTRY_STATUS_LABELS:Record<IndustryStatus,string>={
  unbuilt:'Ready to build',locked:'Level required',paused:'Production paused',inputs:'Materials needed',storage:'Storage full',running:'Producing',warehouse:'Central Warehouse',projects:'Mega-projects',
};
const POSITIONS:Record<string,[number,number]>={foundry:[-22,1],refinery:[-23,-20],semiconductor:[-3,-25],biolab:[19,-13],arsenal:[-9,16],aerospace:[24,5],gigafactory:[1,-1],nuclear:[21,-30],motorworks:[18,22],warehouse:[-6,31],projects:[-27,22]};
const ROTATIONS:Record<string,number>={foundry:-.13,refinery:.18,semiconductor:-.12,biolab:.21,arsenal:-.2,aerospace:.08,gigafactory:-.23,nuclear:.12,motorworks:-.16,warehouse:.06,projects:-.25};
export function industryPosition(id:string):[number,number]{const point=POSITIONS[id]??[0,0];return [...point];}
export function industryRotation(id:string){return ROTATIONS[id]??0;}
export function industryFactoryLot(def:FacilityDef,facility:IndustryFacility|undefined,stock:Record<string,number>,capacity:number,total:number,playerLevel:number,snapshotAt:number):IndustryLot{
  return {id:def.id,name:def.name,kind:'factory',status:!facility&&playerLevel<def.unlockLevel?'locked':facilityStatus(def,facility,stock,capacity,total),
    level:facility?.level??0,progressMs:facility?.progressMs??0,cycleMs:def.tickDurationMs,snapshotAt};
}
export function industryAppearanceKey(lots:IndustryLot[]){
  return lots.map(lot=>`${lot.id}:${lot.kind}:${lot.status}:${Math.min(5,Math.max(0,lot.level))}:${Math.min(4,Math.floor((lot.occupied??0)/Math.max(1,lot.capacity??1)*4))}:${!!lot.projectsBuilding}`).join('|');
}
export function industryBatchProgress(lot:IndustryLot,now:number){
  const cycle=Math.max(1,lot.cycleMs),elapsed=lot.progressMs+(lot.status==='running'?Math.max(0,Math.min(2000,now-lot.snapshotAt)):0);
  const progress=Math.max(0,Math.min(1,elapsed/cycle)),seconds=Math.max(0,Math.ceil((cycle-elapsed)/1000));
  return {progress,seconds,time:`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`};
}

/**
 * The one production step the Heavy Industry map suggests, in order of what
 * costs the player most: a blocked line (missing inputs or full storage), then
 * a paused line, then the first factory that can be built. Locked factories,
 * the warehouse and mega-projects are never suggested. Pure.
 */
export type IndustryStepKind = 'blocked' | 'paused' | 'build';
export function nextIndustryStep(lots: readonly IndustryLot[]): { lot: IndustryLot; kind: IndustryStepKind } | null {
  const factories = lots.filter(lot => lot.kind === 'factory');
  const blocked = factories.find(lot => lot.status === 'inputs' || lot.status === 'storage');
  if (blocked) return { lot: blocked, kind: 'blocked' };
  const paused = factories.find(lot => lot.status === 'paused');
  if (paused) return { lot: paused, kind: 'paused' };
  const unbuilt = factories.find(lot => lot.status === 'unbuilt');
  return unbuilt ? { lot: unbuilt, kind: 'build' } : null;
}
