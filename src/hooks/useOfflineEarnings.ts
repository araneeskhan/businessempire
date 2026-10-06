import { useEffect, useRef } from 'react';
import { useGameStore, calcOfflineIncome } from '../store/gameStore';
import { propertyWorkOfflineIncome } from '../data/propertyWork';
import { D, toNumberSafe } from '../lib/num';
import { ADVISOR_CATALOG } from '../data/advisors';
import { RESEARCH_CATALOG } from '../data/research';
import { REGION_CATALOG } from '../data/regions';
import { CRIME_CATALOG, calcSuccessRate } from '../data/crimes';
import { CREW_CATALOG } from '../data/crewMembers';
import { MAX_OFFLINE_SECONDS, OFFLINE_EFFICIENCY } from '../data/rewardTiming';
import { advanceSeasonLedger, seasonIdAt, seasonWindow } from '../data/season';
import { track } from '../lib/analytics';
import { creditTaxIncome } from '../store/taxOffice';

const MIN_OFFLINE_SECONDS = 30;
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
      state.tickSeason();
      state.tickTaxOffice();
      useGameStore.setState({ lastTickTime: now });
      state.tickEmpireOperations(now);
      state.tickControlNetwork(now);
      state.tickLivingDistricts(now);
      state.tickRiskDesk();
      state.tickPropertyWork(now);
      state.tickFleetUpgrades(now);
      state.expireCeoEvent(now);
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

    const offlineStart = now - effectiveSeconds * 1000;
    const liveSeason = seasonIdAt(now);
    const seasonStart = seasonWindow(liveSeason).startsAt;
    const crossedSeason = state.seasonId > 0 && state.seasonId < liveSeason;
    const offlineIncomeBetween = (from: number, to: number) => to <= from ? 0 : propertyWorkOfflineIncome(
      state.ownedProperties, state.pendingPropertyPurchases, state.propertyRefurbishments,
      from, to,
      (properties, seconds, at) => {
        const end = at + seconds * 1000;
        const boundaries = [at, ...Object.values(state.tenantLeases).map(l => l.expiresAt).filter(t => t > at && t < end), end].sort((a, b) => a - b);
        return boundaries.slice(1).reduce((sum, to, i) => sum + calcOfflineIncome(
          properties, state.ownedSubBusinesses, state.purchasedUpgrades, state.prestigeMultiplier,
          (to - boundaries[i]) / 1000, state.enterprises, state.activeSynergies, state.livingDistricts, state.tenantLeases, boundaries[i],
        ), 0);
      }, state.propertyUpgrades,
    );

    // Apply the extra offline-safe multipliers on top of base, then offline efficiency penalty
    const offlineMultiplier = advisorIncomeMult * researchIncomeMult * regionBonus * reputationMult * OFFLINE_EFFICIENCY;
    const earned = offlineIncomeBetween(offlineStart, now) * offlineMultiplier;
    let previousSeasonEarned = crossedSeason ? offlineIncomeBetween(offlineStart, seasonStart) * offlineMultiplier : 0;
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
      if (state.plannedOperation?.crew.includes(crewId)) continue;
      const def = CRIME_CATALOG.find(c => c.id === crimeId);
      if (!def) continue;

      const intervalS  = TIER_INTERVAL_S[def.tier] ?? 5 * 60;
      // `||` (not `??`) so a legacy 0 timestamp also falls back; cap runs at the offline window
      const lastRun    = (newCrewLastRun[crewId] || (now - gapSeconds * 1000)) / 1000;
      const totalRuns = Math.floor((now / 1000 - lastRun) / intervalS);
      if (totalRuns <= 0) continue;

      newCrewLastRun[crewId] = (lastRun + totalRuns * intervalS) * 1000;
      const runCount = Math.min(totalRuns, Math.ceil(effectiveSeconds / intervalS));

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
          const payout = def.cashMin + Math.random() * (def.cashMax - def.cashMin);
          runPayout += payout;
          const runAt = (lastRun + (totalRuns - runCount + i + 1) * intervalS) * 1000;
          if (crossedSeason && runAt < seasonStart) previousSeasonEarned += payout;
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

    // Plan the split without intermediate saves; wallet and ledger commit together.
    const priorCredit = Math.min(earned + totalCrewEarned, Math.max(0, previousSeasonEarned));

    if (earned > 0 || totalCrewEarned > 0) {
      useGameStore.setState(prev => {
        const credit = creditTaxIncome(prev, earned, offlineStart, now, OFFLINE_EFFICIENCY, 'cash',
          (from, to) => offlineIncomeBetween(from, to) * offlineMultiplier);
        return {
          ...credit.patch,
          ...advanceSeasonLedger(prev, toNumberSafe(prev.totalEarned), now, priorCredit),
          money:              (credit.patch.money ?? prev.money).add(crewEarned),
          dirtyMoney:         prev.dirtyMoney + crewDirty,
          totalEarned:        prev.totalEarned.add(earned + totalCrewEarned),
          totalCrimeEarnings: prev.totalCrimeEarnings + totalCrewEarned,
          totalDirtyEarned:   prev.totalDirtyEarned + crewDirty,
          heat:               Math.min(100, prev.heat + crewHeat),
          crewLastRun:        newCrewLastRun,
          offlineEarnings:    credit.net > 0 ? credit.net : null,
          offlineSeconds:     Math.floor(gapSeconds),
          lastTickTime:       now,
          offlineCrimeReport: crewReportRuns.length > 0 ? {
            runs:         crewReportRuns,
            totalEarned:  totalCrewEarned,
            heatGained:   crewHeat,
            gapSeconds:   Math.floor(gapSeconds),
          } : prev.offlineCrimeReport,
        };
      });

    } else {
      useGameStore.setState(prev => ({ ...advanceSeasonLedger(prev, toNumberSafe(prev.totalEarned), now), lastTickTime: now }));
      state.tickTaxOffice();
    }
    if (state.seasonId > 0 && state.seasonId !== useGameStore.getState().seasonId) {
      track('season_rollover', { from: state.seasonId, to: useGameStore.getState().seasonId });
    }
    state.tickControlNetwork(now);
    state.tickLivingDistricts(now);
    // Army deadlines and supplies advance even when the player earns no cash.
    if (crewHeat > 0) useGameStore.getState().recordCaseExposure(Math.max(1, Math.round(crewHeat * 0.5)));
    useGameStore.getState().processOfflineArmy(Math.floor(effectiveSeconds));
    useGameStore.getState().tickRiskDesk();
    useGameStore.getState().tickPropertyWork(now);
    useGameStore.getState().tickFleetUpgrades(now);
    useGameStore.getState().expireCeoEvent(now);
  }, [hasHydrated]);
}
