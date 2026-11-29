export type CrimeTier = 'petty' | 'street' | 'organized' | 'elite';
export type CrimeStatType = 'strength' | 'iq' | 'agility' | 'charisma' | 'mixed';

export interface CrimeDef {
  id: string;
  name: string;
  emoji: string;
  image?: any;
  tier: CrimeTier;
  primaryStat: CrimeStatType;
  description: string;
  flavourText: string;         // narrative text shown on attempt
  energyCost: number;
  baseSuccessRate: number;     // 0–1
  minStrength: number;
  minIQ: number;
  minAgility: number;
  minCharisma: number;
  cashMin: number;
  cashMax: number;
  dirtyMoneyRatio: number;     // 1.0 = all dirty, 0.5 = half dirty
  lootTable: { itemId: string; chance: number }[];
  failCooldownMin: number;     // real-time minutes lockout on fail
  failCooldownMax: number;
  wantedGain: number;          // wanted level increase on attempt (success or fail)
  wantedGainFail: number;      // extra wanted gain on fail
  heatGain: number;            // black market heat on attempt
  xpGain: number;
  infamyGain: number;
  /** Empire HQ level that opens this job — the ONE progression spine. */
  minHQLevel: number;
  /** LEGACY: the XP level that used to gate the job. Still honoured, so no save
   *  loses a job it could already run; never a reason to add a new XP gate. */
  minPlayerLevel: number;
  bestCrew: string[];          // crew role ids that give bonus
}

export const HEIST_IMAGES: Record<string, any> = {
  bank_heist:    require('../../assets/images/heists/heist_bank_vault.jpeg'),
  casino_heist:  require('../../assets/images/heists/heist_casino.jpeg'),
  armed_robbery: require('../../assets/images/heists/heist_armored_car.jpeg'),
  cyber_attack:  require('../../assets/images/heists/heist_cyber_bank.jpeg'),
  heist_train:   require('../../assets/images/heists/heist_train.jpeg'),
};

