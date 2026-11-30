import * as fs from 'fs';
import * as path from 'path';
import {
  HELP_MAX_PER_REQUEST, HELP_MIN_SECONDS, HELP_SHARE, askableJobs, helpBlocker, helpSeconds, maxHelpSeconds, openForMe,
  type AllianceHelpRequest,
} from './allianceHelp';
import type { WorldJob } from './world';

const sql = fs.readFileSync(path.join(__dirname, '../../supabase/world_alliance_help.sql'), 'utf8');
const NOW = Date.parse('2026-12-01T12:00:00Z');
const at = (s: number) => new Date(NOW + s * 1000).toISOString();
const job = (id: string, kind: WorldJob['kind'], dueIn: number, status: WorldJob['status'] = 'outbound') =>
  ({ id, kind, status, due_at: at(dueIn), started_at: at(-10) } as WorldJob);
const req = (over: Partial<AllianceHelpRequest>): AllianceHelpRequest => ({
  job_id: 'j', kind: 'train', unit: 'infantry', count: 10, upgrade_key: null, due_at: at(300), helps: 0,
  base_seconds: 600, help_seconds: 30, owner: 'iris', mine: false, helped: false, ...over,
});

describe('alliance help client copy', () => {
  it('matches the server constants', () => {
    expect(sql).toContain(`greatest(${HELP_MIN_SECONDS}, ceil(greatest(base_seconds,0) * ${HELP_SHARE}))`);
    expect(sql).toContain(`check (helps between 0 and ${HELP_MAX_PER_REQUEST})`);
    expect(sql).toContain(`if r.helps >= ${HELP_MAX_PER_REQUEST} then`);
    expect(sql).toContain("j.kind not in ('train','heal','upgrade')");
  });
  it('a help is 30 s or 2% of the job, whichever is larger', () => {
    expect(helpSeconds(100)).toBe(30);
    expect(helpSeconds(1500)).toBe(30);
    expect(helpSeconds(3600)).toBe(72);
  });
  it('help never takes more than 20% of a long job or more than the job itself', () => {
    expect(maxHelpSeconds(36_000)).toBe(7200);
    expect(maxHelpSeconds(36_000) / 36_000).toBeLessThanOrEqual(0.2);
    expect(maxHelpSeconds(100)).toBe(100);
  });
  it('only running training, healing and construction can be offered, once', () => {
    const jobs = [job('t', 'train', 60), job('h', 'heal', 60), job('u', 'upgrade', 60), job('r', 'raid', 60),
      job('done', 'train', -1), job('back', 'train', 60, 'returning'), job('asked', 'train', 60)];
    expect(askableJobs(jobs, new Set(['asked']), NOW).map(j => j.id)).toEqual(['t', 'h', 'u']);
  });
  it('says why a help cannot be given', () => {
    expect(helpBlocker(req({}), NOW)).toBeNull();
    expect(helpBlocker(req({ mine: true }), NOW)).toBe('mine');
    expect(helpBlocker(req({ helped: true }), NOW)).toBe('helped');
    expect(helpBlocker(req({ helps: HELP_MAX_PER_REQUEST }), NOW)).toBe('full');
    expect(helpBlocker(req({ due_at: at(-1) }), NOW)).toBe('done');
  });
  it('lists only what I can still help, soonest first', () => {
    const list = [req({ job_id: 'late', due_at: at(900) }), req({ job_id: 'mine', mine: true }), req({ job_id: 'soon', due_at: at(60) })];
    expect(openForMe(list, NOW).map(r => r.job_id)).toEqual(['soon', 'late']);
  });
});
