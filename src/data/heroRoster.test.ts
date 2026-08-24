import { readFileSync } from 'fs';
import { join } from 'path';
import { rosterContributions, activeBays, heroRanking, suggestSwap } from './heroRoster';
import {
  HERO_CATALOG, HERO_BY_ID, heroStatsAt, heroPowerOf, poolOdds, rollHeroId,
  heroAttackBonus, heroDefenseBonus, heroHealthBonus,
  HERO_BONUS_CAP, MAX_ACTIVE_HEROES, MAX_STAR, MAX_HERO_LEVEL,
  heroLevelUpCost, heroLevelUpCostRange, RECRUIT_COST, SHARDS_PER_PULL,
  RECRUIT_SHARD_COST, HERO_LEVEL_COST_GROWTH,
  type HeroOwned, type HeroRarity, type RecruitPool,
} from './heroes';

const own = (o: Record<string, [number, number]>): Record<string, HeroOwned> =>
  Object.fromEntries(Object.entries(o).map(([id, [level, star]]) => [id, { level, star }]));

describe('rosterContributions', () => {
  it('attributes the bonus to the heroes producing it', () => {
    const owned = own({ colossus: [1, 0], whisper: [1, 0] });
    const rows = rosterContributions(['colossus', 'whisper'], owned);
    expect(rows.map(r => r.id)).toEqual(['colossus', 'whisper']);
    // Whisper is the attacker of the two, Colossus the wall — the shares must
    // say so rather than splitting the total evenly.
    const w = rows.find(r => r.id === 'whisper')!;
    const c = rows.find(r => r.id === 'colossus')!;
    expect(w.attack).toBeGreaterThan(c.attack);
    expect(c.defense).toBeGreaterThan(w.defense);
  });

  /**
   * The rule this module exists to hold. `heroAttackBonus()` clamps the roster
   * total at HERO_BONUS_CAP, so raw stat/baseline shares would add up to more
   * than the total printed above them on the same panel.
   */
  it('sums to exactly the capped total the roster panel shows', () => {
    // A maxed legendary roster — enough to push past the cap.
    const owned = own({
      colossus: [MAX_HERO_LEVEL, MAX_STAR],
      whisper: [MAX_HERO_LEVEL, MAX_STAR],
      vega: [MAX_HERO_LEVEL, MAX_STAR],
    });
    const ids = ['colossus', 'whisper', 'vega'];
    const rows = rosterContributions(ids, owned);

    const sum = (k: 'attack' | 'defense' | 'health') => rows.reduce((n, r) => n + r[k], 0);
    expect(sum('attack')).toBeCloseTo(heroAttackBonus(ids, owned), 6);
    expect(sum('defense')).toBeCloseTo(heroDefenseBonus(ids, owned), 6);
    expect(sum('health')).toBeCloseTo(heroHealthBonus(ids, owned), 6);
  });

  it('still sums to the total when the cap is nowhere near binding', () => {
    const owned = own({ twotime: [1, 0] });
    const rows = rosterContributions(['twotime'], owned);
    expect(rows.reduce((n, r) => n + r.attack, 0)).toBeCloseTo(heroAttackBonus(['twotime'], owned), 6);
    expect(rows[0].attack).toBeLessThan(HERO_BONUS_CAP);
  });

  it('ignores equipped ids that are not actually owned', () => {
    expect(rosterContributions(['colossus'], own({}))).toEqual([]);
    expect(rosterContributions(['not-a-hero'], own({ colossus: [1, 0] }))).toEqual([]);
  });

  it('returns nothing for an empty roster rather than throwing', () => {
    expect(rosterContributions([], own({ colossus: [1, 0] }))).toEqual([]);
  });

  it('reports each hero their own power figure', () => {
    const owned = own({ vega: [4, 1] });
    const rows = rosterContributions(['vega'], owned);
    expect(rows[0].power).toBe(heroPowerOf(heroStatsAt(HERO_BY_ID.vega, 4, 1)));
  });
});

describe('activeBays', () => {
  it('always returns exactly the slot count, padding empties with null', () => {
    expect(activeBays(['a'], 3)).toEqual(['a', null, null]);
    expect(activeBays([], MAX_ACTIVE_HEROES)).toEqual([null, null, null]);
  });

  it('never returns more bays than the roster allows', () => {
    expect(activeBays(['a', 'b', 'c', 'd'], 3)).toEqual(['a', 'b', 'c']);
  });
});