export const CRIME_CATALOG: CrimeDef[] = [
  // ── PETTY ───────────────────────────────────────────────────────────────────
  {
    id: 'pickpocket',
    name: 'Pickpocket',
    emoji: '👜',
    tier: 'petty',
    primaryStat: 'agility',
    description: 'Lift wallets and phones from distracted pedestrians in a crowded market.',
    flavourText: 'You blend into the crowd, fingers light as air...',
    energyCost: 1,
    baseSuccessRate: 0.78,
    minStrength: 0, minIQ: 0, minAgility: 0, minCharisma: 0,
    cashMin: 50, cashMax: 600,
    dirtyMoneyRatio: 1.0,
    lootTable: [
      { itemId: 'wallet', chance: 0.60 },
      { itemId: 'phone', chance: 0.40 },
      { itemId: 'wristwatch', chance: 0.15 },
    ],
    failCooldownMin: 5, failCooldownMax: 20,
    wantedGain: 0.1, wantedGainFail: 0.3,
    heatGain: 0.5,
    xpGain: 10, infamyGain: 1,
    minPlayerLevel: 7,
    minHQLevel: 3,
    bestCrew: ['lookout'],
  },
  {
    id: 'shoplifting',
    name: 'Shoplifting',
    emoji: '🛍️',
    tier: 'petty',
    primaryStat: 'agility',
    description: 'Walk out of a retail store with merchandise hidden under your jacket.',
    flavourText: 'The security camera has a blind spot. You know exactly where it is.',
    energyCost: 1,
    baseSuccessRate: 0.82,
    minStrength: 0, minIQ: 0, minAgility: 0, minCharisma: 0,
    cashMin: 100, cashMax: 1_500,
    dirtyMoneyRatio: 0.8,
    lootTable: [
      { itemId: 'phone', chance: 0.50 },
      { itemId: 'jewelry_box', chance: 0.30 },
      { itemId: 'laptop', chance: 0.25 },
    ],
    failCooldownMin: 10, failCooldownMax: 30,
    wantedGain: 0.1, wantedGainFail: 0.25,
    heatGain: 0.3,
    xpGain: 8, infamyGain: 1,
    minPlayerLevel: 8,
    minHQLevel: 3,
    bestCrew: ['lookout'],
  },

  // ── STREET ──────────────────────────────────────────────────────────────────
  {
    id: 'mugging',
    name: 'Street Mugging',
    emoji: '🥊',
    tier: 'street',
    primaryStat: 'strength',
    description: 'Corner someone in an alley and relieve them of their valuables by force.',
    flavourText: 'You step out of the shadows. Your target freezes.',
    energyCost: 2,
    baseSuccessRate: 0.62,
    minStrength: 2, minIQ: 0, minAgility: 1, minCharisma: 0,
    cashMin: 500, cashMax: 5_000,
    dirtyMoneyRatio: 1.0,
    lootTable: [
      { itemId: 'wallet', chance: 0.80 },
      { itemId: 'phone', chance: 0.60 },
      { itemId: 'wristwatch', chance: 0.30 },
      { itemId: 'car_keys', chance: 0.15 },
    ],
    failCooldownMin: 30, failCooldownMax: 90,
    wantedGain: 0.3, wantedGainFail: 0.6,
    heatGain: 1.5,
    xpGain: 25, infamyGain: 4,
    minPlayerLevel: 11,
    minHQLevel: 4,
    bestCrew: ['muscle'],
  },
  {
    id: 'car_theft',
    name: 'Car Theft',
    emoji: '🚗',
    tier: 'street',
    primaryStat: 'agility',
    description: 'Hot-wire a luxury vehicle and deliver it to a chop shop contact.',
    flavourText: 'The car alarm screams. You have 90 seconds.',
    energyCost: 3,
    baseSuccessRate: 0.52,
    minStrength: 0, minIQ: 1, minAgility: 3, minCharisma: 0,
    cashMin: 2_000, cashMax: 18_000,
    dirtyMoneyRatio: 0.9,
    lootTable: [
      { itemId: 'car_keys', chance: 0.90 },
      { itemId: 'briefcase', chance: 0.20 },
    ],
    failCooldownMin: 45, failCooldownMax: 120,
    wantedGain: 0.4, wantedGainFail: 0.8,
    heatGain: 2.0,
    xpGain: 40, infamyGain: 6,
    minPlayerLevel: 14,
    minHQLevel: 4,
    bestCrew: ['wheelman'],
  },
  {
    id: 'burglary',
    name: 'Residential Burglary',
    emoji: '🏠',
    tier: 'street',
    primaryStat: 'agility',
    description: 'Break into an upscale home while the owners are away. Clean it out.',
    flavourText: 'The alarm panel has 30 seconds. You watched the code being entered last week.',
    energyCost: 4,
    baseSuccessRate: 0.46,
    minStrength: 1, minIQ: 2, minAgility: 3, minCharisma: 0,
    cashMin: 5_000, cashMax: 40_000,
    dirtyMoneyRatio: 0.85,
    lootTable: [
      { itemId: 'jewelry_box', chance: 0.70 },
      { itemId: 'designer_watch', chance: 0.40 },
      { itemId: 'laptop', chance: 0.50 },
      { itemId: 'safe_contents', chance: 0.25 },
    ],
    failCooldownMin: 60, failCooldownMax: 180,
    wantedGain: 0.5, wantedGainFail: 1.0,
    heatGain: 3.0,
    xpGain: 60, infamyGain: 10,
    minPlayerLevel: 18,
    minHQLevel: 5,
    bestCrew: ['lookout', 'wheelman'],
  },

  // ── ORGANIZED ───────────────────────────────────────────────────────────────
  {
    id: 'drug_run',
    name: 'Drug Run',
    emoji: '💊',
    tier: 'organized',
    primaryStat: 'charisma',
    description: 'Transport a large shipment across the city without attracting attention.',
    flavourText: 'Three checkpoints. Two of the cops are yours. The third one isn\'t.',
    energyCost: 6,
    baseSuccessRate: 0.42,
    minStrength: 1, minIQ: 2, minAgility: 1, minCharisma: 4,
    cashMin: 20_000, cashMax: 200_000,
    dirtyMoneyRatio: 1.0,
    lootTable: [
      { itemId: 'briefcase', chance: 0.50 },
      { itemId: 'encrypted_drive', chance: 0.20 },
    ],
    failCooldownMin: 120, failCooldownMax: 240,
    wantedGain: 0.6, wantedGainFail: 1.2,
    heatGain: 8.0,
    xpGain: 100, infamyGain: 20,
    minPlayerLevel: 28,
    minHQLevel: 6,
    bestCrew: ['wheelman', 'muscle'],
  },
  {
    id: 'armed_robbery',
    name: 'Armed Robbery',
    emoji: '🔫',
    image: HEIST_IMAGES.armed_robbery,
    tier: 'organized',
    primaryStat: 'strength',
    description: 'Hold up a high-end jewelry store. Fast, brutal, and extremely lucrative.',
    flavourText: 'Everyone on the ground. You have 4 minutes before patrol arrives.',
    energyCost: 8,
    baseSuccessRate: 0.36,
    minStrength: 6, minIQ: 2, minAgility: 3, minCharisma: 2,
    cashMin: 50_000, cashMax: 600_000,
    dirtyMoneyRatio: 1.0,
    lootTable: [
      { itemId: 'gold_chain', chance: 0.80 },
      { itemId: 'diamond_ring', chance: 0.30 },
      { itemId: 'designer_watch', chance: 0.60 },
      { itemId: 'gold_bars', chance: 0.15 },
    ],
    failCooldownMin: 180, failCooldownMax: 360,
    wantedGain: 1.0, wantedGainFail: 1.8,
    heatGain: 12.0,
    xpGain: 200, infamyGain: 40,
    minPlayerLevel: 32,
    minHQLevel: 7,
    bestCrew: ['muscle', 'lookout'],
  },
  {
    id: 'casino_heist',
    name: 'Casino Heist',
    emoji: '🎰',
    image: HEIST_IMAGES.casino_heist,
    tier: 'organized',
    primaryStat: 'iq',
    description: 'Infiltrate a casino\'s counting room and walk out with the night\'s take.',
    flavourText: 'Twelve cameras, six guards, one exit. You\'ve mapped them all.',
    energyCost: 15,
    baseSuccessRate: 0.28,
    minStrength: 2, minIQ: 6, minAgility: 5, minCharisma: 3,
    cashMin: 100_000, cashMax: 1_500_000,
    dirtyMoneyRatio: 0.95,
    lootTable: [
      { itemId: 'briefcase', chance: 0.90 },
      { itemId: 'gold_bars', chance: 0.40 },
      { itemId: 'encrypted_drive', chance: 0.25 },
      { itemId: 'rare_painting', chance: 0.20 },
    ],
    failCooldownMin: 240, failCooldownMax: 360,
    wantedGain: 1.2, wantedGainFail: 2.0,
    heatGain: 15.0,
    xpGain: 400, infamyGain: 80,
    minPlayerLevel: 35,
    minHQLevel: 7,
    bestCrew: ['hacker', 'lookout', 'wheelman'],
  },
  {
    id: 'art_theft',
    name: 'Museum Art Theft',
    emoji: '🖼️',
    tier: 'organized',
    primaryStat: 'iq',
    description: 'Steal a priceless artwork during a gala event. The ultimate silent score.',
    flavourText: 'The painting is insured for $40M. Your fence will pay $8M. Not bad for a night\'s work.',
    energyCost: 18,
    baseSuccessRate: 0.32,
    minStrength: 1, minIQ: 7, minAgility: 6, minCharisma: 4,
    cashMin: 200_000, cashMax: 3_000_000,
    dirtyMoneyRatio: 0.9,
    lootTable: [
      { itemId: 'rare_painting', chance: 0.90 },
      { itemId: 'masterpiece', chance: 0.25 },
      { itemId: 'diamond_ring', chance: 0.35 },
    ],
    failCooldownMin: 240, failCooldownMax: 480,
    wantedGain: 1.0, wantedGainFail: 2.0,
    heatGain: 12.0,
    xpGain: 500, infamyGain: 100,
    minPlayerLevel: 39,
    minHQLevel: 8,
    bestCrew: ['hacker', 'lookout'],
  },

  // ── ELITE ───────────────────────────────────────────────────────────────────
  {
    id: 'bank_heist',
    name: 'Bank Heist',
    emoji: '🏦',
    image: HEIST_IMAGES.bank_heist,
    tier: 'elite',
    primaryStat: 'mixed',
    description: 'Crack the vault of the city\'s biggest bank. Every minute costs a fortune.',
    flavourText: 'Three minutes to the vault. Twelve minutes until SWAT. You\'ve rehearsed this 200 times.',
    energyCost: 35,
    baseSuccessRate: 0.22,
    minStrength: 8, minIQ: 8, minAgility: 7, minCharisma: 5,
    cashMin: 500_000, cashMax: 5_000_000,
    dirtyMoneyRatio: 1.0,
    lootTable: [
      { itemId: 'gold_bars', chance: 0.70 },
      { itemId: 'briefcase', chance: 0.90 },
      { itemId: 'offshore_account', chance: 0.30 },
      { itemId: 'diamond_ring', chance: 0.40 },
      { itemId: 'black_book', chance: 0.10 },
    ],
    failCooldownMin: 360, failCooldownMax: 480,
    wantedGain: 2.0, wantedGainFail: 3.0,
    heatGain: 25.0,
    xpGain: 1_000, infamyGain: 200,
    minPlayerLevel: 42,
    minHQLevel: 9,
    bestCrew: ['muscle', 'hacker', 'wheelman', 'lookout'],
  },
  {
    id: 'cyber_attack',
    name: 'Corporate Cyber Attack',
    emoji: '💻',
    image: HEIST_IMAGES.cyber_attack,
    tier: 'elite',
    primaryStat: 'iq',
    description: 'Breach a Fortune 500 company\'s financial systems and drain their accounts.',
    flavourText: 'Fourteen firewalls. You broke through eleven in the rehearsal. The last three are the fun part.',
    energyCost: 30,
    baseSuccessRate: 0.26,
    minStrength: 0, minIQ: 12, minAgility: 2, minCharisma: 3,
    cashMin: 1_000_000, cashMax: 8_000_000,
    dirtyMoneyRatio: 0.7,
    lootTable: [
      { itemId: 'encrypted_drive', chance: 0.80 },
      { itemId: 'offshore_account', chance: 0.50 },
      { itemId: 'black_book', chance: 0.20 },
    ],
    failCooldownMin: 300, failCooldownMax: 480,
    wantedGain: 1.5, wantedGainFail: 2.5,
    heatGain: 20.0,
    xpGain: 1_200, infamyGain: 250,
    minPlayerLevel: 46,
    minHQLevel: 10,
    bestCrew: ['hacker'],
  },
  {
    id: 'kidnap_ransom',
    name: 'Kidnap for Ransom',
    emoji: '💰',
    tier: 'elite',
    primaryStat: 'mixed',
    description: 'Abduct a billionaire\'s family member and negotiate an untraceable ransom.',
    flavourText: 'You\'re not a monster — you\'ll release them unharmed. This is business.',
    energyCost: 40,
    baseSuccessRate: 0.18,
    minStrength: 10, minIQ: 10, minAgility: 8, minCharisma: 8,
    cashMin: 2_000_000, cashMax: 15_000_000,
    dirtyMoneyRatio: 1.0,
    lootTable: [
      { itemId: 'offshore_account', chance: 0.60 },
      { itemId: 'black_book', chance: 0.40 },
      { itemId: 'masterpiece', chance: 0.20 },
    ],
    failCooldownMin: 480, failCooldownMax: 480,
    wantedGain: 2.5, wantedGainFail: 5.0,
    heatGain: 35.0,
    xpGain: 2_000, infamyGain: 500,
    minPlayerLevel: 49,
    minHQLevel: 11,
    bestCrew: ['muscle', 'hacker', 'wheelman', 'fixer'],
  },
  {
    id: 'insurance_fraud',
    name: 'Insurance Fraud',
    emoji: '📋',
    tier: 'organized',
    primaryStat: 'iq',
    description: 'Orchestrate the "accidental" destruction of one of your own assets for a massive payout.',
    flavourText: 'The investigator looks right at you. You smile and hand him a coffee.',
    energyCost: 12,
    baseSuccessRate: 0.50,
    minStrength: 0, minIQ: 5, minAgility: 0, minCharisma: 5,
    cashMin: 80_000, cashMax: 2_000_000,
    dirtyMoneyRatio: 0.3,
    lootTable: [],
    failCooldownMin: 180, failCooldownMax: 300,
    wantedGain: 0.5, wantedGainFail: 1.5,
    heatGain: 5.0,
    xpGain: 250, infamyGain: 50,
    minPlayerLevel: 21,
    minHQLevel: 5,
    bestCrew: ['mastermind'],
  },
];

