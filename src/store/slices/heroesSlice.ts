import type { StateCreator } from 'zustand';
import {
  HERO_BY_ID, RECRUIT_SHARD_COST, EVOLVE_SHARD_COST, LEVEL_CAP_BY_STAR, MAX_STAR,
  MAX_ACTIVE_HEROES, SHARDS_PER_PULL, RECRUIT_COST, RECRUIT_FREE_INTERVAL_SEC,
  heroStatsAt, heroPowerOf, heroLevelUpCostRange,
  heroAttackBonus as _heroAttackBonus, heroDefenseBonus as _heroDefenseBonus, heroHealthBonus as _heroHealthBonus,
  rollHeroId,
  type HeroOwned, type RecruitPool,
} from '../../data/heroes';
import type { GameState } from '../types';

export interface HeroRecruitPull { heroId: string; shards: number; }
export interface HeroRecruitResult { pool: RecruitPool; pulls: HeroRecruitPull[]; }

export interface HeroesSlice {
  heroShards: Record<string, number>;
  heroXp: Record<string, number>;
  ownedHeroes: Record<string, HeroOwned>;
  activeHeroIds: string[];
  nextFreeRecruitAt: Record<RecruitPool, number>;
  /** Last draw's results, for a reveal UI — cleared by the screen once shown. */
  lastHeroRecruitResult: HeroRecruitResult | null;

  // Consumed by armySlice.ownSideMods() and derived.ts's armyPower(), stacking
  // additively alongside the equivalent military-research bonuses.
  heroAttackBonus: () => number;
  heroDefenseBonus: () => number;
  heroHealthBonus: () => number;
  heroPower: (heroId: string) => number;
  totalActiveHeroPower: () => number;

  recruitDraw: (pool: RecruitPool, count: number, free: boolean) => boolean;
  recruitHeroFromShards: (heroId: string) => boolean;
  evolveHero: (heroId: string) => boolean;
  levelUpHero: (heroId: string, levels?: number) => boolean;
  setHeroActive: (heroId: string, active: boolean) => boolean;
  clearHeroRecruitResult: () => void;
}

