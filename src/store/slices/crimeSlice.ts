import type { StateCreator } from 'zustand';
import { Decimal, D } from '../../lib/num';
import { CRIME_CATALOG, calcSuccessRate, calcBailCost, calcLawyerCost } from '../../data/crimes';
import { CREW_CATALOG } from '../../data/crewMembers';
import { CRIME_ITEMS, CRAFTED_ITEMS, CONSUMABLES, getItemById } from '../../data/crimeItems';
import { TRAINING_CATALOG } from '../../data/crimeTraining';
import { CORRUPT_OFFICIALS } from '../../data/corruptOfficials';
import { FRONT_CATALOG } from '../../data/frontBusinesses';
import type { GameState } from '../types';

export interface CrimeSlice {
  crimeStats: { strength: number; iq: number; agility: number; charisma: number };
  crimeEnergy: number;
  crimeMaxEnergy: number;
  lastEnergyRegen: number;
  dirtyMoney: number;
  totalDirtyEarned: number;
  wantedLevel: number;         // 0–5
  lastWantedDecay: number;
  infamy: number;
  bustUntil: number;           // timestamp; 0 = free
  lastBustedCrimeId: string;   // crime that caused the current/last bust
  activeTraining: { courseId: string; completesAt: number; injuryRisk: boolean } | null;
  crimeInventory: { itemId: string; qty: number }[];
  hiredCrew: string[];
  crimeProficiency: Record<string, number>;    // crimeId → 0–1 normalised xp
  policeIntel: Record<string, number>;         // crimeId → how many times they've seen you
  crimeTimeline: { crimeId: string; success: boolean; payout: number; failCost?: number; t: number; emoji: string }[];
  witnessWindow: number;                       // timestamp by which to deal with witnesses (0 = none)
  witnessCount: number;
  witnessPayout: number;                       // payout of the crime that spotted these witnesses — dealWithWitness's cost is based on THIS, never "whatever crime happened most recently"
  lastFreeWitnessPay: number;                  // timestamp of last Master Manipulator free witness payoff (0 = never used)
  bribedOfficials: string[];
  totalCrimeEarnings: number;
  statBoostExpiry: { strength: number; iq: number; agility: number; charisma: number };
  statBoostAmount: { strength: number; iq: number; agility: number; charisma: number };
  lastCrimeTick: number;
  ownedStreetGear: string[];
  unlockedInfamyPerks: string[];
  assignedCrew: Record<string, string>;           // crewId → crimeId
  crewLastRun: Record<string, number>;            // crewId → last auto-run timestamp (ms)
  offlineCrimeReport: {
    runs: { crewId: string; crimeId: string; count: number; successes: number; payout: number }[];
    totalEarned: number;
    heatGained: number;
    gapSeconds: number;
  } | null;

  attemptCrime: (crimeId: string, deployedCrew: string[]) => { success: boolean; payout: number; loot: { itemId: string; qty: number }[]; message: string; cooldownMin: number; dirty: number; clean: number; xpGained: number; witnessed: boolean; witnessCount: number; finePaid: number; dirtyLost: number; repLost: number; heatGained: number; outcome: 'success' | 'busted' | 'slipped' | 'blocked' };
  launderMoney: (amount: number) => boolean;
  launderViaFronts: (amount: number) => boolean;
  hireCrew: (crewId: string) => boolean;
  fireCrew: (crewId: string) => void;
  assignCrewToCrime: (crewId: string, crimeId: string) => void;
  unassignCrew: (crewId: string) => void;
  tickAssignedCrew: () => void;
  dismissOfflineCrimeReport: () => void;
  startCrimeTraining: (courseId: string) => boolean;
  rushCrimeTraining: () => boolean;
  checkCrimeTraining: () => void;
  dealWithWitness: (method: 'pay' | 'intimidate' | 'ignore') => void;
  bribeOfficial: (officialId: string) => boolean;
  sellLootItem: (itemId: string, qty: number) => boolean;
  craftItems: (itemId: string) => boolean;
  postBail: () => boolean;
  lawyerUp: () => boolean;
  useConsumable: (consumableId: string) => boolean;
  upgradeMaxEnergy: () => boolean;
  goDark: () => boolean;
  buyStreetGear: (gearId: string) => boolean;
  purchaseInfamyPerk: (perkId: string) => boolean;
  haggleLootItem: (itemId: string) => { success: boolean; newPrice: number; bust: boolean };
  tickCrime: () => void;
}

