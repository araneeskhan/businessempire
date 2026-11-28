import { controlSiteDepletesAt } from '../data/controlNetwork';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useGameStore, calcOfflineIncome } from '../store/gameStore';
import { propertyWorkOfflineIncome } from '../data/propertyWork';
import { D, toNumberSafe } from '../lib/num';
import { ADVISOR_CATALOG } from '../data/advisors';
import { RESEARCH_CATALOG } from '../data/research';
import { researchMultiplier } from '../data/researchProgress';
import { REGION_CATALOG } from '../data/regions';
import { settleCrewCrimes } from '../data/crimePlanning';
import { MAX_OFFLINE_SECONDS, OFFLINE_EFFICIENCY } from '../data/rewardTiming';
import { advanceSeasonLedger, seasonIdAt, seasonWindow } from '../data/season';
import { track } from '../lib/analytics';
import { creditTaxIncome } from '../store/taxOffice';

const MIN_OFFLINE_SECONDS = 30;
const MAX_SANITY_SECONDS  = 30 * 86400;  // 30 days — anything larger = device clock tamper, clamp hard

export function settleOfflineEarnings() {
    const state = useGameStore.getState();
    if (!state._hasHydrated) return;
    const now   = Date.now();
    const rawGap = Number.isFinite(state.lastTickTime) ? Math.max(0, (now - state.lastTickTime) / 1000) : 0;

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
      state.tickWorldVenues(now);
      state.tickEmpireEngagement(now);
      useGameStore.getState().tickCityLife(now);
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
      const r = RESEARCH_CATALOG.find(x => x.id === id);
      return acc * researchMultiplier(r?.incomeMult, state.activeBoosts[id], _offlineNow);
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
        // Segment at every lease expiry AND every control site running out of stock,
        // so a district's income bonus stops exactly when its site lapses.
        const siteEnds = Object.values(state.controlSites ?? {}).flatMap(site => site ? [controlSiteDepletesAt(site)] : []);
        const boundaries = [at, ...[...Object.values(state.tenantLeases).map(l => l.expiresAt), ...siteEnds]
          .filter(t => t > at && t < end), end].sort((a, b) => a - b);
        return boundaries.slice(1).reduce((sum, to, i) => sum + calcOfflineIncome(
          properties, state.ownedSubBusinesses, state.purchasedUpgrades, state.prestigeMultiplier,
          (to - boundaries[i]) / 1000, state.enterprises, state.activeSynergies, state.livingDistricts, state.tenantLeases, boundaries[i],
          state.controlSites ?? {},
        ), 0);
      }, state.propertyUpgrades,
    );

    // Apply the extra offline-safe multipliers on top of base, then offline efficiency penalty
    const offlineMultiplier = advisorIncomeMult * researchIncomeMult * regionBonus * reputationMult * OFFLINE_EFFICIENCY;
    const earned = offlineIncomeBetween(offlineStart, now) * offlineMultiplier;
    let previousSeasonEarned = crossedSeason ? offlineIncomeBetween(offlineStart, seasonStart) * offlineMultiplier : 0;
    // ── Offline crew auto-crimes ──────────────────────────────────────────────
    const crew = settleCrewCrimes(state, now, effectiveSeconds * 1000);
    const crewReportRuns = crew.runs;
    const crewEarned = crew.clean, crewDirty = crew.dirty, crewHeat = crew.heat;
    const newCrewLastRun = crew.crewLastRun;
    if (crossedSeason) previousSeasonEarned += crew.timeline.filter(t => t.t < seasonStart).reduce((sum, t) => sum + t.payout, 0);
    const totalCrewEarned = crewEarned + crewDirty;

    // Plan the split without intermediate saves; wallet and ledger commit together.
    const priorCredit = Math.min(earned + totalCrewEarned, Math.max(0, previousSeasonEarned));

    if (earned > 0 || totalCrewEarned > 0 || crewReportRuns.length > 0) {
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
          crimeTimeline:      [...crew.timeline, ...prev.crimeTimeline].sort((a, b) => b.t - a.t).slice(0, 30),
          offlineEarnings:    credit.net > 0 ? credit.net : null,
          offlineSeconds:     Math.floor(gapSeconds),
          lastTickTime:       now,
          offlineCrimeReport: crewReportRuns.length > 0 ? {
            runs:         crewReportRuns,
            totalEarned:  totalCrewEarned,
            heatGained:   Math.min(100 - prev.heat, crewHeat),
            gapSeconds:   Math.floor(gapSeconds),
          } : prev.offlineCrimeReport,
        };
      });

    } else {
      useGameStore.setState(prev => ({ ...advanceSeasonLedger(prev, toNumberSafe(prev.totalEarned), now), lastTickTime: now, crewLastRun: newCrewLastRun }));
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
    useGameStore.getState().tickEmpireOperations(now);
    useGameStore.getState().tickWorldVenues(now);
    useGameStore.getState().tickEmpireEngagement(now);
    useGameStore.getState().tickCityLife(now);
    useGameStore.getState().expireCeoEvent(now);
}

export function useOfflineEarnings() {
  const hasHydrated = useGameStore(s => s._hasHydrated);
  const processed = useRef(false);
  useEffect(() => {
    if (!hasHydrated) { processed.current = false; return; }
    if (!processed.current) { processed.current = true; settleOfflineEarnings(); }
    let active = AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    const listener = AppState.addEventListener('change', state => {
      const next = state === 'active';
      if (next && !active) settleOfflineEarnings();
      active = next;
    });
    return () => listener.remove();
  }, [hasHydrated]);
}
