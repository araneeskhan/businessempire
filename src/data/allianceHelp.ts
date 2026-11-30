/**
 * Alliance help (Phase D step 2) — the client copy of supabase/world_alliance_help.sql.
 *
 * Pure and store-free. The server is the authority; these constants only let the
 * screen say what a help is worth BEFORE anyone presses it. allianceHelp.test.ts
 * reads the SQL and asserts every number here matches it.
 */
import type { WorldJob } from './world';

export const HELP_MAX_PER_REQUEST = 10;
export const HELP_MIN_SECONDS = 30;
export const HELP_SHARE = 0.02;
export const HELP_POLL_MS = 15_000;
export const HELPABLE_KINDS = ['train', 'heal', 'upgrade'] as const;
export type HelpableKind = typeof HELPABLE_KINDS[number];

export interface AllianceHelpRequest {
  job_id: string;
  kind: HelpableKind;
  unit: string | null;
  count: number | null;
  upgrade_key: string | null;
  due_at: string;
  helps: number;
  base_seconds: number;
  help_seconds: number;
  owner: string;
  mine: boolean;
  helped: boolean;
}

/** One help's worth of time for a job that was `baseSeconds` long when asked. */
export function helpSeconds(baseSeconds: number): number {
  return Math.max(HELP_MIN_SECONDS, Math.ceil(Math.max(0, baseSeconds) * HELP_SHARE));
}

/** The most time help can ever take off a job of this length. */
export function maxHelpSeconds(baseSeconds: number): number {
  return Math.min(Math.max(0, baseSeconds), helpSeconds(baseSeconds) * HELP_MAX_PER_REQUEST);
}

/** A running job of yours that can be offered to the alliance and is not yet. */
export function askableJobs(jobs: readonly WorldJob[], asked: ReadonlySet<string>, now: number): WorldJob[] {
  return jobs.filter(j => (HELPABLE_KINDS as readonly string[]).includes(j.kind) && j.status === 'outbound'
    && Date.parse(j.due_at) > now && !asked.has(j.id));
}

/** Why the Help button is off for a request, or null if it can be pressed. */
export function helpBlocker(r: AllianceHelpRequest, now: number): 'mine' | 'helped' | 'full' | 'done' | null {
  if (r.mine) return 'mine';
  if (r.helped) return 'helped';
  if (r.helps >= HELP_MAX_PER_REQUEST) return 'full';
  if (Date.parse(r.due_at) <= now) return 'done';
  return null;
}

/** Requests other members can still help with, soonest finishing first. */
export function openForMe(list: readonly AllianceHelpRequest[], now: number): AllianceHelpRequest[] {
  return list.filter(r => helpBlocker(r, now) === null).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
}