export const createHeroesSlice: StateCreator<GameState, [], [], HeroesSlice> = (set, get) => ({
  heroShards: {},
  heroXp: {},
  ownedHeroes: {},
  activeHeroIds: [],
  nextFreeRecruitAt: { standard: Date.now(), premium: Date.now() },
  lastHeroRecruitResult: null,

  heroAttackBonus:  () => { 
    const s = get(); 
    let base = _heroAttackBonus(s.activeHeroIds, s.ownedHeroes);
    // Apply Veterancy (+1% per 100 XP)
    let vetMult = 0;
    for (const hid of s.activeHeroIds) {
       vetMult += Math.floor((s.heroXp?.[hid] ?? 0) / 100) * 0.01;
    }
    return base * (1 + vetMult);
  },
  heroDefenseBonus: () => { const s = get(); return _heroDefenseBonus(s.activeHeroIds, s.ownedHeroes); },
  heroHealthBonus:  () => { 
    const s = get(); 
    let base = _heroHealthBonus(s.activeHeroIds, s.ownedHeroes);
    // Apply Veterancy (+1% per 100 XP)
    let vetMult = 0;
    for (const hid of s.activeHeroIds) {
       vetMult += Math.floor((s.heroXp?.[hid] ?? 0) / 100) * 0.01;
    }
    return base * (1 + vetMult);
  },

  heroPower: (heroId) => {
      const s = get();
      const def = HERO_BY_ID[heroId];
      const owned = s.ownedHeroes[heroId];
      if (!def || !owned) return 0;
      let power = heroPowerOf(heroStatsAt(def, owned.level, owned.star));
      const vetLevel = Math.floor((s.heroXp?.[heroId] ?? 0) / 100);
      return power * (1 + vetLevel * 0.01);
    },

  totalActiveHeroPower: () => {
    const s = get();
    return s.activeHeroIds.reduce((sum, id) => sum + s.heroPower(id), 0);
  },

  // ── Recruitment ────────────────────────────────────────────────────────────
  recruitDraw: (pool, count, free) => {
    const s = get();
    const n = Math.max(1, Math.floor(count));

    if (free) {
      // A free pull is exactly one hero — never bundled into a x10.
      if (n !== 1) return false;
      if (Date.now() < (s.nextFreeRecruitAt[pool] ?? 0)) return false;
    } else {
      const cost = RECRUIT_COST[pool] * n;
      if (s.money.lt(cost)) return false;
    }

    const pulls: HeroRecruitPull[] = [];
    const shardsDelta: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const heroId = rollHeroId(pool);
      shardsDelta[heroId] = (shardsDelta[heroId] ?? 0) + SHARDS_PER_PULL;
      pulls.push({ heroId, shards: SHARDS_PER_PULL });
    }

    set(st => {
      const heroShards = { ...st.heroShards };
      for (const [id, amt] of Object.entries(shardsDelta)) heroShards[id] = (heroShards[id] ?? 0) + amt;
      return {
        heroShards,
        money: free ? st.money : st.money.subtract(RECRUIT_COST[pool] * n),
        nextFreeRecruitAt: free
          ? { ...st.nextFreeRecruitAt, [pool]: Date.now() + RECRUIT_FREE_INTERVAL_SEC[pool] * 1000 }
          : st.nextFreeRecruitAt,
        lastHeroRecruitResult: { pool, pulls },
      };
    });
    if (!free) {
      get()._logTx('hero_recruit', `${pool === 'premium' ? 'Premium' : 'Standard'} Recruitment ×${n}`, -(RECRUIT_COST[pool] * n));
    }
    return true;
  },

  // ── Collection progression ──────────────────────────────────────────────────
    recruitHeroFromShards: (heroId) => {
    const s = get();
    const def = HERO_BY_ID[heroId];
    if (!def) return false;
    if (s.ownedHeroes[heroId]) return false;
    if ((s.heroShards[heroId] ?? 0) < RECRUIT_SHARD_COST) return false;

    set(st => {
      st.logChronicleEvent({
        message: `${def.name} joined the roster.`,
        glyph: 'star',
        material: 'gold',
        tab: 'HQ',
      });
      return {
        heroShards: { ...st.heroShards, [heroId]: (st.heroShards[heroId] ?? 0) - RECRUIT_SHARD_COST },
        ownedHeroes: { ...st.ownedHeroes, [heroId]: { level: 1, star: 0 } },
      };
    });
    return true;
  },

  evolveHero: (heroId) => {
    const s = get();
    const owned = s.ownedHeroes[heroId];
    if (!owned || owned.star >= MAX_STAR) return false;
    const cost = EVOLVE_SHARD_COST[owned.star];
    if ((s.heroShards[heroId] ?? 0) < cost) return false;

    set(st => ({
      heroShards: { ...st.heroShards, [heroId]: (st.heroShards[heroId] ?? 0) - cost },
      ownedHeroes: { ...st.ownedHeroes, [heroId]: { ...owned, star: owned.star + 1 } },
    }));
    return true;
  },

  levelUpHero: (heroId, levels = 1) => {
    const s = get();
    const def = HERO_BY_ID[heroId];
    const owned = s.ownedHeroes[heroId];
    if (!def || !owned) return false;

    const cap = LEVEL_CAP_BY_STAR[owned.star];
    const target = Math.min(cap, owned.level + Math.max(1, Math.floor(levels)));
    if (target <= owned.level) return false;

    const cost = heroLevelUpCostRange(def.rarity, owned.level, target);
    if (s.money.lt(cost)) return false;

    set(st => ({
      money: st.money.subtract(cost),
      ownedHeroes: { ...st.ownedHeroes, [heroId]: { ...owned, level: target } },
    }));
    return true;
  },

  setHeroActive: (heroId, active) => {
    const s = get();
    if (!s.ownedHeroes[heroId]) return false;
    const already = s.activeHeroIds.includes(heroId);

    if (active) {
      if (already) return true;
      if (s.activeHeroIds.length >= MAX_ACTIVE_HEROES) return false;
      set(st => ({ activeHeroIds: [...st.activeHeroIds, heroId] }));
    } else {
      if (!already) return true;
      set(st => ({ activeHeroIds: st.activeHeroIds.filter(id => id !== heroId) }));
    }
    return true;
  },

  clearHeroRecruitResult: () => set({ lastHeroRecruitResult: null }),
});