export const TIER_COLOR: Record<CrimeTier, string> = {
  petty:      '#6B7280',
  street:     '#F59E0B',
  organized:  '#EF4444',
  elite:      '#7C3AED',
};

export const TIER_LABEL: Record<CrimeTier, string> = {
  petty:      'Petty',
  street:     'Street',
  organized:  'Organized',
  elite:      'Elite',
};

// Per-tier success rate ceiling — harder crimes can never become easy no matter how strong you are
const TIER_SUCCESS_CAP: Record<CrimeTier, number> = {
  petty:      0.88,
  street:     0.78,
  organized:  0.65,
  elite:      0.52,
};

export function calcSuccessRate(
  crime: CrimeDef,
  stats: { strength: number; iq: number; agility: number; charisma: number },
  proficiency: number,   // 0–1
  policeIntel: number,   // number of times done this crime before (capped internally)
  wantedLevel: number,
  crewBonus: number,     // flat 0–0.30
): number {
  // Stat contribution: each stat above minimum adds a small bonus (reduced to prevent trivial max-out)
  const strBonus  = Math.max(0, stats.strength  - crime.minStrength)  * 0.008;
  const iqBonus   = Math.max(0, stats.iq        - crime.minIQ)        * 0.008;
  const agiBonus  = Math.max(0, stats.agility   - crime.minAgility)   * 0.008;
  const chaBonus  = Math.max(0, stats.charisma  - crime.minCharisma)  * 0.008;

  // Proficiency bonus: up to +8% (diminished — repeating a crime helps but doesn't trivialise it)
  const profBonus = proficiency * 0.08;

  // Police intel penalty: -6% per crime seen (cap at -36%)
  const intelPenalty = Math.min(policeIntel * 0.06, 0.36);

  // Wanted level penalty: -7% per star (cap at -35%) — being wanted makes everything harder
  const wantedPenalty = Math.min(wantedLevel * 0.07, 0.35);

  const raw = crime.baseSuccessRate + strBonus + iqBonus + agiBonus + chaBonus
    + profBonus + crewBonus - intelPenalty - wantedPenalty;

  const tierCap = TIER_SUCCESS_CAP[crime.tier];
  return Math.max(0.05, Math.min(tierCap, raw));
}