describe('heroRanking', () => {
  it('ranks owned heroes strongest first', () => {
    const owned = own({ twotime: [1, 0], colossus: [1, 0], vega: [1, 0] });
    const ranked = heroRanking(owned);
    expect(ranked[0].id).toBe('colossus');
    for (let i = 1; i < ranked.length; i++) {
      expect(ranked[i].power).toBeLessThanOrEqual(ranked[i - 1].power);
    }
  });

  it('skips ids the catalogue no longer defines', () => {
    const owned = { ghost: { level: 5, star: 1 } } as Record<string, HeroOwned>;
    expect(heroRanking(owned)).toEqual([]);
  });
});

describe('suggestSwap', () => {
  it('fills an empty bay before proposing any swap', () => {
    const owned = own({ colossus: [1, 0], twotime: [1, 0] });
    const swap = suggestSwap(['twotime'], owned, 3)!;
    expect(swap.outId).toBeNull();
    expect(swap.inId).toBe('colossus');
    expect(swap.gain).toBeGreaterThan(0);
  });

  it('replaces the weakest hero on the field, not an arbitrary one', () => {
    const owned = own({ colossus: [1, 0], whisper: [1, 0], vega: [1, 0], twotime: [1, 0] });
    const swap = suggestSwap(['whisper', 'vega', 'twotime'], owned, 3)!;
    expect(swap.inId).toBe('colossus');
    expect(swap.outId).toBe('twotime');
  });

  /** Advice that gains nothing teaches the player the panel lies. */
  it('says nothing when the roster is already the best three owned', () => {
    const owned = own({ colossus: [1, 0], whisper: [1, 0], vega: [1, 0], twotime: [1, 0] });
    expect(suggestSwap(['colossus', 'whisper', 'vega'], owned, 3)).toBeNull();
  });

  it('never proposes a swap that only moves power sideways', () => {
    // Two identical rares: swapping one for the other is a no-op.
    const owned = own({ twotime: [3, 0], okafor: [3, 0], volkov: [3, 0], vega: [1, 0] });
    const ranked = heroRanking(owned);
    const active = ranked.slice(0, 3).map(r => r.id);
    const swap = suggestSwap(active, owned, 3);
    if (swap) expect(swap.gain).toBeGreaterThan(0);
  });

  it('says nothing when there is nobody on the bench', () => {
    const owned = own({ colossus: [1, 0] });
    expect(suggestSwap(['colossus'], owned, 3)).toBeNull();
  });

  it('says nothing when the player owns no heroes at all', () => {
    expect(suggestSwap([], own({}), 3)).toBeNull();
  });

  it('accounts for levels, not just rarity — an invested rare can beat a raw epic', () => {
    const owned = own({ twotime: [MAX_HERO_LEVEL, MAX_STAR], wraith: [1, 0] });
    const swap = suggestSwap(['wraith'], owned, 1);
    expect(swap).not.toBeNull();
    expect(swap!.inId).toBe('twotime');
    expect(swap!.outId).toBe('wraith');
  });
});