export const createCrimeSlice: StateCreator<GameState, [], [], CrimeSlice> = (set, get) => ({
  crimeStats: { strength: 0, iq: 0, agility: 0, charisma: 0 },
  crimeEnergy: 10,
  crimeMaxEnergy: 10,
  lastEnergyRegen: Date.now(),
  dirtyMoney: 0,
  totalDirtyEarned: 0,
  wantedLevel: 0,
  lastWantedDecay: Date.now(),
  infamy: 0,
  bustUntil: 0,
  lastBustedCrimeId: '',
  activeTraining: null,
  crimeInventory: [],
  hiredCrew: [],
  crimeProficiency: {},
  policeIntel: {},
  crimeTimeline: [],
  witnessWindow: 0,
  witnessCount: 0,
  witnessPayout: 0,
  lastFreeWitnessPay: 0,
  bribedOfficials: [],
  totalCrimeEarnings: 0,
  statBoostExpiry: { strength: 0, iq: 0, agility: 0, charisma: 0 },
  statBoostAmount: { strength: 0, iq: 0, agility: 0, charisma: 0 },
  lastCrimeTick: Date.now(),
  ownedStreetGear: [],
  unlockedInfamyPerks: [],
  assignedCrew: {},
  crewLastRun: {},
  offlineCrimeReport: null,

  attemptCrime: (crimeId, deployedCrew) => {
    const state = get();
    const now   = Date.now();
    const def   = CRIME_CATALOG.find(c => c.id === crimeId);
    const BLOCKED = (message: string) => ({ success: false, payout: 0, loot: [] as { itemId: string; qty: number }[], message, cooldownMin: 0, dirty: 0, clean: 0, xpGained: 0, witnessed: false, witnessCount: 0, finePaid: 0, dirtyLost: 0, repLost: 0, heatGained: 0, outcome: 'blocked' as const });
    if (!def) return BLOCKED('Crime not found.');

    // Busted check
    if (state.bustUntil > now) return BLOCKED('You\'re locked up!');

    // Energy check
    if (state.crimeEnergy < def.energyCost) return BLOCKED('Not enough energy.');

    // Stat requirement check
    const effectiveStats = {
      strength: state.crimeStats.strength + (state.statBoostExpiry.strength > now ? state.statBoostAmount.strength : 0),
      iq:       state.crimeStats.iq       + (state.statBoostExpiry.iq       > now ? state.statBoostAmount.iq       : 0),
      agility:  state.crimeStats.agility  + (state.statBoostExpiry.agility  > now ? state.statBoostAmount.agility  : 0),
      charisma: state.crimeStats.charisma + (state.statBoostExpiry.charisma > now ? state.statBoostAmount.charisma : 0),
    };
    if (effectiveStats.strength < def.minStrength || effectiveStats.iq < def.minIQ ||
        effectiveStats.agility < def.minAgility || effectiveStats.charisma < def.minCharisma) {
      return BLOCKED('Your stats aren\'t high enough.');
    }

    // Crew bonus — only crew deployed AND hired
    const validCrew = [...new Set(deployedCrew)].filter(id => state.hiredCrew.includes(id) && !state.plannedOperation?.crew.includes(id));
    let crewBonus = 0;
    for (const crewId of validCrew) {
      const cm = CREW_CATALOG.find(c => c.id === crewId);
      if (!cm) continue;
      const isSpecial = cm.specialTiers.includes(def.tier);
      crewBonus += cm.successBonus * (isSpecial ? 2 : 1);
    }

    // Stat Perks — real mechanical effects unlocked at crimeStats thresholds,
    // matching the "Stat Perks" list shown in CrimeScreen's Overview tab.
    // Higher tier of the same stat replaces the lower tier, it doesn't stack.
    const { strength: str, iq, agility, charisma: cha } = state.crimeStats;
    const statPerkPayoutMult =
      def.primaryStat === 'strength' ? (str >= 10 ? 1.15 : str >= 5 ? 1.05 : 1)
      : def.primaryStat === 'iq'       ? (iq  >= 10 ? 1.15 : iq  >= 5 ? 1.05 : 1)
      : def.primaryStat === 'charisma' ? (cha >= 10 ? 1.10 : 1)
      : 1;
    // Ghost Runner / Shadow Step: better odds of slipping away instead of getting busted on a fail.
    const statPerkBustChanceCut = agility >= 10 ? 0.20 : agility >= 5 ? 0.10 : 0;
    // Cyber Phantom: shorter lockout if busted anyway.
    const statPerkCooldownMult = iq >= 10 ? 0.8 : 1;
    // Shadow Step: a failed crime doesn't cost you the energy.
    const shadowStepEnergyRefund = agility >= 10;

    // Bribed officials: judge reduces lockout
    const hasDetective = state.bribedOfficials.includes('detective');

    // Proficiency: normalise crimes done → 0–1 (caps at 20 crimes = 1.0)
    const proficiency = Math.min((state.crimeProficiency[crimeId] ?? 0) / 20, 1);

    // Police intel penalty (resets if detective bribed)
    const rawIntel = hasDetective ? 0 : (state.policeIntel[crimeId] ?? 0);

    const successRate = calcSuccessRate(def, effectiveStats, proficiency, rawIntel, state.wantedLevel, crewBonus);
    const roll = Math.random();
    const success = roll < successRate;

    // Crew payout multiplier
    const crewPayoutMult = validCrew.reduce((acc, id) => {
      const cm = CREW_CATALOG.find(c => c.id === id);
      return acc * (cm?.payoutMult ?? 1);
    }, 1);

    // Build result
    const newEnergy = state.crimeEnergy - def.energyCost;
    const newProficiency = { ...state.crimeProficiency, [crimeId]: (state.crimeProficiency[crimeId] ?? 0) + 1 };
    const newIntel = { ...state.policeIntel, [crimeId]: (state.policeIntel[crimeId] ?? 0) + 1 };

    // Wanted level change — cap reduction is data-driven from CORRUPT_OFFICIALS
    // (police_chief's wantedCapReduction), not a separate hardcoded number.
    const baseWanted = success ? def.wantedGain : def.wantedGain + def.wantedGainFail;
    const wantedCapReduction = state.bribedOfficials.reduce((max, id) => {
      const o = CORRUPT_OFFICIALS.find(x => x.id === id);
      return Math.max(max, o?.wantedCapReduction ?? 0);
    }, 0);
    const wantedCap   = 5 - wantedCapReduction;
    const newWanted   = Math.min(wantedCap, state.wantedLevel + baseWanted);

    const newTimeline = [
      { crimeId, success, payout: 0, failCost: 0, t: now, emoji: def.emoji },
      ...state.crimeTimeline,
    ].slice(0, 30);

    get().recordCaseExposure(Math.max(1, Math.round(def.heatGain * (success ? 0.5 : 1))));
    if (success) {
      // Payout — apply infamy perk multipliers
      const infamyPayoutMult = (state.unlockedInfamyPerks ?? []).reduce((m: number, id: string) => {
        if (id === 'street_rep')    return m * 1.10;
        if (id === 'enforcer_rep')  return m * 1.15;
        if (id === 'kingpin')       return m * 1.25;
        return m;
      }, 1);
      const rawPayout = Math.floor(def.cashMin + Math.random() * (def.cashMax - def.cashMin));
      const payout    = Math.floor(rawPayout * crewPayoutMult * infamyPayoutMult * statPerkPayoutMult);
      const dirty     = Math.floor(payout * def.dirtyMoneyRatio);
      const clean     = payout - dirty;

      // Loot rolls
      const loot: { itemId: string; qty: number }[] = [];
      for (const entry of def.lootTable) {
        if (Math.random() < entry.chance) {
          loot.push({ itemId: entry.itemId, qty: 1 });
        }
      }

      // Merge loot into inventory
      const newInventory = [...state.crimeInventory];
      for (const l of loot) {
        const existing = newInventory.find(i => i.itemId === l.itemId);
        if (existing) existing.qty += l.qty;
        else newInventory.push({ ...l });
      }

      // Witnesses are a chance per tier, not a certainty — bigger jobs draw more eyes
      const WITNESS_BY_TIER: Record<string, { chance: number; maxWitnesses: number; windowMin: number }> = {
        petty:      { chance: 0.15, maxWitnesses: 1, windowMin: 20  },
        street:     { chance: 0.30, maxWitnesses: 2, windowMin: 45  },
        organized:  { chance: 0.45, maxWitnesses: 3, windowMin: 90  },
        elite:      { chance: 0.60, maxWitnesses: 3, windowMin: 120 },
      };
      const wt = WITNESS_BY_TIER[def.tier] ?? WITNESS_BY_TIER.petty;
      const spotted = Math.random() < wt.chance;
      const witnessCount  = spotted ? Math.floor(Math.random() * wt.maxWitnesses) + 1 : 0;
      const witnessWindow = spotted ? now + wt.windowMin * 60_000 : 0;

      newTimeline[0].payout = payout;
      set(s => ({
        crimeEnergy:        newEnergy,
        lastEnergyRegen:    state.crimeEnergy === state.crimeMaxEnergy ? now : state.lastEnergyRegen,
        money:              s.money.add(clean),
        totalEarned:        s.totalEarned.add(payout),
        dirtyMoney:         s.dirtyMoney + dirty,
        totalDirtyEarned:   s.totalDirtyEarned + dirty,
        totalCrimeEarnings: s.totalCrimeEarnings + payout,
        infamy:             s.infamy + def.infamyGain,
        xp:                 s.xp + def.xpGain,
        wantedLevel:        newWanted,
        crimeProficiency:   newProficiency,
        policeIntel:        newIntel,
        crimeInventory:     newInventory,
        witnessWindow:      spotted ? witnessWindow : s.witnessWindow,
        witnessCount:       spotted ? witnessCount : s.witnessCount,
        witnessPayout:      spotted ? payout : s.witnessPayout,
        crimeTimeline:      newTimeline,
        // heat is declared/owned by undergroundSlice.ts; crime, transportation and
        // underground all write to it.
        heat:               Math.min(100, s.heat + def.heatGain * ((state.unlockedInfamyPerks ?? []).includes('ghost_protocol') ? 0.75 : 1)),
      }));
      return { success: true, payout, loot, message: 'Success! You got away clean.', cooldownMin: 0, dirty, clean, xpGained: def.xpGain, witnessed: spotted, witnessCount, finePaid: 0, dirtyLost: 0, repLost: 0, heatGained: def.heatGain, outcome: 'success' as const };

    } else {
      // Fail: bust is a risk, not a certainty — heat from the botched job plus
      // your wanted level determine whether the cops actually grab you
      const bustChance = Math.max(0.05, Math.min(0.85, 0.35 + state.wantedLevel * 0.10) - statPerkBustChanceCut);
      const gotBusted  = Math.random() < bustChance;
      // Shadow Step: a failed crime (busted or slipped) doesn't cost you the energy.
      const failEnergy = shadowStepEnergyRefund ? state.crimeEnergy : newEnergy;

      if (gotBusted) {
        // Data-driven from CORRUPT_OFFICIALS' bustCooldownMult — every bribed
        // official who declares one stacks, instead of a single hardcoded
        // judge-only check duplicating what the data already says.
        const officialCooldownMult = state.bribedOfficials.reduce((m, id) => {
          const o = CORRUPT_OFFICIALS.find(x => x.id === id);
          return m * (o?.bustCooldownMult ?? 1);
        }, 1);
        const ironWillMult = (state.unlockedInfamyPerks ?? []).includes('iron_will') ? 0.6 : 1;
        const rawCoolMin  = def.failCooldownMin + Math.random() * (def.failCooldownMax - def.failCooldownMin);
        const cooldownMin = Math.floor(rawCoolMin * officialCooldownMult * ironWillMult * statPerkCooldownMult);
        const bustUntil   = now + cooldownMin * 60_000;

        // Fine: 5% of current clean money + 3× crime's max payout
        const bustFine         = Math.floor(state.money.toNumber() * 0.05 + def.cashMax * 3);
        // Confiscate 20% of dirty money on arrest
        const dirtyConfiscated = Math.floor(state.dirtyMoney * 0.20);
        // Reputation hit scales with crime tier
        const tierRepHit: Record<string, number> = { petty: 5, street: 10, organized: 18, elite: 28 };
        const repHit           = tierRepHit[def.tier] ?? 8;

        const bustTimeline = [
          { crimeId, success: false, payout: 0, failCost: bustFine + dirtyConfiscated, t: now, emoji: def.emoji },
          ...state.crimeTimeline,
        ].slice(0, 30);
        set((s: GameState) => ({
          crimeEnergy:      failEnergy,
          lastEnergyRegen:  state.crimeEnergy === state.crimeMaxEnergy ? now : state.lastEnergyRegen,
          bustUntil,
          lastBustedCrimeId: crimeId,
          wantedLevel:      newWanted,
          money:            Decimal.max(D(0), s.money.subtract(bustFine)),
          dirtyMoney:       Math.max(0, s.dirtyMoney - dirtyConfiscated),
          reputation:       Math.max(0, s.reputation - repHit),
          infamy:           s.infamy + Math.floor(def.infamyGain * 0.3),
          xp:               s.xp + Math.floor(def.xpGain * 0.2),
          crimeProficiency: newProficiency,
          policeIntel:      newIntel,
          crimeTimeline:    bustTimeline,
          heat:             Math.min(100, s.heat + def.heatGain * 1.5),
        }));
        return { success: false, payout: 0, loot: [], message: `Busted! Fined, ${cooldownMin}m lockout.`, cooldownMin, dirty: 0, clean: 0, xpGained: Math.floor(def.xpGain * 0.2), witnessed: false, witnessCount: 0, finePaid: bustFine, dirtyLost: dirtyConfiscated, repLost: repHit, heatGained: def.heatGain * 1.5, outcome: 'busted' as const };
      }

      // Slipped away — no lockout, but the botched job costs money (damages, bribes)
      // and some reputation damage from being spotted
      const slipFine  = Math.floor(def.cashMax * 0.75);
      const slipRepHit: Record<string, number> = { petty: 2, street: 4, organized: 8, elite: 14 };
      const slipRep   = slipRepHit[def.tier] ?? 3;

      const slipTimeline = [
        { crimeId, success: false, payout: 0, failCost: slipFine, t: now, emoji: def.emoji },
        ...state.crimeTimeline,
      ].slice(0, 30);
      set((s: GameState) => ({
        crimeEnergy:      failEnergy,
        lastEnergyRegen:  state.crimeEnergy === state.crimeMaxEnergy ? now : state.lastEnergyRegen,
        wantedLevel:      newWanted,
        money:            Decimal.max(D(0), s.money.subtract(slipFine)),
        reputation:       Math.max(0, s.reputation - slipRep),
        infamy:           s.infamy + Math.floor(def.infamyGain * 0.3),
        xp:               s.xp + Math.floor(def.xpGain * 0.2),
        crimeProficiency: newProficiency,
        policeIntel:      newIntel,
        crimeTimeline:    slipTimeline,
        heat:             Math.min(100, s.heat + def.heatGain * 0.8),
      }));
      return { success: false, payout: 0, loot: [], message: 'Slipped away — but it cost you.', cooldownMin: 0, dirty: 0, clean: 0, xpGained: Math.floor(def.xpGain * 0.2), witnessed: false, witnessCount: 0, finePaid: slipFine, dirtyLost: 0, repLost: slipRep, heatGained: def.heatGain * 0.8, outcome: 'slipped' as const };
    }
  },

  launderMoney: (amount) => {
    const state = get();
    if (amount <= 0 || state.dirtyMoney < amount) return false;

    // Base fee: 20%, reduced by mayor's bribe (data-driven from CORRUPT_OFFICIALS' launderCostReduction) and black market territories
    const mayorBribe = state.bribedOfficials.reduce((max, id) => {
      const o = CORRUPT_OFFICIALS.find(x => x.id === id);
      return Math.max(max, o?.launderCostReduction ?? 0);
    }, 0);
    const baseFee    = 0.20 - mayorBribe;
    const fee        = Math.floor(amount * baseFee);
    const cleaned    = amount - fee;

    set(s => ({
      dirtyMoney: s.dirtyMoney - amount,
      money:      s.money.add(cleaned),
      totalEarned: s.totalEarned.add(cleaned),
    }));
    get()._logTx('launder', 'Money laundered', cleaned);
    return true;
  },

  // Writes to `ownedFronts`, which is declared/owned by legalTaxSlice.ts.
  launderViaFronts: (amount: number) => {
    const s = get();
    if (amount <= 0 || s.dirtyMoney < amount) return false;
    type FrontEntry = { level: number; launderUsedToday: number; lastDayReset: number };
    const now = Date.now();
    const newFronts = { ...s.ownedFronts } as Record<string, FrontEntry>;
    // Calculate total remaining cap across all owned fronts
    let remaining = 0;
    for (const [id, f] of Object.entries(newFronts) as [string, FrontEntry][]) {
      const def = FRONT_CATALOG.find(fd => fd.id === id);
      if (!def) continue;
      const reset = now - f.lastDayReset >= 24 * 60 * 60 * 1000;
      const used = reset ? 0 : f.launderUsedToday;
      const cap = def.launderCapPerDay * f.level;
      remaining += Math.max(0, cap - used);
    }
    if (remaining <= 0 || Object.keys(newFronts).length === 0) return false;
    const laundering = Math.min(amount, remaining);
    // Distribute usage across fronts proportionally
    let toDistribute = laundering;
    for (const [id, f] of Object.entries(newFronts) as [string, FrontEntry][]) {
      if (toDistribute <= 0) break;
      const def = FRONT_CATALOG.find(fd => fd.id === id);
      if (!def) continue;
      const reset = now - f.lastDayReset >= 24 * 60 * 60 * 1000;
      const used = reset ? 0 : f.launderUsedToday;
      const cap = def.launderCapPerDay * f.level;
      const avail = Math.max(0, cap - used);
      if (avail <= 0) continue;
      const take = Math.min(avail, toDistribute);
      newFronts[id] = { ...f, launderUsedToday: used + take, lastDayReset: reset ? now : f.lastDayReset };
      toDistribute -= take;
    }
    const mayorBribe = s.bribedOfficials.reduce((max, id) => {
      const o = CORRUPT_OFFICIALS.find(x => x.id === id);
      return Math.max(max, o?.launderCostReduction ?? 0);
    }, 0);
    const fee = Math.floor(laundering * (0.20 - mayorBribe));
    const cleaned = laundering - fee;
    set({ dirtyMoney: s.dirtyMoney - laundering, money: s.money.add(cleaned), totalEarned: s.totalEarned.add(cleaned), ownedFronts: newFronts });
    get()._logTx('launder', 'Money laundered via fronts', cleaned);
    return true;
  },

  // bribeInspector, payAuditFine relocated to legalTaxSlice.ts

  hireCrew: (crewId) => {
    const state = get();
    if (state.hiredCrew.includes(crewId)) return false;
    const def = CREW_CATALOG.find(c => c.id === crewId);
    if (!def || state.money.lt(def.hiringCost)) return false;
    set(s => ({
      money:     s.money.subtract(def.hiringCost),
      hiredCrew: [...s.hiredCrew, crewId],
    }));
    return true;
  },

  fireCrew: (crewId) => {
    if (get().plannedOperation?.crew.includes(crewId)) return;
    set(s => {
      const assignedCrew = { ...s.assignedCrew };
      delete assignedCrew[crewId];
      const crewLastRun = { ...s.crewLastRun };
      delete crewLastRun[crewId];
      return { hiredCrew: s.hiredCrew.filter(id => id !== crewId), assignedCrew, crewLastRun };
    });
  },

  assignCrewToCrime: (crewId, crimeId) => {
    const state = get();
    if (!state.hiredCrew.includes(crewId) || state.plannedOperation?.crew.includes(crewId) || !CRIME_CATALOG.some(c => c.id === crimeId)) return;
    // Seed the run timer — without this the first tick treats epoch 0 as the
    // last run and simulates millions of missed intervals
    set(s => ({
      assignedCrew: { ...s.assignedCrew, [crewId]: crimeId },
      crewLastRun:  { ...s.crewLastRun, [crewId]: Date.now() },
    }));
  },

  unassignCrew: (crewId) => {
    set(s => {
      const assignedCrew = { ...s.assignedCrew };
      delete assignedCrew[crewId];
      return { assignedCrew };
    });
  },

  tickAssignedCrew: () => {
    const state = get();
    const now = Date.now();
    const assigned = state.assignedCrew ?? {};
    const crewLastRun = { ...state.crewLastRun };
    const entries = Object.entries(assigned);
    if (entries.length === 0) return;

    // Auto-run intervals by tier (ms)
    const TIER_INTERVAL_MS: Record<string, number> = {
      petty:      5  * 60_000,
      street:     12 * 60_000,
      organized:  25 * 60_000,
      elite:      60 * 60_000,
    };

    let moneyEarned = 0;
    let dirtyEarned = 0;
    let heatGained  = 0;
    const newTimeline: GameState['crimeTimeline'] = [];
    let clockAdvanced = false;

    for (const [crewId, crimeId] of entries) {
      if (!state.hiredCrew.includes(crewId)) continue;
      if (state.plannedOperation?.crew.includes(crewId)) continue;
      const def = CRIME_CATALOG.find(c => c.id === crimeId);
      if (!def) continue;

      const intervalMs = TIER_INTERVAL_MS[def.tier] ?? 5 * 60_000;
      // Unseeded timer (old saves) starts now; cap missed runs at the 4h offline window
      const lastRun = crewLastRun[crewId] || now;
      const totalTicksPassed = Math.floor((now - lastRun) / intervalMs);
      if (totalTicksPassed <= 0) {
        if (!crewLastRun[crewId]) { crewLastRun[crewId] = now; clockAdvanced = true; }
        continue;
      }
      clockAdvanced = true;

      crewLastRun[crewId] = lastRun + totalTicksPassed * intervalMs;
      const ticksMissed = Math.min(totalTicksPassed, Math.ceil(1 * 3_600_000 / intervalMs));

      const cm = CREW_CATALOG.find(c => c.id === crewId);
      const isSpecial = cm?.specialTiers.includes(def.tier) ?? false;
      const crewBonus = cm ? cm.successBonus * (isSpecial ? 2 : 1) : 0;

      const effectiveStats = {
        strength: state.crimeStats.strength + (state.statBoostExpiry.strength > now ? state.statBoostAmount.strength : 0),
        iq:       state.crimeStats.iq       + (state.statBoostExpiry.iq       > now ? state.statBoostAmount.iq       : 0),
        agility:  state.crimeStats.agility  + (state.statBoostExpiry.agility  > now ? state.statBoostAmount.agility  : 0),
        charisma: state.crimeStats.charisma + (state.statBoostExpiry.charisma > now ? state.statBoostAmount.charisma : 0),
      };
      const proficiency = Math.min((state.crimeProficiency[crimeId] ?? 0) / 20, 1);
      const successRate = calcSuccessRate(def, effectiveStats, proficiency, state.policeIntel[crimeId] ?? 0, state.wantedLevel, crewBonus);

      for (let i = 0; i < ticksMissed; i++) {
        const success = Math.random() < successRate;
        heatGained += def.heatGain;
        if (success) {
          const payout = def.cashMin + Math.random() * (def.cashMax - def.cashMin);
          const clean = payout * (1 - def.dirtyMoneyRatio);
          const dirty = payout * def.dirtyMoneyRatio;
          moneyEarned += clean;
          dirtyEarned += dirty;
          newTimeline.push({ crimeId, success: true, payout, t: now - (ticksMissed - i) * intervalMs, emoji: def.emoji });
        } else {
          newTimeline.push({ crimeId, success: false, payout: 0, t: now - (ticksMissed - i) * intervalMs, emoji: def.emoji });
        }
      }
    }

    const totalEarned = moneyEarned + dirtyEarned;
    if (!clockAdvanced) return;
    const trimmedTimeline = [...newTimeline.reverse(), ...(state.crimeTimeline ?? [])].slice(0, 30);
    set({
      money:               state.money.add(moneyEarned),
      dirtyMoney:          state.dirtyMoney + dirtyEarned,
      totalEarned:         state.totalEarned.add(totalEarned),
      totalCrimeEarnings:  state.totalCrimeEarnings + totalEarned,
      totalDirtyEarned:    state.totalDirtyEarned + dirtyEarned,
      // heat is declared/owned by undergroundSlice.ts
      heat:                Math.min(100, state.heat + heatGained),
      crewLastRun,
      crimeTimeline:       trimmedTimeline,
    });
    if (heatGained > 0) get().recordCaseExposure(Math.max(1, Math.round(heatGained * 0.5)));
  },

  dismissOfflineCrimeReport: () => {
    set({ offlineCrimeReport: null });
  },

  startCrimeTraining: (courseId) => {
    const state = get();
    if (state.activeTraining) return false;
    if (state.bustUntil > Date.now()) return false;
    const course = TRAINING_CATALOG.find(c => c.id === courseId);
    if (!course) return false;
    const currentStat = state.crimeStats[course.stat];
    if (currentStat < course.requiresStat) return false;
    if (state.money.lt(course.cost)) return false;

    // Instant courses (fight club etc.)
    if (course.durationMin === 0) {
      const injured = course.riskInjury && Math.random() < course.injuryChance;
      if (injured) {
        // injury: can't do crimes for 2hrs
        set(s => ({
          money:      s.money.subtract(course.cost),
          bustUntil:  Date.now() + 2 * 3_600_000,
        }));
        return true;
      }
      set(s => ({
        money:       s.money.subtract(course.cost),
        crimeStats:  { ...s.crimeStats, [course.stat]: s.crimeStats[course.stat] + course.statGain },
      }));
      return true;
    }

    const completesAt = Date.now() + course.durationMin * 60_000;
    set(s => ({
      money:          s.money.subtract(course.cost),
      activeTraining: { courseId, completesAt, injuryRisk: course.riskInjury },
    }));
    return true;
  },

  rushCrimeTraining: () => {
    const state = get();
    if (!state.activeTraining) return false;

    const course = TRAINING_CATALOG.find(c => c.id === state.activeTraining!.courseId);
    if (!course) return false;

    // Cost to rush is 300% of the training cost, or $150k if it's free
    const baseCost = course.cost > 0 ? course.cost : 50_000;
    const rushCost = baseCost * 3;
    if (state.dirtyMoney < rushCost) return false;

    const now = Date.now();
    const remaining = state.activeTraining.completesAt - now;
    if (remaining <= 0) return false;

    set(s => ({
      dirtyMoney: s.dirtyMoney - rushCost,
      activeTraining: {
        ...s.activeTraining!,
        completesAt: now + remaining / 2,
      },
    }));
    return true;
  },

  checkCrimeTraining: () => {
    const state = get();
    if (!state.activeTraining || Date.now() < state.activeTraining.completesAt) return;
    const course = TRAINING_CATALOG.find(c => c.id === state.activeTraining!.courseId);
    if (!course) { set({ activeTraining: null }); return; }

    const injured = state.activeTraining.injuryRisk && Math.random() < (course.injuryChance ?? 0.10);
    if (injured) {
      set(s => ({
        activeTraining: null,
        bustUntil: Date.now() + 2 * 3_600_000,
      }));
      return;
    }
    set(s => ({
      activeTraining: null,
      crimeStats: { ...s.crimeStats, [course.stat]: s.crimeStats[course.stat] + course.statGain },
    }));
  },

  dealWithWitness: (method) => {
    const state = get();
    const now = Date.now();
    if (!state.witnessWindow || state.witnessWindow < now) {
      set({ witnessWindow: 0, witnessCount: 0 });
      return;
    }

    // Pay: cost scales with the payout of the crime that spotted these
    // witnesses (never "whatever crime happened most recently" — the player
    // can commit other crimes while this window is still open).
    const witnessPayout = state.witnessPayout;
    // Silver Tongue (charisma 5+): witness costs are 20% cheaper.
    const silverTongueMult = state.crimeStats.charisma >= 5 ? 0.8 : 1;
    const payPerWitness        = Math.max(100_000, Math.floor(witnessPayout * 0.50 * silverTongueMult));
    const intimidatePerWitness = Math.max(25_000,  Math.floor(witnessPayout * 0.15 * silverTongueMult));
    // Master Manipulator (charisma 10+): one free "pay off the witnesses" per day.
    const freeWitnessPayReady = state.crimeStats.charisma >= 10 && (now - state.lastFreeWitnessPay >= 21 * 3_600_000);
    const usingFreeWitnessPay = method === 'pay' && freeWitnessPayReady;
    const cost = usingFreeWitnessPay ? 0
      : method === 'pay'
      ? state.witnessCount * payPerWitness
      : method === 'intimidate'
      ? state.witnessCount * intimidatePerWitness
      : 0;
    if ((method === 'pay' || method === 'intimidate') && state.money.lt(cost)) return;

    // Intimidate: costs money either way; success needs STR 8+
    if (method === 'intimidate') {
      const strengthCheck = state.crimeStats.strength >= 8;
      if (!strengthCheck) {
        // Failed — you attacked them but they still ran, and you still paid
        set(s => ({
          money:         Decimal.max(D(0), s.money.subtract(cost)),
          wantedLevel:   Math.min(5, s.wantedLevel + state.witnessCount * 0.8),
          heat:          Math.min(100, s.heat + 8 * state.witnessCount),
          reputation:    Math.max(0, s.reputation - state.witnessCount * 5),
          witnessWindow: 0,
          witnessCount:  0,
        }));
        return;
      }
      // Success: paid the cost, witnesses gone, minor heat from the confrontation
      set(s => ({
        money:         Decimal.max(D(0), s.money.subtract(cost)),
        heat:          Math.min(100, s.heat + 3 * state.witnessCount),
        witnessWindow: 0,
        witnessCount:  0,
      }));
      return;
    }

    // Ignore: same outcome as letting the window expire on its own (tickCrime),
    // just immediate — it must never cost MORE than simply doing nothing.
    const wantedGain = method === 'ignore' ? state.witnessCount * 0.4 : 0;
    const repLoss    = 0;

    set(s => ({
      money:         method === 'pay' ? s.money.subtract(cost) : s.money,
      wantedLevel:   Math.min(5, s.wantedLevel + wantedGain),
      reputation:    Math.max(0, s.reputation - repLoss),
      witnessWindow: 0,
      witnessCount:  0,
      lastFreeWitnessPay: usingFreeWitnessPay ? now : s.lastFreeWitnessPay,
    }));
  },

  bribeOfficial: (officialId) => {
    const state = get();
    if (state.bribedOfficials.includes(officialId)) return false;
    const def = CORRUPT_OFFICIALS.find(o => o.id === officialId);
    if (!def) return false;
    if (state.infamy < def.minInfamy) return false;
    if (state.money.lt(def.bribeCost)) return false;
    set(s => ({
      money:          s.money.subtract(def.bribeCost),
      bribedOfficials: [...s.bribedOfficials, officialId],
    }));
    return true;
  },

  sellLootItem: (itemId, qty) => {
    const state = get();
    const slot  = state.crimeInventory.find(i => i.itemId === itemId);
    if (!slot || slot.qty < qty) return false;
    const def   = getItemById(itemId);
    if (!def) return false;

    // Fence price: 60–80% of base sell value (randomised)
    const fenceRate = 0.60 + Math.random() * 0.20;
    const revenue   = Math.floor(def.baseSellValue * qty * fenceRate);
    const newInventory = state.crimeInventory
      .map(i => i.itemId === itemId ? { ...i, qty: i.qty - qty } : i)
      .filter(i => i.qty > 0);

    set(s => ({
      money:       s.money.add(revenue),
      totalEarned: s.totalEarned.add(revenue),
      crimeInventory: newInventory,
    }));
    get()._logTx('loot_sell', `Sold ${qty}× ${def.name}`, revenue);
    return true;
  },

  craftItems: (itemId) => {
    const state = get();
    const item  = CRIME_ITEMS.find(i => i.id === itemId);
    if (!item?.combinePair || !item?.combinedResult) return false;

    const slotA = state.crimeInventory.find(i => i.itemId === itemId);
    const slotB = state.crimeInventory.find(i => i.itemId === item.combinePair);
    if (!slotA || slotA.qty < 1 || !slotB || slotB.qty < 1) return false;

    const newInventory = state.crimeInventory
      .map(i => {
        if (i.itemId === itemId || i.itemId === item.combinePair!) return { ...i, qty: i.qty - 1 };
        return i;
      })
      .filter(i => i.qty > 0);

    const existing = newInventory.find(i => i.itemId === item.combinedResult!);
    if (existing) existing.qty += 1;
    else newInventory.push({ itemId: item.combinedResult!, qty: 1 });

    set({ crimeInventory: newInventory });
    return true;
  },

  postBail: () => {
    const state = get();
    const now   = Date.now();
    if (state.bustUntil <= now) return false;
    const remainingMs = state.bustUntil - now;
    const hasJudge    = state.bribedOfficials.includes('judge');
    const bailCost    = calcBailCost(state.lastBustedCrimeId, state.wantedLevel, hasJudge);
    if (state.money.lt(bailCost)) return false;
    set(s => ({
      money:     s.money.subtract(bailCost),
      bustUntil: now + Math.floor(remainingMs / 2),
    }));
    return true;
  },

  lawyerUp: () => {
    const state = get();
    const now   = Date.now();
    if (state.bustUntil <= now) return false;
    const hasJudge   = state.bribedOfficials.includes('judge');
    const lawyerCost = calcLawyerCost(state.lastBustedCrimeId, state.wantedLevel, hasJudge);
    if (state.money.lt(lawyerCost)) return false;
    set(s => ({ money: s.money.subtract(lawyerCost), bustUntil: 0 }));
    return true;
  },

  useConsumable: (consumableId) => {
    const state = get();
    const def   = CONSUMABLES.find(c => c.id === consumableId);
    if (!def || state.money.lt(def.cost)) return false;
    const now = Date.now();

    const updates: Partial<GameState> = {
      money: state.money.subtract(def.cost),
    };

    if (def.statBoost) {
      const { stat, amount, durationMin } = def.statBoost;
      updates.statBoostExpiry = { ...state.statBoostExpiry, [stat]: now + durationMin * 60_000 };
      updates.statBoostAmount = { ...state.statBoostAmount, [stat]: amount };
    }
    set(updates as any);
    return true;
  },

  upgradeMaxEnergy: () => {
    const state = get();
    // Each upgrade costs 3× the previous: $2M, $6M, $18M, $54M, $162M, $486M
    const currentUpgrades = Math.round((state.crimeMaxEnergy - 10) / 5);
    const cost = 2_000_000 * Math.pow(3, currentUpgrades);
    const newMax = state.crimeMaxEnergy + 5;
    if (newMax > 40) return false; // cap at 40 energy
    if (state.money.lt(cost)) return false;
    set({ money: state.money.subtract(cost), crimeMaxEnergy: newMax });
    return true;
  },

  goDark: () => {
    const state = get();
    const cost = Math.max(500_000, Math.floor(state.heat * 80_000));
    if (state.money.lt(cost)) return false;
    if (state.heat <= 0) return false;
    const heatReduction = Math.min(state.heat, 30);
    const wantedReduction = Math.min(state.wantedLevel, 1);
    set({
      money:       state.money.subtract(cost),
      heat:        Math.max(0, state.heat - heatReduction),
      wantedLevel: Math.max(0, state.wantedLevel - wantedReduction),
    });
    return true;
  },

  buyStreetGear: (gearId: string) => {
    const state = get();
    if ((state.ownedStreetGear ?? []).includes(gearId)) return false;
    // Gear data lives in CrimeScreen — look up cost via a minimal inline table
    const GEAR_TABLE: Record<string, { cost: number; stat: 'strength' | 'iq' | 'agility' | 'charisma'; bonus: number }> = {
      brass_knuckles: { cost:   5_000, stat: 'strength', bonus: 2  },
      hacking_rig:    { cost:   8_000, stat: 'iq',       bonus: 2  },
      parkour_gear:   { cost:   6_000, stat: 'agility',  bonus: 2  },
      silk_suit:      { cost:   7_500, stat: 'charisma', bonus: 2  },
      steroid_cycle:  { cost:  30_000, stat: 'strength', bonus: 5  },
      neural_chip:    { cost:  50_000, stat: 'iq',       bonus: 5  },
      exo_legs:       { cost:  40_000, stat: 'agility',  bonus: 5  },
      voice_mod:      { cost:  35_000, stat: 'charisma', bonus: 5  },
      military_exo:   { cost: 150_000, stat: 'strength', bonus: 10 },
      quantum_brain:  { cost: 250_000, stat: 'iq',       bonus: 10 },
      reflex_mods:    { cost: 200_000, stat: 'agility',  bonus: 10 },
      charm_implant:  { cost: 175_000, stat: 'charisma', bonus: 10 },
    };
    const g = GEAR_TABLE[gearId];
    if (!g) return false;
    if (state.money.lt(g.cost)) return false;
    set(s => ({
      money:          s.money.subtract(g.cost),
      ownedStreetGear: [...(s.ownedStreetGear ?? []), gearId],
      crimeStats:     { ...s.crimeStats, [g.stat]: s.crimeStats[g.stat] + g.bonus },
    }));
    return true;
  },

  purchaseInfamyPerk: (perkId: string) => {
    const state = get();
    if ((state.unlockedInfamyPerks ?? []).includes(perkId)) return false;
    const PERK_COSTS: Record<string, number> = {
      street_rep: 10, ghost_protocol: 25, underground_network: 50,
      iron_will: 75, enforcer_rep: 100, kingpin: 200,
    };
    const cost = PERK_COSTS[perkId];
    if (!cost) return false;
    if (state.infamy < cost) return false;
    set(s => ({
      infamy:              s.infamy - cost,
      unlockedInfamyPerks: [...(s.unlockedInfamyPerks ?? []), perkId],
    }));
    return true;
  },

  haggleLootItem: (itemId: string) => {
    const state = get();
    const entry = state.crimeInventory.find((i: { itemId: string; qty: number }) => i.itemId === itemId);
    if (!entry || entry.qty < 1) return { success: false, newPrice: 0, bust: false };
    const allItems = [...CRIME_ITEMS, ...CRAFTED_ITEMS];
    const def = allItems.find(d => d.id === itemId);
    if (!def) return { success: false, newPrice: 0, bust: false };
    const base = Math.floor(def.baseSellValue * 0.7);
    const roll = Math.random();
    if (roll < 0.25) {
      const newInventory = state.crimeInventory
        .map((i: { itemId: string; qty: number }) => i.itemId === itemId ? { ...i, qty: i.qty - 1 } : i)
        .filter((i: { itemId: string; qty: number }) => i.qty > 0);
      set({ crimeInventory: newInventory });
      return { success: false, newPrice: 0, bust: true };
    }
    const bonusPct = 0.15 + Math.random() * 0.35;
    const newPrice = Math.floor(base * (1 + bonusPct));
    const newInventory = state.crimeInventory
      .map((i: { itemId: string; qty: number }) => i.itemId === itemId ? { ...i, qty: i.qty - 1 } : i)
      .filter((i: { itemId: string; qty: number }) => i.qty > 0);
    set(s => ({ money: s.money.add(newPrice), crimeInventory: newInventory }));
    return { success: true, newPrice, bust: false };
  },

  tickCrime: () => {
    const now   = Date.now();
    const state = get();
    const updates: Partial<GameState> = {};

    // Energy regen: the full bar refills in exactly 1 hour, online or offline
    // alike — no purchasable refill exists any more (see crimeItems.ts), so
    // this clock is the one throttle on how often crimes can be run. Scales
    // with the CURRENT max so buying more capacity (upgradeMaxEnergy) doesn't
    // also buy a longer wait for a full tank — the pacing stays "an hour",
    // just for a bigger number.
    const ENERGY_FULL_REFILL_MS = 60 * 60_000;
    if (state.crimeEnergy < state.crimeMaxEnergy) {
      const tickMs   = ENERGY_FULL_REFILL_MS / state.crimeMaxEnergy;
      const elapsed  = Math.max(0, now - state.lastEnergyRegen);
      const ticks    = Math.floor(elapsed / tickMs);
      if (ticks > 0) {
        updates.crimeEnergy     = Math.min(state.crimeMaxEnergy, state.crimeEnergy + ticks);
        updates.lastEnergyRegen = state.lastEnergyRegen + ticks * tickMs;
      }
    }

    // Wanted level natural decay: -0.1 per 2 min, faster with bribed officers
    const wantedDecayMs = 2 * 60_000;
    const wantedTicks   = Math.floor((now - state.lastWantedDecay) / wantedDecayMs);
    const bribedOfficials = state.bribedOfficials ?? [];
    if (wantedTicks >= 1 && state.wantedLevel > 0) {
      // Data-driven from CORRUPT_OFFICIALS' wantedDecayMult — every bribed
      // official who declares one stacks multiplicatively.
      const officialDecayMult = bribedOfficials.reduce((m, id) => {
        const o = CORRUPT_OFFICIALS.find(x => x.id === id);
        return m * (o?.wantedDecayMult ?? 1);
      }, 1);
      const decayAmt  = wantedTicks * 0.1 * officialDecayMult;
      updates.wantedLevel      = Math.max(0, state.wantedLevel - decayAmt);
      updates.lastWantedDecay  = state.lastWantedDecay + wantedTicks * wantedDecayMs;
    }

    // Crew salary (every 60s = "1 week")
    const hiredCrew = state.hiredCrew ?? [];
    const salaryTicks = Math.floor((now - state.lastCrimeTick) / 60_000);
    if (salaryTicks >= 1) {
      const totalSalary = hiredCrew.reduce((sum, id) => {
        const cm = CREW_CATALOG.find(c => c.id === id);
        return sum + (cm?.weeklySalary ?? 0) * salaryTicks;
      }, 0);
      if (totalSalary > 0) updates.money = Decimal.max(D(0), state.money.subtract(totalSalary));
      updates.lastCrimeTick = now;
    }

    // Check training completion
    if (state.activeTraining && now >= state.activeTraining.completesAt) {
      get().checkCrimeTraining();
    }

    // Witness window expired — auto-ignore (wanted level rise handled by dealWithWitness)
    if (state.witnessWindow > 0 && now > state.witnessWindow) {
      updates.wantedLevel  = Math.min(5, (updates.wantedLevel ?? state.wantedLevel) + state.witnessCount * 0.4);
      updates.witnessWindow = 0;
      updates.witnessCount  = 0;
    }

    // Passive dirty income — data-driven from CORRUPT_OFFICIALS' incomeFromDirty
    const passiveDirtyPerTick = bribedOfficials.reduce((sum, id) => {
      const o = CORRUPT_OFFICIALS.find(x => x.id === id);
      return sum + (o?.incomeFromDirty ?? 0);
    }, 0);
    if (passiveDirtyPerTick > 0 && salaryTicks >= 1) {
      const passiveDirty = passiveDirtyPerTick * salaryTicks;
      updates.dirtyMoney     = state.dirtyMoney + passiveDirty;
      updates.totalDirtyEarned = state.totalDirtyEarned + passiveDirty;
    }

    if (Object.keys(updates).length > 0) set(updates as any);
  },
});
