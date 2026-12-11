import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { useGameStore } from '../store/gameStore';
import { PROPERTY_CATALOG } from '../data/properties';
import { FLEET_CATALOG } from '../data/transportation';
import { fleetUpgradeLabel } from '../data/fleetWork';
import { useToast } from '../components/ui';
import { CITY_BUILDING } from '../data/cityBuilder';
import { t as tr } from '../i18n';

const TICK_MS = 1000;

// Sub-system run intervals (in ticks, i.e. seconds)
const INTERVALS = {
  marketEvent:    5,
  achievements:   10,
  stocks:         30,   // every 30s
  dividends:      60,   // every 60s
  contracts:      10,
  salaries:       60,
  research:       10,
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
  crime:          10,
  assignedCrew:   30,
  transport:      5,
  legal:          60,   // check legal systems every 60s (heavy computation)
  synergy:        300,  // auto-activate a random synergy every 5 min
  authority:      30,   // check authority investigation trigger/expiry every 30s
  army:           10,   // training/healing/marches/spies/supplies/raid rolls
  industry:       1,    // manufacturing conversion tick
  politics:       30,   // check election completion and bill expiry
  boardroom:      60,   // hourly dividend accrual check
  offshore:       60,   // offshore hourly retainers, yields and FinCEN checks
  vipAuction:     5,    // VIP luxury collectible auction ticks & NPC counter-bids
  collectibles:   60,   // collectibles upkeep and appreciation check
} as const;

