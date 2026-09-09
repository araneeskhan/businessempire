export type PowerCardRarity = 'common' | 'rare' | 'epic' | 'legendary';

export type PowerCardEffect =
  | { type: 'income_boost'; mult: number; durationMin: number }
  | { type: 'cash_bonus'; ipsMinutes: number }
  | { type: 'rep_boost'; amount: number }
  | { type: 'stock_pump'; pct: number }
  | { type: 'prestige_token'; count: number }
  | { type: 'research_skip' }
  | { type: 'clear_debt' }
  | { type: 'venture_jackpot' }
  | { type: 'dividend_flood' }
  | { type: 'xp_boost'; amount: number };

/**
 * ⚠️ No `emoji`. It was drawn through `EmojiIcon`, which resolves an emoji to a
 * `theme/icons` key — mostly `createImageGameIcon` BITMAPS rendered at 2.4× the
 * requested size, so a 52px request painted a 125px picture out of a 104px slot.
 *
 * The card wears its EFFECT instead (`CARD_GLYPH` in PowerCardModal, exhaustive
 * over `PowerCardEffect['type']`). That is what a player needs off the medallion
 * — is this cash, a multiplier, or XP — and the name is printed right beside it.
 */
export interface PowerCardDef {
  id: string;
  name: string;
  rarity: PowerCardRarity;
  description: string;
  effect: PowerCardEffect;
  weight: number;
}

export const RARITY_COLOR: Record<PowerCardRarity, string> = {
  common:    '#8888AA',
  rare:      '#6C63FF',
  epic:      '#FF4DB8',
  legendary: '#FFD700',
};

export const RARITY_GLOW: Record<PowerCardRarity, string> = {
  common:    '#8888AA30',
  rare:      '#6C63FF40',
  epic:      '#FF4DB840',
  legendary: '#FFD70050',
};

export const POWER_CARDS: PowerCardDef[] = [
  // ── COMMON (weight 50 each) ───────────────────────────────────────────────
  { id: 'lucky_cash',    name: 'Lucky Break',         rarity: 'common',    description: 'Earn 5 minutes of income instantly.',              weight: 50, effect: { type: 'cash_bonus', ipsMinutes: 5 } },
  { id: 'morale',        name: 'Team Morale',         rarity: 'common',    description: 'Your reputation rises by 8 points.',               weight: 50, effect: { type: 'rep_boost', amount: 8 } },
  { id: 'mini_boost',    name: 'Coffee Rush',         rarity: 'common',    description: '1.2× income for 3 minutes.',                       weight: 50, effect: { type: 'income_boost', mult: 1.2, durationMin: 3 } },
  { id: 'xp_burst',      name: 'Learning Spree',      rarity: 'common',    description: 'Gain 800 XP instantly.',                           weight: 50, effect: { type: 'xp_boost', amount: 800 } },
  { id: 'small_pump',    name: 'Market Whisper',      rarity: 'common',    description: 'All your stocks rise 8%.',                         weight: 50, effect: { type: 'stock_pump', pct: 0.08 } },

  // ── RARE (weight 25 each) ─────────────────────────────────────────────────
  { id: 'cash_rain',     name: 'Cash Rain',           rarity: 'rare',      description: 'Earn 15 minutes of income instantly.',             weight: 25, effect: { type: 'cash_bonus', ipsMinutes: 15 } },
  { id: 'good_press',    name: 'Good Press',          rarity: 'rare',      description: 'Reputation +20 points.',                           weight: 25, effect: { type: 'rep_boost', amount: 20 } },
  { id: 'power_hour',    name: 'Power Hour',          rarity: 'rare',      description: '1.5× income for 5 minutes.',                         weight: 25, effect: { type: 'income_boost', mult: 1.5, durationMin: 5 } },
  { id: 'bull_run',      name: 'Bull Run',            rarity: 'rare',      description: 'All your stocks surge 18%.',                       weight: 25, effect: { type: 'stock_pump', pct: 0.18 } },
  { id: 'research_grant',name: 'Research Grant',      rarity: 'rare',      description: 'Complete your active research instantly.',          weight: 25, effect: { type: 'research_skip' } },
  { id: 'xp_mega',       name: 'Business School',     rarity: 'rare',      description: 'Gain 2,500 XP instantly.',                         weight: 25, effect: { type: 'xp_boost', amount: 2500 } },

  // ── EPIC (weight 10 each) ─────────────────────────────────────────────────
  { id: 'money_storm',   name: 'Money Storm',         rarity: 'epic',      description: 'Earn 30 minutes of income instantly.',             weight: 10, effect: { type: 'cash_bonus', ipsMinutes: 30 } },
  { id: 'celebrity',     name: 'Celebrity Endorsement', rarity: 'epic',     description: 'Reputation rockets up +35 points.',                weight: 10, effect: { type: 'rep_boost', amount: 35 } },
  { id: 'turbo',         name: 'Turbo Mode',          rarity: 'epic',      description: '1.8× income for 10 minutes.',                        weight: 10, effect: { type: 'income_boost', mult: 1.8, durationMin: 10 } },
  { id: 'market_pump',   name: 'Market Manipulation', rarity: 'epic',      description: 'All stocks explode +30%.',                         weight: 10, effect: { type: 'stock_pump', pct: 0.30 } },
  { id: 'debt_clear',    name: 'Debt Forgiveness',    rarity: 'epic',      description: 'All your active loans are wiped clean.',           weight: 10, effect: { type: 'clear_debt' } },
  { id: 'venture_win',   name: 'Venture Jackpot',     rarity: 'epic',      description: 'All active ventures succeed at max return.',       weight: 10, effect: { type: 'venture_jackpot' } },

  // ── LEGENDARY (weight 3 each) ─────────────────────────────────────────────
  { id: 'golden_hour',   name: 'Golden Hour',         rarity: 'legendary', description: '2.5× income for 15 minutes. Make it count.',         weight: 3,  effect: { type: 'income_boost', mult: 2.5, durationMin: 15 } },
  { id: 'miracle_cash',  name: 'Windfall',            rarity: 'legendary', description: 'Earn 60 minutes of income. One hour, gifted.',      weight: 3,  effect: { type: 'cash_bonus', ipsMinutes: 60 } },
  { id: 'prestige_gem',  name: 'Prestige Crystal',    rarity: 'legendary', description: 'Receive 2 Prestige Tokens immediately.',            weight: 3,  effect: { type: 'prestige_token', count: 2 } },
  { id: 'div_flood',     name: 'Dividend Tsunami',    rarity: 'legendary', description: 'Claim dividends 10× — all stocks pay out big.',    weight: 3,  effect: { type: 'dividend_flood' } },
  { id: 'god_mode',      name: 'Market Monopoly',            rarity: 'legendary', description: '3× income for 5 minutes. Absolute chaos.',        weight: 3,  effect: { type: 'income_boost', mult: 3, durationMin: 5 } },
];

const totalWeight = POWER_CARDS.reduce((s, c) => s + c.weight, 0);

export function drawRandomCard(): PowerCardDef {
  let roll = Math.random() * totalWeight;
  for (const card of POWER_CARDS) {
    roll -= card.weight;
    if (roll <= 0) return card;
  }
  return POWER_CARDS[0];
}

export const CARD_DRAW_INTERVAL_SEC = 3600; // card ready every 1 hour of active play
