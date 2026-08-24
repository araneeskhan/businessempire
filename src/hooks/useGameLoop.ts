import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useGameStore } from '../store/gameStore';

const TICK_MS = 1000;

// Sub-system run intervals (in ticks, i.e. seconds)
const INTERVALS = {
  marketEvent:    5,
  achievements:   1,
  stocks:         15,
  dividends:      600,
  contracts:      10,
  salaries:       60,
  research:       3,
  economy:        10,
  operations:     10,
  reputation:     60,
  ventures:       10,
  blackMarket:    30,
  powerCard:      10,
  ceoEvent:       10,
  auction:        10,
  challenges:     60,
  underground:    10,
  // Every tick, deliberately. A 60-second auction with rivals bidding on an
  // 8–15s cadence is the one system here that a 10s poll would visibly stutter.
  // `advanceLot` returns the SAME object when no rival was due, so a quiet
  // second costs one reference compare and no `set()`.
  floor:          1,
  // The slice rate-limits itself to 15s internally; 5s here just means it
  // never misses a raid deadline by more than five seconds.
  nemesis:        5,
  // Rollover is an integer compare in the common case; 30s is plenty.
  season:         30,
  crime:          10,
  assignedCrew:   30,
  transport:      5,
  legal:          60,   // check legal systems every 60s (heavy computation)
  synergy:        300,  // auto-activate a random synergy every 5 min
  authority:      30,   // check authority investigation trigger/expiry every 30s
  army:           10,   // training/healing/marches/spies/supplies/raid rolls
} as const;