export function useGameLoop() {
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  // Hold action refs so the interval never needs to be torn down when store refs change
  const actionsRef = useRef({
    tick:                 useGameStore.getState().tick,
    tickEmpireOperations: useGameStore.getState().tickEmpireOperations,
    tickControlNetwork: useGameStore.getState().tickControlNetwork,
    tickWorldVenues: useGameStore.getState().tickWorldVenues,
    tickEmpireEngagement: useGameStore.getState().tickEmpireEngagement,
    tickRivalStrategies: useGameStore.getState().tickRivalStrategies,
    tickCityLife: useGameStore.getState().tickCityLife,
    tickPropertyWork:     useGameStore.getState().tickPropertyWork,
    tickFleetUpgrades:    useGameStore.getState().tickFleetUpgrades,
    tickCityBuilds:       useGameStore.getState().tickCityBuilds,
    expireCeoEvent:       useGameStore.getState().expireCeoEvent,
    checkLevelUp:         useGameStore.getState().checkLevelUp,
    tryFireMarketEvent:   useGameStore.getState().tryFireMarketEvent,
    checkAchievements:    useGameStore.getState()._checkAchievements,
    tickStocks:           useGameStore.getState().tickStocks,
    tickShorts:           useGameStore.getState().tickShorts,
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
    tickTaxOffice:              useGameStore.getState().tickTaxOffice,
    tickIndustry:               useGameStore.getState().tickIndustry,
    tickPolitics:               useGameStore.getState().tickPolitics,
    tickBoardrooms:             useGameStore.getState().tickBoardroomDividends,
    tickMegaProjects:           useGameStore.getState().tickMegaProjects,
    tickExecutives:             useGameStore.getState().tickExecutives,
    tickOffshore:               useGameStore.getState().tickOffshore,
    tickVipAuction:             useGameStore.getState().tickVipAuction,
    tickCollectibles:           useGameStore.getState().tickCollectibles,
    tickPropertyCondition:      useGameStore.getState().tickPropertyCondition,
    tickLivingDistricts:       useGameStore.getState().tickLivingDistricts,
    tickRiskDesk:              useGameStore.getState().tickRiskDesk,
  });

  // Zustand actions are permanently bound and stable; no subscribe needed.


  const tickCountRef = useRef(0);
  const intervalRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const isActiveRef  = useRef(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');

  const startLoop = () => {
    if (intervalRef.current) return;
    intervalRef.current = setInterval(() => {
      if (!isActiveRef.current) return; // double-guard on Android

      const a = actionsRef.current;
      // Every tick, and deliberately not gated behind an interval: XP arrives
      // from properties, crimes, contracts, battles and challenges, so hanging
      // the check off any one of them would miss the rest. It is a compare of
      // two integers and does nothing at all until a level actually changes.
      tickCountRef.current++;
      const t = tickCountRef.current;

      // ── High-frequency / 1-second ticks ──────────────────────────────────────
      // Roll the week before posting income to its earnings ledger.
      a.tickSeason();
      a.tick();
      a.tickTaxOffice();
      // Settle after the income tick so newly handed-over units cannot earn retroactively.
      const completed = a.tickPropertyWork();
      if (completed.length) {
        const job = completed[0];
        const name = PROPERTY_CATALOG.find(p => p.id === job.propertyId)?.name ?? 'Property';
        toastRef.current.show({ variant: 'success',
          title: completed.length > 1 ? `${completed.length} property jobs completed`
            : job.kind === 'purchase' ? 'Ownership confirmed' : job.kind === 'upgrade' ? 'Improvements commissioned' : 'Refurbishment complete',
          subtitle: completed.length > 1 ? 'Your portfolio is up to date'
            : job.kind === 'purchase' ? `${name} x${job.quantity} now earning` : job.kind === 'upgrade' ? `${name} upgrade now earning` : `${name} restored to 100%`,
        });
      }
      const fleetCompleted = a.tickFleetUpgrades();
      if (fleetCompleted.length) {
        const job = fleetCompleted[0];
        const name = FLEET_CATALOG.find(fleet => fleet.id === job.fleetId)?.name ?? 'Fleet';
        toastRef.current.show({ variant: 'success',
          title: fleetCompleted.length > 1 ? `${fleetCompleted.length} fleet upgrades completed` : 'Fleet refit complete',
          subtitle: fleetCompleted.length > 1 ? 'Your transport upgrades are now active' : `${name}: ${fleetUpgradeLabel(job)} now active`,
        });
      }
      const built = a.tickCityBuilds();
      if (built.length) {
        const job = built[0];
        const name = job.building === 'hq' ? 'Empire HQ' : CITY_BUILDING[job.building as keyof typeof CITY_BUILDING]?.name ?? 'Building';
        toastRef.current.show({ variant: 'success',
          title: job.kind === 'place' ? tr('{{v1}} built', { v1: tr(name) }) : tr('{{v1}} reached level {{v2}}', { v1: tr(name), v2: job.toLevel ?? 1 }),
          subtitle: built.length > 1 ? tr('{{v1}} construction jobs finished', { v1: built.length }) : undefined });
      }
      a.checkLevelUp();
      if (t % INTERVALS.floor === 0) a.tickFloor();

      // ── 5-second cadence (staggered across seconds 0, 2, 4) ──────────────────
      if (t % INTERVALS.marketEvent === 0) a.tryFireMarketEvent();
      if ((t + 2) % INTERVALS.nemesis === 0) a.tickNemesis();
      if ((t + 4) % INTERVALS.transport === 0) a.tickTransport();

      // ── 10-second cadence (staggered across seconds 0..9 to prevent CPU spikes)
      if (t % INTERVALS.achievements === 0) a.checkAchievements();
      if ((t + 1) % INTERVALS.contracts === 0) a.checkContracts();
      if ((t + 2) % INTERVALS.research === 0) a.checkResearch();
      if ((t + 3) % INTERVALS.economy === 0) a.advanceEconomicPhase();
      if ((t + 4) % INTERVALS.operations === 0) a.checkOperations();
      if ((t + 5) % INTERVALS.ventures === 0) a.checkVentures();
      if ((t + 6) % INTERVALS.powerCard === 0) a.checkPowerCard();
      if ((t + 7) % INTERVALS.ceoEvent === 0) a.tryFireCeoEvent();
      if ((t + 8) % INTERVALS.auction === 0) a.checkAuction();
      if ((t + 9) % INTERVALS.underground === 0) a.tickUnderground();
      if ((t + 3) % INTERVALS.crime === 0) a.tickCrime();
      if ((t + 6) % 5 === 0) { a.tickRiskDesk(); a.tickEmpireOperations(); a.tickControlNetwork(); a.tickWorldVenues(); a.tickEmpireEngagement(); a.tickCityLife(); a.tickRivalStrategies(); }
      if ((t + 7) % INTERVALS.army === 0) a.tickArmy();
      if ((t + 4) % INTERVALS.industry === 0) a.tickIndustry();

      // Property Condition Decay (60s)
      if ((t + 25) % 60 === 0) a.tickPropertyCondition();
      if ((t + 34) % 60 === 0) a.tickLivingDistricts();

      // ── 30-second cadence (staggered) ────────────────────────────────────────
      if ((t + 8) % INTERVALS.blackMarket === 0) a.checkBlackMarket();
      if ((t + 16) % INTERVALS.assignedCrew === 0) a.tickAssignedCrew();
      if ((t + 22) % INTERVALS.authority === 0) a.tickAuthorityInvestigation();
      if ((t + 11) % INTERVALS.politics === 0) a.tickPolitics();
      if ((t + 19) % INTERVALS.politics === 0) a.tickMegaProjects();
      if ((t + 25) % INTERVALS.politics === 0) a.tickExecutives();

      if ((t + 2) % INTERVALS.vipAuction === 0) a.tickVipAuction();

      // ── 60-second cadence (staggered) ────────────────────────────────────────
      if ((t + 14) % INTERVALS.salaries === 0) a.paySalaries();
      if ((t + 29) % INTERVALS.reputation === 0) a.tickReputation();
      if ((t + 41) % INTERVALS.challenges === 0) a.checkChallenges();
      if ((t + 53) % INTERVALS.legal === 0) a.processLegal();
      if ((t + 35) % INTERVALS.boardroom === 0) a.tickBoardrooms();
      if ((t + 47) % INTERVALS.offshore === 0) a.tickOffshore();
      if ((t + 57) % INTERVALS.collectibles === 0) a.tickCollectibles();

      // ── Long intervals (30s, 60s & 300s) ────────────────────────────────────────
      if ((t + 77) % INTERVALS.synergy === 0) a.autoActivateSynergy();
      if (t % INTERVALS.stocks === 0) {
        a.tickStocks();
        a.tickShorts();
      }
      if (t % INTERVALS.dividends === 0) a.claimDividends();
    }, TICK_MS);
  };

  const stopLoop = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  useEffect(() => {
    if (isActiveRef.current) startLoop();

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        isActiveRef.current = true;
        // Construction that finished while away lands before anything else reads the HQ level.
        actionsRef.current.tickCityBuilds();
        actionsRef.current.tickRiskDesk();
        actionsRef.current.tickEmpireOperations();
        actionsRef.current.tickControlNetwork();
        actionsRef.current.tickWorldVenues();
        actionsRef.current.tickEmpireEngagement();
        actionsRef.current.tickCityLife();
        actionsRef.current.tickRivalStrategies();
        actionsRef.current.expireCeoEvent();
        startLoop();
      } else {
        if (!isActiveRef.current) return;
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
