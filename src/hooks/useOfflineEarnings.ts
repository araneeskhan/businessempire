import { useEffect, useRef } from 'react';
import { useGameStore, calcOfflineIncome } from '../store/gameStore';
import { D } from '../lib/num';
import { ADVISOR_CATALOG } from '../data/advisors';
import { RESEARCH_CATALOG } from '../data/research';
import { REGION_CATALOG } from '../data/regions';
import { CRIME_CATALOG, calcSuccessRate } from '../data/crimes';
import { CREW_CATALOG } from '../data/crewMembers';

const MIN_OFFLINE_SECONDS = 30;
const MAX_OFFLINE_SECONDS = 30 * 60;     // 30-min cap
const OFFLINE_EFFICIENCY  = 0.0125;      // earn 1.25% of online rate while away
const MAX_SANITY_SECONDS  = 30 * 86400;  // 30 days — anything larger = device clock tamper, clamp hard

export function useOfflineEarnings() {
  const hasHydrated = useGameStore(s => s._hasHydrated);
  const processed   = useRef(false);

  useEffect(() => {
    if (!hasHydrated || processed.current) return;
    processed.current = true;

    const state = useGameStore.getState();
    const now   = Date.now();
    const rawGap = (now - state.lastTickTime) / 1000;

    // Sanity bound: if gap is impossibly large (device clock moved forward),
    // clamp to the offline cap rather than rewarding the exploit.
    const gapSeconds     = Math.min(rawGap, MAX_SANITY_SECONDS);
    const effectiveSeconds = Math.min(gapSeconds, MAX_OFFLINE_SECONDS);

    if (gapSeconds < MIN_OFFLINE_SECONDS) {
      useGameStore.setState({ lastTickTime: now });
      return;
    }

    // Build the extra multiplier context that calcOfflineIncome needs
    // (advisors, research, regions — all stable offline bonuses).
    // Excluded: market events, surge, economic cycle (too volatile/time-limited).
    const advisorIncomeMult = state.hiredAdvisors.reduce((acc, id) => {
      const a = ADVISOR_CATALOG.find(x => x.id === id);
      return acc * (a?.incomeMult ?? 1);
    }, 1);
    const _offlineNow = Date.now();
    const researchIncomeMult = state.completedResearch.reduce((acc, id) => {
      if ((state.activeBoosts[id] ?? 0) <= _offlineNow) return acc;
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc * (r?.incomeMult ?? 1);
    }, 1);
    const regionBonus = 1 + state.unlockedRegions.reduce((sum, id) => {
      const r = REGION_CATALOG.find(x => x.id === id);
      return sum + (r?.incomeMult ?? 0);
    }, 0);
    const reputationMult = 0.5 + (state.reputation / 100);

    const baseEarned = calcOfflineIncome(
      state.ownedProperties,
      state.ownedSubBusinesses,
      state.purchasedUpgrades,
      state.prestigeMultiplier,
      effectiveSeconds,
      state.enterprises,
      state.activeSynergies,
    );

    // Apply the extra offline-safe multipliers on top of base, then offline efficiency penalty
    const earned = baseEarned * advisorIncomeMult * researchIncomeMult * regionBonus * reputationMult * OFFLINE_EFFICIENCY;

    // ── Offline crew auto-crimes ──────────────────────────────────────────────
    const TIER_INTERVAL_S: Record<string, number> = {
      petty:      5  * 60,
      street:     12 * 60,
      organized:  25 * 60,
      elite:      60 * 60,
    };

    const crewReportRuns: { crewId: string; crimeId: string; count: number; successes: number; payout: number }[] = [];
    let crewEarned    = 0;
    let crewDirty     = 0;
    let crewHeat      = 0;
    const newCrewLastRun = { ...(state.crewLastRun ?? {}) };
    const assigned = state.assignedCrew ?? {};

    for (const [crewId, crimeId] of Object.entries(assigned)) {
      if (!state.hiredCrew.includes(crewId)) continue;
      const def = CRIME_CATALOG.find(c => c.id === crimeId);
      if (!def) continue;

      const intervalS  = TIER_INTERVAL_S[def.tier] ?? 5 * 60;
      // `||` (not `??`) so a legacy 0 timestamp also falls back; cap runs at the offline window
      const lastRun    = (newCrewLastRun[crewId] || (now - gapSeconds * 1000)) / 1000;
      const totalRuns = Math.floor((now / 1000 - lastRun) / intervalS);
      if (totalRuns <= 0) continue;

      newCrewLastRun[crewId] = (lastRun + totalRuns * intervalS) * 1000;
      const runCount = Math.min(totalRuns, Math.ceil((1 * 3600) / intervalS));

      const cm = CREW_CATALOG.find(c => c.id === crewId);
      const isSpecial = cm?.specialTiers.includes(def.tier) ?? false;
      const crewBonus = cm ? cm.successBonus * (isSpecial ? 2 : 1) : 0;

      const effectiveStats = state.crimeStats;
      const proficiency = Math.min((state.crimeProficiency[crimeId] ?? 0) / 20, 1);
      const successRate = calcSuccessRate(def, effectiveStats, proficiency, state.policeIntel[crimeId] ?? 0, state.wantedLevel, crewBonus);

      let successes = 0;
      let runPayout = 0;
      for (let i = 0; i < runCount; i++) {
        if (Math.random() < successRate) {
          successes++;
          runPayout += def.cashMin + Math.random() * (def.cashMax - def.cashMin);
        }
      }

      const cleanShare = runPayout * (1 - def.dirtyMoneyRatio);
      const dirtyShare = runPayout * def.dirtyMoneyRatio;
      crewEarned += cleanShare;
      crewDirty  += dirtyShare;
      crewHeat   += def.heatGain * runCount;

      if (runCount > 0) {
        crewReportRuns.push({ crewId, crimeId, count: runCount, successes, payout: runPayout });
      }
    }

    const totalCrewEarned = crewEarned + crewDirty;

    if (earned > 0 || totalCrewEarned > 0) {
      useGameStore.setState(prev => ({
        money:              prev.money.add(earned + crewEarned),
        dirtyMoney:         prev.dirtyMoney + crewDirty,
        totalEarned:        prev.totalEarned.add(earned + totalCrewEarned),
        totalCrimeEarnings: prev.totalCrimeEarnings + totalCrewEarned,
        totalDirtyEarned:   prev.totalDirtyEarned + crewDirty,
        heat:               Math.min(100, prev.heat + crewHeat),
        crewLastRun:        newCrewLastRun,
        offlineEarnings:    earned,
        offlineSeconds:     Math.floor(effectiveSeconds),
        lastTickTime:       now,
        offlineCrimeReport: crewReportRuns.length > 0 ? {
          runs:         crewReportRuns,
          totalEarned:  totalCrewEarned,
          heatGained:   crewHeat,
          gapSeconds:   Math.floor(gapSeconds),
        } : prev.offlineCrimeReport,
      }));

      // Army catch-up runs AFTER the money/heat commit above, so supply
      // production, marches and incoming raids all resolve against the state
      // the player actually returns to.
      //
      // `effectiveSeconds`, NOT `gapSeconds` — the army must respect the same
      // 1-hour offline cap as everything else. Passing the raw gap here meant a
      // week away paid out a week of supply production against one hour of
      // income, which is the wrong way round for the resource that gates
      // recruitment.
      useGameStore.getState().processOfflineArmy(Math.floor(effectiveSeconds));
    } else {
      useGameStore.setState({ lastTickTime: now });
    }
  }, [hasHydrated]);
}
