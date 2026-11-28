import { useGameStore } from './gameStore';
import { D } from '../lib/num';
import { normalizeWorldVenues, stadiumTarget, stadiumPosition, stadiumPayout, venuePositions, WORLD_VENUES } from '../data/worldVenues';
import { migrateSave, normalizeSaveFields } from './saveMigration';
import { SAVE_KEYS } from './saveSchema';
import { selectNotifications } from './notificationSelector';
import type { WorldEstate } from '../data/world';

const initial = useGameStore.getInitialState();
const T0 = Date.UTC(2026, 9, 2, 12);
const state = () => useGameStore.getState();
beforeEach(() => {
  jest.useFakeTimers(); jest.setSystemTime(T0);
  useGameStore.setState({ ...initial, money: D(1_000_000), xp: 0, worldVenues: {}, stadiumMatch: null,
    stadiumEntries: 0, stadiumDay: 0, stadiumBest: 0, venueSeq: 0, venueReports: [], lastDistrictTickAt: T0 }, true);
});
afterEach(() => jest.useRealTimers());

describe('map venue transactions', () => {
  it('charges development once and completes without replaying the reward', () => {
    expect(state().developWorldVenue('stadium').ok).toBe(true);
    const money = state().money.toNumber();
    expect(state().developWorldVenue('stadium').ok).toBe(false);
    expect(state().money.toNumber()).toBe(money);
    expect(state().worldVenues.stadium?.level).toBe(0);
    jest.setSystemTime(T0 + 60_000); state().tickWorldVenues();
    expect(state().worldVenues.stadium?.level).toBe(1);
    expect(state().worldVenues.stadium?.project).toBeNull();
    expect(state().worldVenues.stadium?.invested).toBe(2500);
    expect(state().xp).toBe(25); expect(state().venueReports).toHaveLength(1);
    state().tickWorldVenues(); expect(state().xp).toBe(25); expect(state().venueReports).toHaveLength(1);
    expect(selectNotifications(state()).some(n => n.intent === 'openWorldVenues')).toBe(true);
  });
  it('enforces affordability, two project slots and maximum development level', () => {
    useGameStore.setState({ money: D(1) });
    expect(state().developWorldVenue('stadium').ok).toBe(false);
    useGameStore.setState({ money: D(1000000) });
    state().developWorldVenue('stadium'); state().developWorldVenue('exchange');
    expect(state().developWorldVenue('harbor').ok).toBe(false);
    for (let n = 1; n <= 3; n++) {
      jest.setSystemTime(T0 + n * 10 * 60_000); state().tickWorldVenues();
      if (n < 3) expect(state().developWorldVenue('stadium').ok).toBe(true);
    }
    expect(state().worldVenues.stadium?.level).toBe(3);
    expect(state().developWorldVenue('stadium').ok).toBe(false);
  });
  it('pays an accuracy-based prize once after all five shots', () => {
    expect(state().enterStadium().ok).toBe(true);
    const ticket = state().stadiumMatch!.ticket, cash = state().money.toNumber();
    expect(ticket).toBe(150);
    expect(state().enterStadium().ok).toBe(false);
    for (let shot = 0; shot < 5; shot++) {
      const match = state().stadiumMatch!;
      jest.setSystemTime(match.shotAt + Math.round(stadiumTarget(match.id, shot) * 900));
      expect(state().takeStadiumShot().ok).toBe(true);
    }
    expect(state().stadiumMatch).toBeNull();
    expect(state().stadiumBest).toBe(100); expect(state().xp).toBe(10);
    expect(state().livingDistricts.leisure_coast?.morale).toBe(70);
    expect(state().money.toNumber()).toBe(cash + stadiumPayout(ticket, 100));
    expect(state().venueReports[0].detail).toContain('Prize 450');
    expect(state().takeStadiumShot().ok).toBe(false);
    expect(state().xp).toBe(10);
    expect(state().money.toNumber()).toBe(cash + stadiumPayout(ticket, 100));
  });
  it('bounds match prizes and requires accuracy to earn back the ticket', () => {
    expect(stadiumPayout(1000, 0)).toBe(500);
    expect(stadiumPayout(1000, 20)).toBe(1000);
    expect(stadiumPayout(1000, 100)).toBe(3000);
    expect(stadiumPayout(1000, Infinity)).toBe(500);
    expect(stadiumPayout(Infinity, 100)).toBe(0);
  });
  it('expires abandoned matches and limits entries to three per day', () => {
    for (let entry = 0; entry < 3; entry++) {
      expect(state().enterStadium().ok).toBe(true);
      jest.setSystemTime(Date.now() + 60_000); state().tickWorldVenues();
    }
    expect(state().enterStadium().ok).toBe(false);
    expect(state().xp).toBe(0); expect(state().venueReports).toHaveLength(3);
    expect(state().money.toNumber()).toBe(1000000 - 450);
    jest.setSystemTime(T0 + 86400000);
    expect(state().enterStadium().ok).toBe(true); expect(state().stadiumEntries).toBe(1);
  });
  it('rejects immediate and backwards-clock shots', () => {
    state().enterStadium(); expect(state().takeStadiumShot().ok).toBe(false);
    jest.setSystemTime(T0 - 1000); expect(state().takeStadiumShot().ok).toBe(false);
    expect(state().stadiumMatch?.scores).toHaveLength(0);
  });
  it('persists a paid match and committed project without recharging on load', () => {
    state().developWorldVenue('laboratory'); state().enterStadium();
    const save = Object.fromEntries(SAVE_KEYS.map(key => [key, state()[key]]));
    const restored = normalizeSaveFields(save, state() as unknown as Record<string, unknown>);
    expect(restored.worldVenues).toEqual(state().worldVenues);
    expect(restored.stadiumMatch).toEqual(state().stadiumMatch);
  });
  it('migrates old saves without changing troops or business cash', () => {
    const saved = migrateSave({ saveVersion: 34, troops: { infantry: 20 }, money: 1234 }, 34);
    expect(saved.worldVenues).toEqual({}); expect(saved.stadiumMatch).toBeNull();
    expect(saved.troops).toEqual({ infantry: 20 }); expect(saved.money).toBe(1234);
  });
  it('discards malformed projects and scores', () => {
    const result = normalizeWorldVenues({ worldVenues: { stadium: { level: 9, invested: -1, completedAt: 0 } },
      stadiumMatch: { id: 1, startedAt: T0, shotAt: T0, expiresAt: T0 + 60000, ticket: 150, scores: [Infinity] }, venueSeq: 1 });
    expect(result.worldVenues).toEqual({}); expect(result.stadiumMatch).toBeNull();
  });
});