export function useGameLoop() {
  // Hold action refs so the interval never needs to be torn down when store refs change
  const actionsRef = useRef({
    tick:                 useGameStore.getState().tick,
    checkLevelUp:         useGameStore.getState().checkLevelUp,
    tryFireMarketEvent:   useGameStore.getState().tryFireMarketEvent,
    checkAchievements:    useGameStore.getState()._checkAchievements,
    tickStocks:           useGameStore.getState().tickStocks,
    claimDividends:       useGameStore.getState().claimDividends,
    checkContracts:       useGameStore.getState().checkContracts,
    paySalaries:          useGameStore.getState().paySalaries,
    checkResearch:        useGameStore.getState().checkResearchComplete,
    advanceEconomicPhase: useGameStore.getState().advanceEconomicPhase,
    checkOperations:      useGameStore.getState().checkOperations,
    tickReputation:       useGameStore.getState().tickReputation,
    checkVentures:        useGameStore.getState().checkVentures,
    checkBlackMarket:     useGameStore.getState().checkBlackMarketRefresh,
    checkPowerCard:       useGameStore.getState().checkPowerCardReady,
    tryFireCeoEvent:      useGameStore.getState().tryFireCeoEvent,
    checkAuction:         useGameStore.getState().checkAuction,
    checkChallenges:      useGameStore.getState().checkChallenges,
    tickUnderground:      useGameStore.getState().tickUnderground,
    tickFloor:            useGameStore.getState().tickBlackMarketFloor,
    tickCrime:            useGameStore.getState().tickCrime,
    tickAssignedCrew:     useGameStore.getState().tickAssignedCrew,
    tickTransport:        useGameStore.getState().tickTransport,
    processLegal:         useGameStore.getState().processLegalTick,
    autoActivateSynergy:        useGameStore.getState().autoActivateSynergy,
    tickAuthorityInvestigation: useGameStore.getState().tickAuthorityInvestigation,
    tickArmy:                   useGameStore.getState().tickArmy,
    tickNemesis:                useGameStore.getState().tickNemesis,
    tickSeason:                 useGameStore.getState().tickSeason,
  });

  // Keep actionsRef current with latest store actions (Zustand actions are stable,
  // but this guards against any future store restructuring)
  useEffect(() => {
    return useGameStore.subscribe(state => {
      actionsRef.current = {
        tick:                 state.tick,
        checkLevelUp:         state.checkLevelUp,
        tryFireMarketEvent:   state.tryFireMarketEvent,
        checkAchievements:    state._checkAchievements,
        tickStocks:           state.tickStocks,
        claimDividends:       state.claimDividends,
        checkContracts:       state.checkContracts,
        paySalaries:          state.paySalaries,
        checkResearch:        state.checkResearchComplete,
        advanceEconomicPhase: state.advanceEconomicPhase,
        checkOperations:      state.checkOperations,
        tickReputation:       state.tickReputation,
        checkVentures:        state.checkVentures,
        checkBlackMarket:     state.checkBlackMarketRefresh,
        checkPowerCard:       state.checkPowerCardReady,
        tryFireCeoEvent:      state.tryFireCeoEvent,
        checkAuction:         state.checkAuction,
        checkChallenges:      state.checkChallenges,
        tickUnderground:      state.tickUnderground,
        tickFloor:            state.tickBlackMarketFloor,
        tickCrime:            state.tickCrime,
        tickAssignedCrew:     state.tickAssignedCrew,
        tickTransport:        state.tickTransport,
        processLegal:         state.processLegalTick,
        autoActivateSynergy:        state.autoActivateSynergy,
        tickAuthorityInvestigation: state.tickAuthorityInvestigation,
        tickArmy:                   state.tickArmy,
        tickNemesis:                state.tickNemesis,
        tickSeason:                 state.tickSeason,
      };
    });
  }, []);

  const tickCountRef = useRef(0);
  const intervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const isActiveRef  = useRef(true); // tracks whether app is in foreground

  const startLoop = () => {
    if (intervalRef.current) return;
    intervalRef.current = setInterval(() => {
      if (!isActiveRef.current) return; // double-guard on Android

      const a = actionsRef.current;
      a.tick();
      // Every tick, and deliberately not gated behind an interval: XP arrives
      // from properties, crimes, contracts, battles and challenges, so hanging
      // the check off any one of them would miss the rest. It is a compare of
      // two integers and does nothing at all until a level actually changes.
      a.checkLevelUp();
      tickCountRef.current++;
      const t = tickCountRef.current;

      if (t % INTERVALS.marketEvent    === 0) a.tryFireMarketEvent();
      if (t % INTERVALS.achievements   === 0) a.checkAchievements();
      if (t % INTERVALS.stocks         === 0) a.tickStocks();
      if (t % INTERVALS.dividends      === 0) a.claimDividends();
      if (t % INTERVALS.contracts      === 0) a.checkContracts();
      if (t % INTERVALS.salaries       === 0) a.paySalaries();
      if (t % INTERVALS.research       === 0) a.checkResearch();
      if (t % INTERVALS.economy        === 0) a.advanceEconomicPhase();
      if (t % INTERVALS.operations     === 0) a.checkOperations();
      if (t % INTERVALS.reputation     === 0) a.tickReputation();
      if (t % INTERVALS.ventures       === 0) a.checkVentures();
      if (t % INTERVALS.blackMarket    === 0) a.checkBlackMarket();
      if (t % INTERVALS.powerCard      === 0) a.checkPowerCard();
      if (t % INTERVALS.ceoEvent       === 0) a.tryFireCeoEvent();
      if (t % INTERVALS.auction        === 0) a.checkAuction();
      if (t % INTERVALS.challenges     === 0) a.checkChallenges();
      if (t % INTERVALS.underground    === 0) a.tickUnderground();
      if (t % INTERVALS.floor          === 0) a.tickFloor();
      if (t % INTERVALS.crime          === 0) a.tickCrime();
      if (t % INTERVALS.assignedCrew   === 0) a.tickAssignedCrew();
      if (t % INTERVALS.transport      === 0) a.tickTransport();
      if (t % INTERVALS.legal          === 0) a.processLegal();
      if (t % INTERVALS.synergy        === 0) a.autoActivateSynergy();
      if (t % INTERVALS.authority      === 0) a.tickAuthorityInvestigation();
      if (t % INTERVALS.army           === 0) a.tickArmy();
      if (t % INTERVALS.nemesis        === 0) a.tickNemesis();
      if (t % INTERVALS.season         === 0) a.tickSeason();
    }, TICK_MS);
  };

  const stopLoop = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    startLoop();

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        isActiveRef.current = true;
        startLoop();
      } else {
        isActiveRef.current = false;
        stopLoop();
        // Push a final tick to record the correct lastTickTime before backgrounding
        actionsRef.current.tick();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      stopLoop();
      subscription.remove();
    };
  }, []);
}
