import { callWorld } from './world';
import type { AllianceHelpRequest } from '../data/allianceHelp';

export interface AllianceHelpFeed { server_now: string; requests: AllianceHelpRequest[]; }
export const readAllianceHelp = () => callWorld<AllianceHelpFeed>('alliance_help_list');
export const askAllianceHelp = (jobId: string) =>
  callWorld<{ job_id: string; helps: number; asked: boolean }>('alliance_help_ask', { job_id: jobId });
export const giveAllianceHelp = (jobId: string) =>
  callWorld<{ job_id: string; helps: number; helped: boolean; seconds?: number }>('alliance_help_give', { job_id: jobId });
