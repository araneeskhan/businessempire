import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { CRIME_CATALOG } from '../data/crimes';
import { CRIME_ITEMS } from '../data/crimeItems';
import { planCrime, settleCrewCrimes, launderingQuote, MAX_CRIME_ENERGY, CRIME_BASE_ENERGY, CRIME_ENERGY_REFILL_MS, migrateCrimeEnergyCap } from '../data/crimePlanning';
import { CREW_CATALOG } from '../data/crewMembers';
import { RISK_OPERATIONS } from '../data/riskDesk';
import { MAX_OFFLINE_SECONDS } from '../data/rewardTiming';
import { xpForLevel } from '../data/properties';

const initial = useGameStore.getInitialState();
const T0 = Date.UTC(2026, 9, 11, 12);
const crime = CRIME_CATALOG.find(c => c.id === 'pickpocket')!;
const state = () => useGameStore.getState();
const skilled = { strength: 100, iq: 100, agility: 100, charisma: 100 };
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(T0);
  jest.spyOn(Math, 'random').mockReturnValue(0);
  useGameStore.setState({ ...initial, xp: xpForLevel(crime.minPlayerLevel), money: D(10_000), totalEarned: D(0), lastEnergyRegen: T0,
    lastWantedDecay: T0, lastCrimeTick: T0, lastTickTime: T0 }, true);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); useGameStore.setState(initial, true); });

describe('crime execution integrity', () => {
  it('enforces level locks for manual jobs and crew assignments without spending energy or money', () => {
    const locked = CRIME_CATALOG.find(c => c.minPlayerLevel > 1)!;
    useGameStore.setState({ xp: 0, crimeStats: skilled, hiredCrew: ['street_kid'] });
    const cash = state().money.toNumber();
    expect(state().attemptCrime(locked.id, []).outcome).toBe('blocked');
    state().assignCrewToCrime('street_kid', locked.id);
    expect(state().assignedCrew).toEqual({});
    expect(state().crimeEnergy).toBe(initial.crimeEnergy);
    expect(state().money.toNumber()).toBe(cash);
    expect(state().crimeTimeline).toHaveLength(0);
  });

  it('enforces energy, stats and custody independently', () => {
    useGameStore.setState({ crimeEnergy: 0 });
    expect(state().attemptCrime(crime.id, []).outcome).toBe('blocked');
    useGameStore.setState({ crimeEnergy: 10, bustUntil: T0 + 1000 });
    expect(state().attemptCrime(crime.id, []).outcome).toBe('blocked');
    const demanding = CRIME_CATALOG.find(c => c.minStrength > 0)!;
    useGameStore.setState({ xp: 10_000_000, bustUntil: 0 });
    expect(state().attemptCrime(demanding.id, []).outcome).toBe('blocked');
  });

  it('uses the preview multiplier and ignores duplicate and unknown crew', () => {
    useGameStore.setState({ hiredCrew: ['big_mike'], unlockedInfamyPerks: ['street_rep', 'kingpin'], crimeStats: skilled });
    const plan = planCrime(crime, state(), ['big_mike', 'big_mike', 'unknown'], T0);
    expect(plan.validCrew).toEqual(['big_mike']);
    expect(state().attemptCrime(crime.id, ['big_mike', 'big_mike', 'unknown']).payout).toBe(plan.payoutMin);
  });
  it('excludes crew reserved for a planned operation from manual and automatic jobs', () => {
    useGameStore.setState({ hiredCrew: ['big_mike'], crimeStats: skilled,
      assignedCrew: { big_mike: crime.id }, crewLastRun: { big_mike: T0 },
      plannedOperation: { id: 'reserved', template: 'dock_manifest', approach: 'patient', crew: ['big_mike'],
        phase: 'recon', startedAt: T0, stageEndsAt: T0 + 600_000, decisionEndsAt: T0 + 900_000,
        choice: null, budget: 1000, haul: 3200, chance: 0.8, roll: 0, exposure: 20, heat: 12 } });
    expect(planCrime(crime, state(), ['big_mike'], T0).validCrew).toEqual([]);
    expect(settleCrewCrimes(state(), T0 + 300_000).runs).toHaveLength(0);
  });

  it('includes the detective exemption in both preview and execution', () => {
    useGameStore.setState({ policeIntel: { [crime.id]: 20 }, bribedOfficials: ['detective'] });
    const plan = planCrime(crime, state(), [], T0);
    expect(plan.intel).toBe(0);
    (Math.random as jest.Mock).mockReturnValue(0.6);
    expect(plan.successRate).toBeGreaterThan(0.6);
    expect(state().attemptCrime(crime.id, []).success).toBe(true);
  });

  it('reports only money and reputation actually removed on arrest', () => {
    useGameStore.setState({ money: D(50), dirtyMoney: 100, reputation: 1 });
    (Math.random as jest.Mock).mockReturnValueOnce(0.99).mockReturnValueOnce(0).mockReturnValueOnce(0);
    const result = state().attemptCrime(crime.id, []);
    expect(result.outcome).toBe('busted');
    expect(result.finePaid).toBe(50); expect(result.repLost).toBe(1); expect(result.dirtyLost).toBe(20);
    expect(state().money.toNumber()).toBe(0);
    expect(state().crimeTimeline[0].failCost).toBe(70);
    expect(result.cooldownMin).toBeGreaterThanOrEqual(1);
  });

  it('reports capped heat after Ghost Protocol and does not mutate previous loot objects', () => {
    const loot = crime.lootTable[0];
    const inventory = Object.freeze({ itemId: loot.itemId, qty: 1 });
    useGameStore.setState({ heat: 99, crimeInventory: [inventory], unlockedInfamyPerks: ['ghost_protocol'] });
    const before = state().heat;
    const result = state().attemptCrime(crime.id, []);
    expect(result.heatGained).toBe(state().heat - before);
    expect(inventory.qty).toBe(1);
    expect(state().crimeInventory.find(i => i.itemId === loot.itemId)?.qty).toBe(2);
  });

  it('does not replace pending witnesses or extend their deadline with another job', () => {
    useGameStore.setState({ witnessCount: 2, witnessWindow: T0 + 60_000, witnessPayout: 100 });
    const result = state().attemptCrime(crime.id, []);
    expect(result.witnessed).toBe(true);
    expect(state().witnessCount).toBe(3);
    expect(state().witnessWindow).toBe(T0 + 60_000);
    expect(state().witnessPayout).toBeCloseTo((200 + result.payout) / 3);
  });

  it('starts wanted decay from the new offence, not hours of idle time', () => {
    useGameStore.setState({ lastWantedDecay: T0 - 3_600_000 });
    state().attemptCrime(crime.id, []);
    const wanted = state().wantedLevel;
    jest.setSystemTime(T0 + 1000); state().tickCrime();
    expect(state().wantedLevel).toBe(wanted);
  });
});

