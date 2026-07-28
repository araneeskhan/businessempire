export type CeoEffectType =
  | { type: 'cash_mult_ips'; ipsMinutes: number }
  | { type: 'income_boost'; mult: number; durationMin: number }
  | { type: 'rep'; amount: number }
  | { type: 'prestige_token'; count: number }
  | { type: 'xp'; amount: number }
  | { type: 'nothing' };

export interface CeoEventDef {
  id: string;
  title: string;
  emoji: string;
  situation: string;   // the event description
  acceptLabel: string;
  declineLabel: string;
  acceptEffect: CeoEffectType;
  acceptSummary: string;
  declineEffect: CeoEffectType;
  declineSummary: string;
  weight: number;
}

export const CEO_EVENTS: CeoEventDef[] = [
  {
    id: 'gov_contract',
    title: 'Government Contract',
    emoji: '🏛️',
    situation: 'The government is offering a lucrative contract. It pays well but requires cutting corners on compliance.',
    acceptLabel: '✓ ACCEPT CONTRACT',
    declineLabel: '✗ STAY CLEAN',
    acceptEffect: { type: 'cash_mult_ips', ipsMinutes: 20 },
    acceptSummary: '+20 min income · -10 reputation',
    declineEffect: { type: 'rep', amount: 8 },
    declineSummary: '+8 reputation for ethical stance',
    weight: 20,
  },
  {
    id: 'media_deal',
    title: 'Media Partnership',
    emoji: '📺',
    situation: 'A major media network wants to feature your empire in a documentary. Great exposure but you\'ll need to open your books.',
    acceptLabel: '✓ OPEN THE DOORS',
    declineLabel: '✗ STAY PRIVATE',
    acceptEffect: { type: 'rep', amount: 25 },
    acceptSummary: '+25 reputation, +1,500 XP',
    declineEffect: { type: 'nothing' },
    declineSummary: 'You remain mysterious. No change.',
    weight: 18,
  },
  {
    id: 'activist_investor',
    title: 'Activist Shareholder',
    emoji: '📣',
    situation: 'An activist investor is demanding you restructure operations for short-term gains.',
    acceptLabel: '✓ RESTRUCTURE',
    declineLabel: '✗ HOLD FIRM',
    acceptEffect: { type: 'cash_mult_ips', ipsMinutes: 30 },
    acceptSummary: '+30 min income now · -15 reputation',
    declineEffect: { type: 'income_boost', mult: 1.3, durationMin: 15 },
    declineSummary: '+30% income for 15 min for holding firm',
    weight: 15,
  },
  {
    id: 'charity_gala',
    title: 'Charity Gala',
    emoji: '🎪',
    situation: 'A charity gala invitation — attend and make a donation visible to the public.',
    acceptLabel: '✓ ATTEND & DONATE',
    declineLabel: '✗ SKIP IT',
    acceptEffect: { type: 'rep', amount: 20 },
    acceptSummary: '+20 reputation · costs 10 min income',
    declineEffect: { type: 'rep', amount: -5 },
    declineSummary: '-5 reputation for snubbing the event',
    weight: 20,
  },
  {
    id: 'whistleblower',
    title: 'Whistleblower Threat',
    emoji: '⚠️',
    situation: 'An employee threatens to go public about questionable practices. Settle quietly or face the music?',
    acceptLabel: '✓ PAY THEM OFF',
    declineLabel: '✗ CALL THEIR BLUFF',
    acceptEffect: { type: 'nothing' },
    acceptSummary: 'Paid off quietly. 15 min income cost.',
    declineEffect: { type: 'rep', amount: -20 },
    declineSummary: 'They went public. -20 reputation.',
    weight: 12,
  },
  {
    id: 'board_bonus',
    title: 'Board Approves Bonus',
    emoji: '🎉',
    situation: 'Your board has voted to award you a special performance bonus for your empire\'s growth!',
    acceptLabel: '✓ ACCEPT BONUS',
    declineLabel: '✗ REINVEST INSTEAD',
    acceptEffect: { type: 'cash_mult_ips', ipsMinutes: 25 },
    acceptSummary: '+25 minutes of income!',
    declineEffect: { type: 'income_boost', mult: 1.2, durationMin: 30 },
    declineSummary: '+20% income for 30 min — reinvested!',
    weight: 20,
  },
  {
    id: 'overseas_deal',
    title: 'Offshore Opportunity',
    emoji: '🌏',
    situation: 'A foreign partner offers to handle your "tax optimization" through an offshore structure.',
    acceptLabel: '✓ TAKE THE DEAL',
    declineLabel: '✗ PAY TAXES HONESTLY',
    acceptEffect: { type: 'cash_mult_ips', ipsMinutes: 40 },
    acceptSummary: '+40 min income · -18 reputation',
    declineEffect: { type: 'rep', amount: 12 },
    declineSummary: '+12 rep for integrity',
    weight: 14,
  },
  {
    id: 'talent_war',
    title: 'Talent War',
    emoji: '🏆',
    situation: 'A rival is poaching your best employees. Counter with a massive pay raise or let them go?',
    acceptLabel: '✓ MATCH & RAISE',
    declineLabel: '✗ LET THEM LEAVE',
    acceptEffect: { type: 'income_boost', mult: 1.5, durationMin: 20 },
    acceptSummary: '+50% income for 20 min from motivated staff',
    declineEffect: { type: 'rep', amount: -8 },
    declineSummary: '-8 rep, staff morale drops.',
    weight: 16,
  },
  {
    id: 'ipo_rumor',
    title: 'IPO Rumor',
    emoji: '📊',
    situation: 'Rumors of an IPO are spreading. Fuel the speculation for a short-term stock boost or deny?',
    acceptLabel: '✓ FUEL THE RUMOR',
    declineLabel: '✗ DENY EVERYTHING',
    acceptEffect: { type: 'cash_mult_ips', ipsMinutes: 15 },
    acceptSummary: 'Stock excitement yields quick cash. -8 rep.',
    declineEffect: { type: 'rep', amount: 5 },
    declineSummary: '+5 rep for transparency.',
    weight: 18,
  },
  {
    id: 'research_bid',
    title: 'Research Acquisition',
    emoji: '🔬',
    situation: 'A failing startup is offering their research data for a quick sale before they shut down.',
    acceptLabel: '✓ BUY THE DATA',
    declineLabel: '✗ DEVELOP IN-HOUSE',
    acceptEffect: { type: 'xp', amount: 3000 },
    acceptSummary: 'Research data acquired: +3000 XP',
    declineEffect: { type: 'income_boost', mult: 1.1, durationMin: 60 },
    declineSummary: '+10% income for 1 hour from in-house R&D',
    weight: 15,
  },
];

const totalWeight = CEO_EVENTS.reduce((s, e) => s + e.weight, 0);

export function drawCeoEvent(excludeIds: string[]): CeoEventDef | null {
  const pool = CEO_EVENTS.filter(e => !excludeIds.includes(e.id));
  if (pool.length === 0) return null;
  const poolWeight = pool.reduce((s, e) => s + e.weight, 0);
  let roll = Math.random() * poolWeight;
  for (const ev of pool) {
    roll -= ev.weight;
    if (roll <= 0) return ev;
  }
  return pool[0];
}

export const CEO_EVENT_MIN_INTERVAL_SEC = 480;  // at least 8 min between events
export const CEO_EVENT_FIRE_CHANCE      = 0.04; // 4% chance per check (every 10s)