// ─── Bail / lawyer costs ────────────────────────────────────────────────────────
// Scale with the crime committed + wanted level.
// Tier base rates (multiplied against crime's cashMax):
//   petty=3×  street=4×  organized=8×  elite=25×
// Petty/street were 0.5×/2× — against a $50–$40k payout and a floor of $500,
// bail undercut the crime's own reward once the player had any real money from
// properties, so getting busted cost less than the job paid. Raised so bail on
// even the cheapest crime lands as a real multiple of what it could have earned,
// not a rounding error. Organized/elite were already appropriately brutal.
// Wanted level adds +40% per level. Judge discount applies on top.
const TIER_BAIL_RATE: Record<string, number> = {
  petty: 3, street: 4, organized: 8, elite: 25,
};

/** Same climb as crimeHQScale in crimePlanning.ts (kept here to avoid an import cycle); a test holds them equal. */
export function bailHQScale(def: CrimeDef | undefined, hqLevel: number | undefined): number {
  if (!def) return 1;
  return Math.pow(3, Math.max(0, Math.min(6, Math.floor((hqLevel ?? 1) - def.minHQLevel))));
}

export function calcBailCost(crimeId: string, wantedLevel: number, hasJudge: boolean, hqLevel?: number): number {
  const def = CRIME_CATALOG.find(c => c.id === crimeId);
  const base = def ? def.cashMax * (TIER_BAIL_RATE[def.tier] ?? 4) * bailHQScale(def, hqLevel) : 5_000;
  const wantedMult = 1 + wantedLevel * 0.4;
  // Judge's benefit text promises "bail costs reduced 60%" — 0.40 is correct here, not 0.45.
  const judgeMult  = hasJudge ? 0.40 : 1;
  return Math.max(5_000, Math.round(base * wantedMult * judgeMult));
}

export function calcLawyerCost(crimeId: string, wantedLevel: number, hasJudge: boolean, hqLevel?: number): number {
  // Lawyer costs 2.5× bail — instant release, premium price
  const def = CRIME_CATALOG.find(c => c.id === crimeId);
  const base = def ? def.cashMax * (TIER_BAIL_RATE[def.tier] ?? 4) * 2.5 * bailHQScale(def, hqLevel) : 12_500;
  const wantedMult = 1 + wantedLevel * 0.4;
  const judgeMult  = hasJudge ? 0.30 : 1;
  return Math.max(12_000, Math.round(base * wantedMult * judgeMult));
}
