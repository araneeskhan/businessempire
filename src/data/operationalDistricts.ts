export type OperationalDistrict = 'Army' | 'Crime' | 'Legal' | 'Portfolio' | 'HQ' | 'City' | 'Square';
export interface FacilityLot { id: string; district: OperationalDistrict; working?: boolean; upgrading?: boolean; vacant?: boolean; }
export interface FacilitySite { x: number; z: number; angle: number; }
export const FACILITY_SITES: Record<OperationalDistrict, Record<string, FacilitySite>> = {
  City: {
    civic_quarter:{x:-16,z:-19,angle:.2},financial_hub:{x:14,z:-26,angle:-.16},
    innovation_belt:{x:-18,z:13,angle:.1},leisure_coast:{x:17,z:18,angle:-.14},
    people:{x:-1,z:-5,angle:0},supply:{x:-10,z:34,angle:.14},legacy:{x:12,z:38,angle:-.12},
  },
  Square: {
    stadium:{x:-17,z:-22,angle:.14},exchange:{x:15,z:-25,angle:-.12},
    laboratory:{x:-17,z:13,angle:.16},harbor:{x:21,z:14,angle:-.1},
    chronicle:{x:-12,z:34,angle:.12},noticeboard:{x:0,z:-4,angle:0},rewards:{x:10,z:35,angle:-.16},
  },
  Portfolio: {
    goals: { x: -3, z: -24, angle: .04 }, challenges: { x: -17, z: -8, angle: .18 },
    stats: { x: 13, z: -16, angle: -.12 }, ledger: { x: 17, z: 3, angle: -.16 },
    strategy: { x: -13, z: 11, angle: .12 }, rivals: { x: 14, z: 22, angle: -.1 },
    chronicle: { x: -14, z: 29, angle: .08 }, achievements: { x: 0, z: 38, angle: 0 },
  },
  HQ: {
    command: { x: -1, z: -22, angle: 0 }, economy: { x: -16, z: -5, angle: .16 },
    advisors: { x: 14, z: -9, angle: -.14 }, research: { x: 16, z: 12, angle: -.12 },
    upgrades: { x: -15, z: 16, angle: .12 }, legacy: { x: 1, z: 32, angle: 0 },
  },
  Army: {
    command: { x: -1, z: -15, angle: -.04 }, barracks: { x: -14, z: -2, angle: .16 },
    hospital: { x: 13, z: -7, angle: -.14 }, research: { x: 12, z: -24, angle: -.1 },
    heroes: { x: -15, z: -24, angle: .2 }, supplies: { x: -12, z: 16, angle: -.14 },
    walls: { x: 15, z: 14, angle: -.08 }, gate: { x: 1, z: 29, angle: 0 },
    reports: { x: -26, z: 16, angle: 0 },
  },
  Crime: {
    overview: { x: -3, z: -19, angle: .04 }, crew: { x: -15, z: -5, angle: .12 },
    crimes: { x: 12, z: 3, angle: -.08 }, training: { x: -12, z: 14, angle: -.16 },
    shop: { x: 16, z: 20, angle: -.1 }, loot: { x: 1, z: 30, angle: .08 },
    operations: { x: 13, z: -17, angle: -.08 },
  },
  Legal: {
    overview: { x: -14, z: -20, angle: .12 }, casework: { x: -14, z: -2, angle: .08 },
    politics: { x: 5, z: -16, angle: -.08 }, offshore: { x: 17, z: 10, angle: -.17 },
    fronts: { x: -13, z: 18, angle: .12 }, vault: { x: 3, z: 29, angle: -.06 },
    alerts: { x: 17, z: -27, angle: -.12 },
  },
};
export function facilityAppearanceKey(lots: FacilityLot[]) {
  return lots.map(lot => `${lot.district}:${lot.id}:${!!lot.working}:${!!lot.upgrading}:${!!lot.vacant}`).join('|');
}
export function facilityDuration(target: number, now: number) {
  const seconds = Math.max(0, Math.ceil((target - now) / 1000));
  if (!seconds) return '0:00';
  return seconds < 3600 ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    : `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
