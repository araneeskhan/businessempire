import * as fs from 'fs';
import * as path from 'path';
import { TRANSFER_DAILY, TRANSFER_PER_COMMAND, TRANSFERABLE, WORLD_UNIT_BARRACKS, transferIssue } from './worldTransfer';

const transferSql = fs.readFileSync(path.join(__dirname, '../../supabase/world_home_transfer.sql'), 'utf8');
const logisticsSql = fs.readFileSync(path.join(__dirname, '../../supabase/world_campaign_logistics.sql'), 'utf8');
const constant = (name: string) => Number(new RegExp(`${name} constant integer := (\\d+);`).exec(transferSql)?.[1]);

describe('home → World troop transfer mirrors the server', () => {
  it('caps match supabase/world_home_transfer.sql', () => {
    expect(constant('per_command_units')).toBe(TRANSFER_PER_COMMAND);
    expect(constant('daily_units')).toBe(TRANSFER_DAILY);
  });
  it('barracks gates match campaign_unit_costs()', () => {
    const body = /campaign_unit_costs\(\)[\s\S]*?values([\s\S]*?);\s*\$\$/.exec(logisticsSql)?.[1] ?? '';
    const rows = [...body.matchAll(/\('(\w+)',(\d+),(\d+),(\d+),/g)].map(m => [m[1], Number(m[4])] as const);
    expect(rows.length).toBe(6);
    for (const [unit, barracks] of rows) expect(WORLD_UNIT_BARRACKS[unit as keyof typeof WORLD_UNIT_BARRACKS]).toBe(barracks);
  });
  it('every transferable home class lands as a distinct World unit; drones stay home', () => {
    expect(new Set(TRANSFERABLE.map(t => t.world)).size).toBe(TRANSFERABLE.length);
    expect(TRANSFERABLE.some(t => t.home === 'air')).toBe(false);
  });
  it('refuses early what the server would refuse', () => {
    const ok = { world: 'infantry' as const, count: 50, homeHeld: 100, worldBarracks: 1 };
    expect(transferIssue(ok)).toBe('none');
    expect(transferIssue({ ...ok, count: 0 })).toBe('amount');
    expect(transferIssue({ ...ok, count: NaN })).toBe('amount');
    expect(transferIssue({ ...ok, count: 201, homeHeld: 1000 })).toBe('too_many');
    expect(transferIssue({ ...ok, count: 101 })).toBe('home');
    expect(transferIssue({ ...ok, world: 'artillery' })).toBe('barracks');
  });
});
