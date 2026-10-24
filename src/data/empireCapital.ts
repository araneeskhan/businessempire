export type EmpireDestination='city'|'properties'|'transport'|'industry'|'megaprojects'|'collectibles'|'blackmarket'|'stocks'|'contracts'|'ventures'|'mergers'|'auction'|'history';
export type CapitalQuarter='business'|'finance'|'leisure'|'underground';
export interface CapitalLot {id:EmpireDestination;working:boolean;muted?:boolean}
export const CAPITAL_SITES:Record<EmpireDestination,{position:[number,number];rotation:number;quarter:CapitalQuarter}>={
  city:{position:[0,1],rotation:0,quarter:'business'},
  properties:{position:[-11,-13],rotation:-.13,quarter:'business'},
  transport:{position:[18,10],rotation:0,quarter:'business'},
  industry:{position:[-21,7],rotation:.12,quarter:'business'},
  megaprojects:{position:[14,-18],rotation:.16,quarter:'business'},
  collectibles:{position:[14,28],rotation:-.12,quarter:'leisure'},
  stocks:{position:[5,-12],rotation:.08,quarter:'finance'},
  contracts:{position:[-10,14],rotation:-.14,quarter:'business'},
  ventures:{position:[-9,-29],rotation:.15,quarter:'finance'},
  mergers:{position:[8,-31],rotation:-.12,quarter:'finance'},
  blackmarket:{position:[-23,26],rotation:.18,quarter:'underground'},
  auction:{position:[-1,29],rotation:-.1,quarter:'finance'},
  history:{position:[-25,-14],rotation:.12,quarter:'business'},
};
export function capitalAppearanceKey(lots:CapitalLot[]){return lots.map(lot=>`${lot.id}:${lot.working}:${!!lot.muted}`).join('|');}
export function capitalRiverX(z:number){return 28+Math.sin(z*.065)*2;}