describe('crime transactions', () => {
  it.each([NaN, Infinity, -1, 0])('rejects invalid laundering amount %s', amount => {
    useGameStore.setState({ dirtyMoney: 1000 });
    expect(state().launderMoney(amount)).toBe(false);
    expect(state().launderViaFronts(amount)).toBe(false);
    expect(state().dirtyMoney).toBe(1000);
  });
  it('launders the correct discounted amount without crediting lifetime income twice', () => {
    useGameStore.setState({ dirtyMoney: 1000, totalEarned: D(1000), bribedOfficials: ['city_mayor'] });
    const quote = launderingQuote(1000, ['city_mayor']);
    expect(quote.cleaned).toBe(950);
    expect(state().launderMoney(1000)).toBe(true);
    expect(state().money.toNumber()).toBe(10_000 + quote.cleaned);
    expect(state().totalEarned.toNumber()).toBe(1000);
    expect(state().dirtyMoney).toBe(0);
  });
  it('requires capacity for a large job and does not claim natural recovery can exceed the tank', () => {
    const largeJob = CRIME_CATALOG.find(c => c.energyCost > 10)!;
    useGameStore.setState({ xp: 10_000_000, crimeStats: skilled, crimeEnergy: 10, crimeMaxEnergy: 10 });
    const plan = planCrime(largeJob, state(), [], T0);
    expect(plan.canRun).toBe(false); expect(plan.capacityShortfall).toBeGreaterThan(0);
    expect(plan.energyWaitMs).toBe(0); expect(plan.blockedReason).toContain('capacity');
  });
  it('charges each capacity upgrade once and resets a full tank clock rather than banking idle refill time', () => {
    useGameStore.setState({ money: D(2_000_000), crimeEnergy: CRIME_BASE_ENERGY, crimeMaxEnergy: CRIME_BASE_ENERGY, lastEnergyRegen: T0 - 3_600_000 });
    expect(state().upgradeMaxEnergy()).toBe(true);
    expect(state().crimeMaxEnergy).toBe(CRIME_BASE_ENERGY + 5); expect(state().crimeEnergy).toBe(CRIME_BASE_ENERGY);
    expect(state().lastEnergyRegen).toBe(T0); expect(state().money.toNumber()).toBe(0);
    state().tickCrime(); expect(state().crimeEnergy).toBe(CRIME_BASE_ENERGY);
    expect(state().upgradeMaxEnergy()).toBe(false);
    useGameStore.setState({ money: D(100_000_000_000), crimeMaxEnergy: MAX_CRIME_ENERGY });
    expect(state().upgradeMaxEnergy()).toBe(false);
  });
  it('refills a full tank in two hours, whatever its size', () => {
    useGameStore.setState({ crimeEnergy: 0, crimeMaxEnergy: 40, lastEnergyRegen: T0 - CRIME_ENERGY_REFILL_MS / 2 });
    state().tickCrime(); expect(state().crimeEnergy).toBe(20);
  });
  it('v46 doubles an old tank so its hourly refill is unchanged, and lifts small tanks to the base', () => {
    for (const old of [10, 15, 20, 25, 45]) {
      const next = migrateCrimeEnergyCap(old);
      expect(next).toBeGreaterThanOrEqual(CRIME_BASE_ENERGY);
      expect(next).toBeLessThanOrEqual(MAX_CRIME_ENERGY);
      expect(next / (CRIME_ENERGY_REFILL_MS / 3_600_000)).toBeGreaterThanOrEqual(old); // old rate: a full tank per hour
    }
    expect(migrateCrimeEnergyCap(undefined)).toBe(CRIME_BASE_ENERGY);
  });
  it('allows enough capacity for every catalog job and planned operation', () => {
    expect(CRIME_CATALOG.every(c => c.energyCost <= MAX_CRIME_ENERGY)).toBe(true);
    expect(RISK_OPERATIONS.every(o => o.energy <= MAX_CRIME_ENERGY)).toBe(true);
  });
  it.each([-2, 0, 0.5, NaN, Infinity])('rejects invalid loot quantity %s', qty => {
    useGameStore.setState({ crimeInventory: [{ itemId: CRIME_ITEMS[0].id, qty: 2 }] });
    expect(state().sellLootItem(CRIME_ITEMS[0].id, qty)).toBe(false);
    expect(state().crimeInventory[0].qty).toBe(2);
    expect(state().money.toNumber()).toBe(10_000);
  });
});

