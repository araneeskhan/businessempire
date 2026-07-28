import { CrimeTier } from './crimes';

export type CrewRole = 'lookout' | 'muscle' | 'hacker' | 'wheelman' | 'fixer' | 'mastermind';

export interface CrewMemberDef {
  id: string;
  name: string;
  emoji: string;
  role: CrewRole;
  description: string;
  backstory: string;
  hiringCost: number;
  weeklySalary: number;        // paid every 60s real time = "1 week" in-game
  successBonus: number;        // flat % added to success rate when deployed (e.g. 0.08 = +8%)
  payoutMult: number;          // multiplier on cash payout (e.g. 1.15 = +15% payout)
  specialTiers: CrimeTier[];   // tiers where this crew member gives DOUBLE bonus
  specialStat: string;         // flavour — which stat they complement
  loyaltyMax: number;          // 0–100, drops on failed jobs with them deployed
  undercover: boolean;         // hidden: if true, 3% chance this crew betrays you (set randomly on hire)
}

export const CREW_CATALOG: CrewMemberDef[] = [
  {
    id: 'street_kid',
    name: 'Danny "Eyes" Reyes',
    emoji: '👦',
    role: 'lookout',
    description: 'Young, fast, and invisible. He blends into any crowd.',
    backstory: 'Grew up on the streets. Knows every alley in the city. Runs if things go south.',
    hiringCost: 150_000,
    weeklySalary: 12_000,
    successBonus: 0.05,
    payoutMult: 1.0,
    specialTiers: ['petty', 'street'],
    specialStat: 'agility',
    loyaltyMax: 80,
    undercover: false,
  },
  {
    id: 'big_mike',
    name: 'Big Mike',
    emoji: '💪',
    role: 'muscle',
    description: 'Ex-bouncer. Doesn\'t ask questions. Gets the job done.',
    backstory: 'Three tours, dishonourable discharge, and a talent for violence. Loyal to whoever pays.',
    hiringCost: 600_000,
    weeklySalary: 50_000,
    successBonus: 0.10,
    payoutMult: 1.05,
    specialTiers: ['street', 'organized'],
    specialStat: 'strength',
    loyaltyMax: 90,
    undercover: false,
  },
  {
    id: 'the_hacker',
    name: 'Vera "Ghost" Liu',
    emoji: '👩‍💻',
    role: 'hacker',
    description: 'Ex-NSA contractor. Left after seeing things she wasn\'t supposed to see.',
    backstory: 'She can breach any system. She only works for people she trusts — or people who pay enough.',
    hiringCost: 2_500_000,
    weeklySalary: 200_000,
    successBonus: 0.12,
    payoutMult: 1.10,
    specialTiers: ['organized', 'elite'],
    specialStat: 'iq',
    loyaltyMax: 95,
    undercover: false,
  },
  {
    id: 'the_driver',
    name: 'Marco "Phantom" Velez',
    emoji: '🏎️',
    role: 'wheelman',
    description: 'Formula 3 washout. Best getaway driver in the city. Never been caught.',
    backstory: 'Crashed out of racing at 22. Found his talent was more useful in other contexts.',
    hiringCost: 1_200_000,
    weeklySalary: 90_000,
    successBonus: 0.08,
    payoutMult: 1.08,
    specialTiers: ['street', 'organized'],
    specialStat: 'agility',
    loyaltyMax: 85,
    undercover: false,
  },
  {
    id: 'smooth_talker',
    name: 'Grace "Silk" Monroe',
    emoji: '🎭',
    role: 'fixer',
    description: 'Con artist, social engineer, and occasional diplomat.',
    backstory: 'She\'s talked her way in and out of everywhere from the Vatican to the Kremlin.',
    hiringCost: 1_800_000,
    weeklySalary: 140_000,
    successBonus: 0.10,
    payoutMult: 1.12,
    specialTiers: ['organized', 'elite'],
    specialStat: 'charisma',
    loyaltyMax: 75,
    undercover: false,
  },
  {
    id: 'the_ghost',
    name: 'Jin "Shadow" Park',
    emoji: '👤',
    role: 'lookout',
    description: 'Former intelligence operative. Can disappear in plain sight.',
    backstory: 'Nobody knows which agency he worked for. He won\'t say.',
    hiringCost: 5_000_000,
    weeklySalary: 350_000,
    successBonus: 0.14,
    payoutMult: 1.05,
    specialTiers: ['organized', 'elite'],
    specialStat: 'agility',
    loyaltyMax: 100,
    undercover: false,
  },
  {
    id: 'el_jefe',
    name: 'El Jefe',
    emoji: '🤵',
    role: 'mastermind',
    description: 'Retired cartel coordinator. Now consults. Turns amateur operations into masterworks.',
    backstory: 'Planned 40 major jobs over 20 years. Not one team member was caught. He retired before anyone got lucky.',
    hiringCost: 20_000_000,
    weeklySalary: 1_500_000,
    successBonus: 0.18,
    payoutMult: 1.25,
    specialTiers: ['organized', 'elite'],
    specialStat: 'mixed',
    loyaltyMax: 90,
    undercover: false,
  },
  {
    id: 'the_colonel',
    name: 'The Colonel',
    emoji: '🎖️',
    role: 'mastermind',
    description: 'Nobody knows his real name. Specialises in elite-level operations that nobody else will touch.',
    backstory: 'Rumoured to have planned the Singapore Central Bank job in 2019. The one they never solved.',
    hiringCost: 100_000_000,
    weeklySalary: 8_000_000,
    successBonus: 0.25,
    payoutMult: 1.40,
    specialTiers: ['elite'],
    specialStat: 'mixed',
    loyaltyMax: 100,
    undercover: false,
  },
];

export const ROLE_COLOR: Record<CrewRole, string> = {
  lookout:    '#10B981',
  muscle:     '#EF4444',
  hacker:     '#60A5FA',
  wheelman:   '#F59E0B',
  fixer:      '#C084FC',
  mastermind: '#F59E0B',
};

export const ROLE_EMOJI: Record<CrewRole, string> = {
  lookout:    '👁️',
  muscle:     '💪',
  hacker:     '💻',
  wheelman:   '🚗',
  fixer:      '🎭',
  mastermind: '🧠',
};