describe('the catalogue itself', () => {
  it('gives every hero a portrait-worthy identity — id, name, title, blurb', () => {
    for (const h of HERO_CATALOG) {
      expect(h.id).toMatch(/^[a-z]+$/);
      expect(h.name.length).toBeGreaterThan(0);
      expect(h.title.length).toBeGreaterThan(0);
      expect(h.description.length).toBeGreaterThan(10);
    }
  });

  it('has no duplicate hero ids', () => {
    const ids = HERO_CATALOG.map(h => h.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  /**
   * Portraits are the one per-ITEM artwork in the app, so a hero added without
   * one silently falls back to the anonymous bust and ships as a stranger.
   *
   * Read as SOURCE, not imported: `require`-ing the component pulls
   * react-native-svg and the whole RN module graph into this suite, which
   * measured 15 seconds for a single assertion. This is a lint, so it is
   * allowed to behave like one.
   */
  it('has a hand-authored portrait for every hero in the catalogue', () => {
    const src = readFileSync(
      join(__dirname, '..', 'components', 'ui3d', 'HeroPortrait.tsx'), 'utf8',
    );
    for (const h of HERO_CATALOG) {
      expect(src).toContain(`\n  ${h.id}: (`);
    }
  });
});

/**
 * The pools advertised themselves as "weighted toward Epic & Legendary" — a
 * vibe, where the number is the only thing that makes a 6M pull a decision.
 */
describe('poolOdds', () => {
  const pools: RecruitPool[] = ['standard', 'premium'];

  it('publishes a complete distribution for every pool', () => {
    for (const p of pools) {
      const odds = poolOdds(p);
      const sum = odds.rare + odds.epic + odds.legendary;
      expect(sum).toBeCloseTo(1, 9);
      for (const r of ['rare', 'epic', 'legendary'] as HeroRarity[]) {
        expect(odds[r]).toBeGreaterThan(0);
      }
    }
  });

  it('makes the premium pool genuinely better at the top end', () => {
    expect(poolOdds('premium').legendary).toBeGreaterThan(poolOdds('standard').legendary);
    expect(poolOdds('premium').rare).toBeLessThan(poolOdds('standard').rare);
  });

  /** The published number has to be the one the roll actually uses. */
  it('matches what rollHeroId actually produces', () => {
    let seed = 12345;
    const rng = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const counts: Record<HeroRarity, number> = { rare: 0, epic: 0, legendary: 0 };
    const N = 20000;
    for (let i = 0; i < N; i++) counts[HERO_BY_ID[rollHeroId('premium', rng)].rarity]++;
    const odds = poolOdds('premium');
    for (const r of ['rare', 'epic', 'legendary'] as HeroRarity[]) {
      expect(counts[r] / N).toBeCloseTo(odds[r], 1);
    }
  });
});

/**
 * ⚠️ HERO COSTS ARE PRICED AGAINST THE PROPERTY LADDER.
 *
 * These shipped so cheap that maxing a LEGENDARY hero cost ~$726M — less than a
 * single Casino manager ($2B) on an economy whose top property is $30T. Heroes
 * are the game's largest combat multiplier (+75% attack AND defense AND health,
 * army-wide), so that made the whole system a rounding error to buy out.
 *
 * These assert the BAND and the SHAPE, never the exact figures, so the numbers
 * stay tunable and can only fall out of the band deliberately.
 */
describe('hero cost economy', () => {
  const rarities: HeroRarity[] = ['rare', 'epic', 'legendary'];
  const maxOut = (r: HeroRarity) => heroLevelUpCostRange(r, 1, MAX_HERO_LEVEL);

  it('prices maxing a hero in the top-property band, not the mid-tier one', () => {
    // A Casino manager is $2B and a Megayacht is $30B. Maxing a hero must be a
    // late-game project, not an incidental purchase.
    expect(maxOut('rare')).toBeGreaterThan(2e9);
    expect(maxOut('epic')).toBeGreaterThan(2e10);
    expect(maxOut('legendary')).toBeGreaterThan(1e11);
  });

  it('keeps rarity strictly ordered at every single level', () => {
    for (let l = 1; l < MAX_HERO_LEVEL; l++) {
      expect(heroLevelUpCost('epic', l)).toBeGreaterThan(heroLevelUpCost('rare', l));
      expect(heroLevelUpCost('legendary', l)).toBeGreaterThan(heroLevelUpCost('epic', l));
    }
  });

  /**
   * Raising only the base shifts the curve and leaves the LAST levels — the ones
   * that actually reach the +75% cap — as cheap relative to the first as before.
   * The exponent is what makes level 19 feel different from level 2.
   */
  it('makes the final level cost far more than the first', () => {
    for (const r of rarities) {
      const first = heroLevelUpCost(r, 1);
      const last  = heroLevelUpCost(r, MAX_HERO_LEVEL - 1);
      expect(last / first).toBeGreaterThan(100);
    }
    expect(HERO_LEVEL_COST_GROWTH).toBeGreaterThanOrEqual(1.35);
  });

  /**
   * A pull is 3 shards of ONE rolled hero and it takes 10 of a SPECIFIC hero to
   * recruit them, so the number that matters is expected cash to land a given
   * hero — not the sticker price on the button.
   */
  it('makes chasing a specific legendary cost billions, not millions', () => {
    const countByRarity = HERO_CATALOG.reduce((acc, h) => {
      acc[h.rarity] = (acc[h.rarity] ?? 0) + 1; return acc;
    }, {} as Record<HeroRarity, number>);

    const expectedCash = (pool: RecruitPool, r: HeroRarity) => {
      const perPull = poolOdds(pool)[r] / countByRarity[r];
      const pulls = Math.ceil(RECRUIT_SHARD_COST / SHARDS_PER_PULL) / perPull;
      return pulls * RECRUIT_COST[pool];
    };

    expect(expectedCash('premium', 'legendary')).toBeGreaterThan(5e9);
    expect(expectedCash('standard', 'rare')).toBeGreaterThan(2.5e8);
  });

  it('charges more per premium pull than per standard pull', () => {
    expect(RECRUIT_COST.premium).toBeGreaterThan(RECRUIT_COST.standard);
  });
});