describe('atlas landmarks', () => {
  it('does not move a discovered venue when another region is loaded', () => {
    const neighbor = { x: 50, y: 46, player_code: 'neighbor' } as WorldEstate;
    const positions = venuePositions({ x: 48, y: 48 }, [neighbor]);
    expect(venuePositions({ x: 48, y: 48 }, [], positions)).toEqual(positions);
    const stadium = positions.find(venue => venue.id === 'stadium')!;
    const moved = venuePositions({ x: 48, y: 48 }, [{ ...neighbor, x: stadium.x, y: stadium.y }], positions);
    expect(moved.some(venue => venue.x === stadium.x && venue.y === stadium.y)).toBe(false);
  });
  it('uses deterministic, bounded positions without overlapping estates or venues', () => {
    const estates = [{ x: 50, y: 46, player_code: 'neighbor' }] as WorldEstate[];
    const places = venuePositions({ x: 48, y: 48 }, estates);
    expect(places).toHaveLength(WORLD_VENUES.length);
    expect(new Set(places.map(v => `${v.x}:${v.y}`)).size).toBe(places.length);
    expect(places.some(v => v.x === 50 && v.y === 46)).toBe(false);
    expect(venuePositions({ x: 48, y: 48 }, estates)).toEqual(places);
    expect(venuePositions({ x: 0, y: 95 }, []).every(v => v.x >= 1 && v.x <= 94 && v.y >= 1 && v.y <= 94)).toBe(true);
  });
  it('keeps the timing gauge bounded for long elapsed periods', () => {
    for (let n = 0; n < 10000; n += 17) expect(stadiumPosition(n)).toBeGreaterThanOrEqual(0);
    for (let n = 0; n < 10000; n += 17) expect(stadiumPosition(n)).toBeLessThanOrEqual(1);
  });
});
