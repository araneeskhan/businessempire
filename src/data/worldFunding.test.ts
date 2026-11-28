import * as fs from 'fs';
import * as path from 'path';
import {
  CREDIT_PRICE_BY_HQ, FUNDING_DAILY, FUNDING_PER_COMMAND, SUPPLY_CREDIT_RATIO, WORLD_SUPPLY_CAP, WORLD_TREASURY_CAP,
  creditPrice, fundingIssue, fundingQuote,
} from './worldFunding';
import { HQ_MAX_LEVEL } from './empireHQ';
import { FIELD_RESUPPLY } from './worldMilitary';

const sql = fs.readFileSync(path.join(__dirname, '../../supabase/world_business_funding.sql'), 'utf8');
const constant = (name: string) => Number(new RegExp(`${name} constant integer := (\\d+);`).exec(sql)?.[1]);

describe('World army funding — client mirrors the server', () => {
  it('caps match supabase/world_business_funding.sql exactly', () => {
    expect(constant('per_command_credits')).toBe(FUNDING_PER_COMMAND.credits);
    expect(constant('per_command_supplies')).toBe(FUNDING_PER_COMMAND.supplies);
    expect(constant('daily_credits')).toBe(FUNDING_DAILY.credits);
    expect(constant('daily_supplies')).toBe(FUNDING_DAILY.supplies);
    expect(constant('treasury_cap')).toBe(WORLD_TREASURY_CAP);
    expect(constant('supply_cap')).toBe(WORLD_SUPPLY_CAP);
  });

  it('has one strictly rising price per HQ level', () => {
    expect(CREDIT_PRICE_BY_HQ).toHaveLength(HQ_MAX_LEVEL);
    for (let i = 1; i < CREDIT_PRICE_BY_HQ.length; i++) expect(CREDIT_PRICE_BY_HQ[i]).toBeGreaterThan(CREDIT_PRICE_BY_HQ[i - 1]);
    expect(creditPrice(0)).toBe(CREDIT_PRICE_BY_HQ[0]);
    expect(creditPrice(99)).toBe(CREDIT_PRICE_BY_HQ[HQ_MAX_LEVEL - 1]);
  });

  it('values supplies at the field-resupply ratio', () => {
    expect(SUPPLY_CREDIT_RATIO).toBe(FIELD_RESUPPLY.credits / FIELD_RESUPPLY.supplies);
    expect(fundingQuote(1, 0, 10).cash).toBe(10 * SUPPLY_CREDIT_RATIO * CREDIT_PRICE_BY_HQ[0]);
  });

  it('refuses early everything the server would refuse, and nothing it would accept', () => {
    const ok = { cash: 1e15, treasury: 3_000, escrow: 0, supplies: 100 };
    expect(fundingIssue({ ...ok, quote: fundingQuote(5, 2_000, 0) })).toBeNull();
    expect(fundingIssue({ ...ok, quote: fundingQuote(5, 0, 0) })).toBe('Choose an amount');
    expect(fundingIssue({ ...ok, quote: fundingQuote(5, 6_000, 0) })).toBe('Too much in one order');
    expect(fundingIssue({ ...ok, treasury: 19_000, quote: fundingQuote(5, 2_000, 0) })).toBe('The war chest is too full for that much');
    expect(fundingIssue({ ...ok, supplies: 450, quote: fundingQuote(5, 0, 100) })).toBe('The supply depot is too full for that much');
    expect(fundingIssue({ ...ok, cash: 10, quote: fundingQuote(5, 2_000, 0) })).toBe('Not enough business cash');
  });

  it('sanitises bad input instead of quoting a negative or NaN price', () => {
    expect(fundingQuote(3, -5, NaN)).toEqual({ credits: 0, supplies: 0, cash: 0 });
  });
});
