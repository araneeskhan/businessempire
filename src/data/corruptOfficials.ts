export interface CorruptOfficialDef {
  id: string;
  name: string;
  title: string;
  emoji: string;
  image?: any;
  description: string;
  flavour: string;
  bribeCost: number;
  minInfamy: number;    // infamy score required to even approach them
  benefit: string;      // human-readable benefit
  // Mechanical effects (applied passively after bribe)
  wantedDecayMult: number;   // multiplier on wanted level decay speed
  wantedCapReduction: number; // reduces effective wanted cap (0 = no cap reduction)
  bustCooldownMult: number;   // multiplier on fail cooldown (0.5 = half the lockout time)
  policeIntelReset: boolean;  // true = police intel resets every 24h
  launderCostReduction: number; // reduces dirty money laundering fee (0.10 = 10% cheaper)
  incomeFromDirty: number;    // passive dirty money income per minute
}

export const OFFICIAL_IMAGES: Record<string, any> = {
  beat_cop:     require('../../assets/images/officials/official_beat_cop.jpeg'),
  detective:    require('../../assets/images/officials/official_detective.jpeg'),
  judge:        require('../../assets/images/officials/official_judge.jpeg'),
  police_chief: require('../../assets/images/officials/official_police_chief.jpeg'),
  city_mayor:   require('../../assets/images/officials/official_city_mayor.jpeg'),
};

export const CORRUPT_OFFICIALS: CorruptOfficialDef[] = [
  {
    id: 'beat_cop',
    name: 'Officer Ray "Dollar" Briggs',
    title: 'Beat Cop',
    emoji: '👮',
    image: OFFICIAL_IMAGES.beat_cop,
    description: 'The cop on your block. Looks the other way for a weekly envelope.',
    flavour: '"I didn\'t see anything. I never see anything on this street."',
    bribeCost: 10_000,
    minInfamy: 5,
    benefit: 'Wanted level decays 50% faster. Petty crimes ignored.',
    wantedDecayMult: 1.5,
    wantedCapReduction: 0,
    bustCooldownMult: 1.0,
    policeIntelReset: false,
    launderCostReduction: 0,
    incomeFromDirty: 0,
  },
  {
    id: 'detective',
    name: 'Detective Sandra "Clean Hands" Morse',
    title: 'City Detective',
    emoji: '🔍',
    image: OFFICIAL_IMAGES.detective,
    description: 'She\'s building a case on you. Better to have her building it for you.',
    flavour: '"Evidence has a way of going missing around here. Very tragic."',
    bribeCost: 75_000,
    minInfamy: 30,
    benefit: 'Police intelligence stays wiped as long as she\'s on payroll. They never learn your patterns.',
    wantedDecayMult: 1.0,
    wantedCapReduction: 0,
    bustCooldownMult: 0.8,
    policeIntelReset: true,
    launderCostReduction: 0,
    incomeFromDirty: 0,
  },
  {
    id: 'judge',
    name: 'Judge Clarence "The Hammer" Webb',
    title: 'Circuit Court Judge',
    emoji: '⚖️',
    image: OFFICIAL_IMAGES.judge,
    description: 'Controls bail, sentences, and what evidence gets admitted. All negotiable.',
    flavour: '"The law is a living document, son. And living things need to eat."',
    bribeCost: 350_000,
    minInfamy: 80,
    benefit: 'Bust cooldowns cut in half. Bail costs reduced 60%.',
    wantedDecayMult: 1.0,
    wantedCapReduction: 0,
    bustCooldownMult: 0.50,
    policeIntelReset: false,
    launderCostReduction: 0,
    incomeFromDirty: 0,
  },
  {
    id: 'police_chief',
    name: 'Chief Lorenzo "The Wolf" Santana',
    title: 'Chief of Police',
    emoji: '🐺',
    image: OFFICIAL_IMAGES.police_chief,
    description: 'He runs the department. Everything below him is manageable.',
    flavour: '"I run a results-oriented department. Define \'results\' however you like."',
    bribeCost: 2_000_000,
    minInfamy: 200,
    benefit: 'Wanted level decays 3× faster. Can never exceed 3 stars while he\'s on payroll.',
    wantedDecayMult: 3.0,
    wantedCapReduction: 2,
    bustCooldownMult: 0.7,
    policeIntelReset: false,
    launderCostReduction: 0,
    incomeFromDirty: 0,
  },
  {
    id: 'city_mayor',
    name: 'Mayor Victor "The Don" Hale',
    title: 'City Mayor',
    emoji: '🏛️',
    image: OFFICIAL_IMAGES.city_mayor,
    description: 'The city is his. For the right price, a little of it is yours.',
    flavour: '"Progress requires investment. I\'m very pro-investment."',
    bribeCost: 15_000_000,
    minInfamy: 500,
    benefit: 'Laundering costs reduced to 5%. Generates $10K dirty/min passively.',
    wantedDecayMult: 1.0,
    wantedCapReduction: 0,
    bustCooldownMult: 0.5,
    policeIntelReset: false,
    launderCostReduction: 0.15,
    incomeFromDirty: 10_000,
  },
];