describe('crew settlement', () => {
  function assign() {
    useGameStore.setState({ hiredCrew: ['big_mike'], assignedCrew: { big_mike: crime.id },
      crewLastRun: { big_mike: T0 }, crimeStats: skilled, xp: 10_000_000,
      unlockedInfamyPerks: ['underground_network', 'ghost_protocol', 'street_rep'] });
  }
  it('applies crew payout and network perks identically online and offline, once only', () => {
    assign(); const dueAt = T0 + 300_000;
    const expected = settleCrewCrimes(state(), dueAt, MAX_OFFLINE_SECONDS * 1000, () => 0);
    const plan = planCrime(crime, state(), ['big_mike'], dueAt, true);
    expect(expected.clean + expected.dirty).toBe(plan.payoutMin);
    expect(expected.heat).toBe(plan.heatGain);
    jest.setSystemTime(dueAt); state().tickAssignedCrew();
    expect(state().money.toNumber()).toBe(10_000 + expected.clean);
    expect(state().dirtyMoney).toBe(expected.dirty);
    const cash = state().money.toNumber(); state().tickAssignedCrew();
    expect(state().money.toNumber()).toBe(cash);
    expect(state().crimeTimeline[0].t).toBe(dueAt);
  });
  it('caps missed jobs to actual scheduled deadlines within the offline window', () => {
    assign();
    const result = settleCrewCrimes(state(), T0 + 2 * 3_600_000, MAX_OFFLINE_SECONDS * 1000, () => 0);
    expect(result.runs[0].count).toBe(6);
    expect(result.timeline).toHaveLength(6);
    expect(result.timeline[0].t).toBe(T0 + 2 * 3_600_000);
    const repeat = settleCrewCrimes({ ...state(), crewLastRun: result.crewLastRun }, T0 + 2 * 3_600_000, undefined, () => 0);
    expect(repeat.runs).toHaveLength(0);
  });
  it('seeds legacy timers without paying a fictional backlog', () => {
    assign(); useGameStore.setState({ crewLastRun: { big_mike: 0 } });
    const result = settleCrewCrimes(state(), T0 + 300_000);
    expect(result.runs).toHaveLength(0);
    expect(result.crewLastRun.big_mike).toBe(T0 + 300_000);
  });
  it('advances timers and reports failures even when no crew job earns money', () => {
    assign();
    const result = settleCrewCrimes(state(), T0 + 600_000, undefined, () => 0.99);
    expect(result.clean + result.dirty).toBe(0);
    expect(result.runs[0]).toMatchObject({ count: 2, successes: 0, payout: 0 });
    expect(result.heat).toBeGreaterThan(0);
    expect(result.crewLastRun.big_mike).toBe(T0 + 600_000);
    expect(settleCrewCrimes({ ...state(), crewLastRun: result.crewLastRun }, T0 + 600_000).runs).toHaveLength(0);
  });
  it('checks expiring boosts at each scheduled deadline, not at resume time', () => {
    const job = CRIME_CATALOG.find(c => c.minStrength > 0)!;
    useGameStore.setState({ hiredCrew: ['big_mike'], assignedCrew: { big_mike: job.id }, crewLastRun: { big_mike: T0 },
      xp: 10_000_000, crimeStats: { ...skilled, strength: 0 },
      statBoostAmount: { ...initial.statBoostAmount, strength: job.minStrength },
      statBoostExpiry: { ...initial.statBoostExpiry, strength: T0 + 15 * 60_000 } });
    const result = settleCrewCrimes(state(), T0 + 30 * 60_000, 30 * 60_000, () => 0);
    expect(result.timeline.length).toBeGreaterThan(0);
    expect(result.timeline.every(t => t.t < T0 + 15 * 60_000)).toBe(true);
    expect(planCrime(job, state(), ['big_mike'], T0 + 15 * 60_000, true).canRun).toBe(false);
  });
  it('caps offline payroll and passive income while keeping the unspent minute remainder', () => {
    const salary = CREW_CATALOG.find(c => c.id === 'big_mike')!.weeklySalary;
    useGameStore.setState({ hiredCrew: ['big_mike'], money: D(10_000_000), bribedOfficials: ['city_mayor'] });
    jest.setSystemTime(T0 + 2 * 3_600_000 + 30_000); state().tickCrime();
    const minutes = MAX_OFFLINE_SECONDS / 60;
    expect(state().money.toNumber()).toBe(10_000_000 - salary * minutes);
    expect(state().dirtyMoney).toBe(10_000 * minutes);
    expect(state().totalEarned.toNumber()).toBe(10_000 * minutes);
    expect(state().lastCrimeTick).toBe(T0 + 2 * 3_600_000);
    state().tickCrime(); expect(state().dirtyMoney).toBe(10_000 * minutes);
    jest.setSystemTime(T0 + 2 * 3_600_000 + 60_000); state().tickCrime();
    expect(state().money.toNumber()).toBe(10_000_000 - salary * (minutes + 1));
    expect(state().dirtyMoney).toBe(10_000 * (minutes + 1));
    const earned = state().totalEarned.toNumber();
    state().launderMoney(state().dirtyMoney); expect(state().totalEarned.toNumber()).toBe(earned);
  });
});

describe('operations and judgment repayments', () => {
  it('lets an eligible player start an operation with an outstanding judgment', () => {
    useGameStore.setState({ xp: xpForLevel(20), crimeStats: skilled, crimeEnergy: 100, legalDebt: 5000, money: D(100_000) });
    const result = state().startPlannedOperation(RISK_OPERATIONS[0].id, 'patient', []);
    expect(result.ok).toBe(true);
    expect(state().plannedOperation?.phase).toBe('recon');
    expect(state().legalDebt).toBe(5000);
  });

  it('accepts a partial judgment payment and rejects invalid amounts', () => {
    useGameStore.setState({ legalDebt: 5000, money: D(2000) });
    expect(state().payLegalDebt(-10).ok).toBe(false);
    expect(state().payLegalDebt(500).ok).toBe(true);
    expect(state().legalDebt).toBe(4500);
    expect(state().money.toNumber()).toBe(1500);
  });
});
